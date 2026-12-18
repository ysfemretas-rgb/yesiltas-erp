-- RC13: existing RC12.1 installation only. No historical data migration or deletion.
BEGIN;
DO $$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.convert_reservation_rc10(uuid,uuid,uuid,numeric,numeric,date)'::regprocedure);
 IF strpos(d,' AND p_cost=round(p_cost,2)')>0 THEN EXECUTE replace(d,' AND p_cost=round(p_cost,2)',''); END IF;
 d:=pg_get_functiondef('public.apply_landed_cost_rc12(uuid)'::regprocedure);
 IF strpos(d,'SELECT changes INTO previous FROM public.landed_cost_applied_rc12 WHERE purchase_id=p_purchase')>0 THEN
  EXECUTE replace(d,'SELECT changes INTO previous FROM public.landed_cost_applied_rc12 WHERE purchase_id=p_purchase','SELECT lc.changes INTO previous FROM public.landed_cost_applied_rc12 AS lc WHERE lc.purchase_id=p_purchase');
 END IF;
 PERFORM 'public.create_sale_v65(uuid,jsonb,text)'::regprocedure;
 PERFORM 'public.v77_pos_fee(uuid,numeric)'::regprocedure;
END $$;
CREATE TABLE IF NOT EXISTS public.finance_sales_rc13 (
 sale_id uuid PRIMARY KEY REFERENCES public.sales(id) ON DELETE RESTRICT,
 request_row jsonb NOT NULL, request_parts jsonb NOT NULL, finance_note text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.finance_sale_parts_rc13 (
 income_id uuid PRIMARY KEY REFERENCES public.transactions(id) ON DELETE RESTRICT,
 sale_id uuid NOT NULL REFERENCES public.finance_sales_rc13(sale_id) ON DELETE RESTRICT,
 account_id uuid NOT NULL REFERENCES public.finance_named_accounts(id),
 method text NOT NULL CHECK(method IN ('cash','card','transfer')),
 amount numeric NOT NULL CHECK(amount>0 AND amount=round(amount,2)),
 rate numeric NOT NULL CHECK(rate>=0 AND rate<=100),
 fee numeric NOT NULL CHECK(fee>=0),
 expense_id uuid UNIQUE REFERENCES public.transactions(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(sale_id,method)
);
ALTER TABLE public.finance_sales_rc13 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_sale_parts_rc13 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_sales_rc13,public.finance_sale_parts_rc13 FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.finance_sale_parts_rc13 TO authenticated;
DROP POLICY IF EXISTS rc13_manager_read ON public.finance_sale_parts_rc13;
CREATE POLICY rc13_manager_read ON public.finance_sale_parts_rc13 FOR SELECT TO authenticated
 USING (EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE));

CREATE OR REPLACE FUNCTION public.create_account_sale_rc13(p_id uuid,p_row jsonb,p_parts jsonb,p_finance_note text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE j public.finance_sales_rc13%ROWTYPE; p jsonb; a public.finance_named_accounts%ROWTYPE;
 t public.transactions%ROWTYPE; result jsonb; enriched jsonb:='[]'; row_data jsonb;
 method_value text; amt numeric; rate_value numeric; expected_rate numeric; fee_value numeric;
 total numeric; manual_cost numeric; sum_amount numeric:=0; sum_fee numeric:=0;
 income_id_value uuid; expense_id_value uuid; first_income uuid; part_count integer:=0; k text; subtotal numeric;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 IF p_id IS NULL OR jsonb_typeof(p_row) IS DISTINCT FROM 'object' OR jsonb_typeof(p_parts) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Geçersiz istek'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 SELECT * INTO j FROM public.finance_sales_rc13 WHERE sale_id=p_id;
 IF FOUND THEN
  IF j.request_row IS DISTINCT FROM p_row OR j.request_parts IS DISTINCT FROM p_parts OR j.finance_note IS DISTINCT FROM coalesce(p_finance_note,'') THEN RAISE EXCEPTION 'İstek kimliği farklı içerikle kullanıldı'; END IF;
  SELECT to_jsonb(s) INTO STRICT result FROM public.sales s WHERE s.id=p_id;
  RETURN result;
 END IF;
 IF EXISTS(SELECT 1 FROM public.sales WHERE id=p_id) THEN RAISE EXCEPTION 'Satış kimliği kullanılmış'; END IF;
 total:=(p_row->>'total_price')::numeric; manual_cost:=(p_row->>'extra_cost')::numeric;
 IF total IS NULL OR NOT(total>0 AND total<=999999999 AND total=round(total,2))
 OR manual_cost IS NULL OR NOT(manual_cost>=0 AND manual_cost<=999999999 AND manual_cost=round(manual_cost,2))
 OR (p_row->>'paid_amount')::numeric IS DISTINCT FROM total OR (p_row->>'remaining_amount')::numeric IS DISTINCT FROM 0::numeric
 OR p_row->>'sale_status' IS DISTINCT FROM 'completed' OR coalesce(p_row->>'payment_method','') NOT IN ('cash','card','transfer','split')
 OR coalesce(p_row->'trade_in','null'::jsonb)<>'null'::jsonb OR coalesce(p_row->'installment_plan','[]'::jsonb)<>'[]'::jsonb
 OR coalesce(p_row->'refunds','[]'::jsonb)<>'[]'::jsonb THEN RAISE EXCEPTION 'Hesaplı satış yalnız tam ödemeli, takassız ve taksitsiz satış için geçerli'; END IF;
 IF jsonb_typeof(p_row->'items') IS DISTINCT FROM 'array' OR nullif(p_row->>'sale_date','') IS NULL THEN RAISE EXCEPTION 'Sepet veya tarih eksik'; END IF;
 IF jsonb_array_length(p_row->'items')=0 THEN RAISE EXCEPTION 'Sepet boş'; END IF;
 SELECT sum((x->>'price')::numeric*(x->>'quantity')::numeric) INTO subtotal FROM jsonb_array_elements(p_row->'items') x;
 IF subtotal IS NULL OR (p_row->>'discount')::numeric IS NULL OR (p_row->>'discount')::numeric<0 OR round(subtotal-(p_row->>'discount')::numeric,2) IS DISTINCT FROM total THEN RAISE EXCEPTION 'Sepet toplamı uyuşmuyor'; END IF;
 IF jsonb_array_length(p_parts) NOT BETWEEN 1 AND 3 OR (SELECT count(DISTINCT x->>'method') FROM jsonb_array_elements(p_parts) x)<>jsonb_array_length(p_parts) THEN RAISE EXCEPTION 'Geçersiz ödeme dağılımı'; END IF;
 IF p_row->>'payment_method'<>'split' AND (jsonb_array_length(p_parts)<>1 OR p_parts->0->>'method' IS DISTINCT FROM p_row->>'payment_method') THEN RAISE EXCEPTION 'Ödeme yöntemi uyuşmuyor'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.customers c WHERE c.id=(p_row->>'customer_id')::uuid AND c.status='active' AND coalesce(trim(c.phone),'')<>'') THEN RAISE EXCEPTION 'Aktif telefonlu müşteri gerekli'; END IF;
 -- Keep rates stable until all movements and the sale are committed.
 LOCK TABLE public.finance_pos_rates_rc11 IN SHARE MODE;
 FOR p IN SELECT value FROM jsonb_array_elements(p_parts) LOOP
  method_value:=p->>'method'; amt:=(p->>'amount')::numeric; expected_rate:=(p->>'rate')::numeric;
  IF method_value IS NULL OR method_value NOT IN ('cash','card','transfer') OR amt IS NULL OR NOT(amt>0 AND amt<=999999999 AND amt=round(amt,2)) THEN RAISE EXCEPTION 'Geçersiz ödeme tutarı'; END IF;
  SELECT * INTO STRICT a FROM public.finance_named_accounts WHERE id=(p->>'accountId')::uuid FOR SHARE;
  IF a.kind IS DISTINCT FROM (CASE method_value WHEN 'cash' THEN 'cash' WHEN 'card' THEN 'pos' ELSE 'bank' END) THEN RAISE EXCEPTION 'Ödeme ve hesap türü uyuşmuyor'; END IF;
  rate_value:=0;
  IF method_value='card' THEN SELECT coalesce((SELECT r.rate FROM public.finance_pos_rates_rc11 r WHERE r.account_id=a.id),0) INTO rate_value; END IF;
  IF expected_rate IS DISTINCT FROM rate_value THEN RAISE EXCEPTION 'POS oranı değişti; satış formunu yenileyin'; END IF;
  fee_value:=round(amt*rate_value/100,2);
  sum_amount:=sum_amount+amt; sum_fee:=sum_fee+fee_value;
  enriched:=enriched||jsonb_build_array(jsonb_build_object('method',method_value,'amount',amt,'accountId',a.id,'accountName',a.name,'rate',rate_value,'fee',fee_value,'rc13',true));
 END LOOP;
 IF sum_amount IS DISTINCT FROM total OR manual_cost+sum_fee>999999999 THEN RAISE EXCEPTION 'Ödeme toplamı veya ek maliyet sınırı uyuşmuyor'; END IF;
 -- Lock product rows in stock order and verify available units, including reservations.
 PERFORM 1 FROM public.inventory WHERE id IN (SELECT (x->>'productId')::uuid FROM jsonb_array_elements(p_row->'items') x) ORDER BY id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM (SELECT (x->>'productId')::uuid pid,sum((x->>'quantity')::numeric) qty FROM jsonb_array_elements(p_row->'items') x GROUP BY 1) q
 LEFT JOIN public.inventory i ON i.id=q.pid
 WHERE i.id IS NULL OR q.qty>i.quantity-coalesce((SELECT sum(r.quantity) FROM public.stock_reservations r WHERE r.product_id=q.pid AND r.cancelled_at IS NULL),0)) THEN RAISE EXCEPTION 'Satılabilir stok yetersiz'; END IF;
 row_data:=p_row||jsonb_build_object('payments',enriched,'extra_cost',manual_cost+sum_fee,
  'extra_cost_note',concat_ws('; ',nullif(p_row->>'extra_cost_note',''),CASE WHEN sum_fee>0 THEN 'RC13 POS komisyonu '||sum_fee||' TL' END));
 result:=public.create_sale_v65(p_id,row_data,coalesce(p_finance_note,''));
 -- Existing atomic function creates exactly one gross income. Reuse it for first leg.
 SELECT * INTO STRICT t FROM public.transactions WHERE related_table='sale' AND related_id=p_id AND type='income' FOR UPDATE;
 IF t.amount IS DISTINCT FROM total OR EXISTS(SELECT 1 FROM public.finance_account_allocations al WHERE al.transaction_id=t.id) THEN RAISE EXCEPTION 'Beklenmeyen satış kasa hareketi'; END IF;
 first_income:=t.id;
 INSERT INTO public.finance_sales_rc13(sale_id,request_row,request_parts,finance_note) VALUES(p_id,p_row,p_parts,coalesce(p_finance_note,''));
 FOR p IN SELECT value FROM jsonb_array_elements(enriched) LOOP
  method_value:=p->>'method'; amt:=(p->>'amount')::numeric; rate_value:=(p->>'rate')::numeric; fee_value:=(p->>'fee')::numeric;
  k:=CASE method_value WHEN 'cash' THEN 'Nakit' WHEN 'card' THEN 'Kart' ELSE 'Havale' END;
  part_count:=part_count+1;
  IF part_count=1 THEN
   UPDATE public.transactions SET amount=amt,description=t.description||' · '||k WHERE id=first_income;
   income_id_value:=first_income;
  ELSE
   INSERT INTO public.transactions(type,category,amount,description,transaction_date,customer,related_table,related_id)
   VALUES('income',t.category,amt,t.description||' · '||k,t.transaction_date,t.customer,'sale',p_id) RETURNING id INTO income_id_value;
  END IF;
  INSERT INTO public.finance_account_allocations(transaction_id,account_id) VALUES(income_id_value,(p->>'accountId')::uuid);
  expense_id_value:=NULL;
  IF fee_value>0 THEN
   expense_id_value:=public.v77_pos_fee(income_id_value,rate_value);
   IF NOT EXISTS(SELECT 1 FROM public.transactions e JOIN public.finance_account_allocations al ON al.transaction_id=e.id WHERE e.id=expense_id_value AND e.type='expense' AND e.amount=fee_value AND al.account_id=(p->>'accountId')::uuid) THEN RAISE EXCEPTION 'POS komisyonu uyuşmuyor'; END IF;
  END IF;
  INSERT INTO public.finance_sale_parts_rc13(income_id,sale_id,account_id,method,amount,rate,fee,expense_id)
  VALUES(income_id_value,p_id,(p->>'accountId')::uuid,method_value,amt,rate_value,fee_value,expense_id_value);
 END LOOP;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.create_account_sale_rc13(uuid,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_account_sale_rc13(uuid,jsonb,jsonb,text) TO authenticated;

-- Legacy edit, refund, cancel, manual fee and reallocation are not compatible with
-- account-distributed sales. Restrict only RC13 records, until a dedicated reversal exists.
CREATE OR REPLACE FUNCTION public.guard_account_sale_rc13() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.finance_sales_rc13 j WHERE j.sale_id=OLD.id) THEN
  RAISE EXCEPTION 'Hesaplı satış değiştirilemez; hesap bazlı iade/iptal henüz desteklenmiyor';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_account_sale_rc13 ON public.sales;
CREATE TRIGGER guard_account_sale_rc13 BEFORE UPDATE OR DELETE ON public.sales FOR EACH ROW EXECUTE FUNCTION public.guard_account_sale_rc13();

CREATE OR REPLACE FUNCTION public.guard_account_movement_rc13() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE old_id uuid; new_id uuid;
BEGIN
 IF TG_TABLE_NAME='transactions' THEN
  IF TG_OP<>'INSERT' THEN old_id:=OLD.id; END IF;
  IF TG_OP<>'DELETE' THEN new_id:=NEW.id; END IF;
 ELSIF TG_TABLE_NAME='finance_account_allocations' THEN
  IF TG_OP<>'INSERT' THEN old_id:=OLD.transaction_id; END IF;
  IF TG_OP<>'DELETE' THEN new_id:=NEW.transaction_id; END IF;
 ELSE
  IF TG_OP<>'INSERT' THEN old_id:=OLD.income_id; END IF;
  IF TG_OP<>'DELETE' THEN new_id:=NEW.income_id; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM public.finance_sale_parts_rc13 p WHERE p.income_id IN (old_id,new_id) OR p.expense_id IN (old_id,new_id)) THEN
  RAISE EXCEPTION 'RC13 satış hareketi sabittir; ikinci komisyon/eşleştirme yapılamaz';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_account_movement_rc13 ON public.transactions;
CREATE TRIGGER guard_account_movement_rc13 BEFORE UPDATE OR DELETE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.guard_account_movement_rc13();
DROP TRIGGER IF EXISTS guard_account_movement_rc13 ON public.finance_account_allocations;
CREATE TRIGGER guard_account_movement_rc13 BEFORE INSERT OR UPDATE OR DELETE ON public.finance_account_allocations FOR EACH ROW EXECUTE FUNCTION public.guard_account_movement_rc13();
DROP TRIGGER IF EXISTS guard_account_movement_rc13 ON public.finance_pos_fees;
CREATE TRIGGER guard_account_movement_rc13 BEFORE INSERT OR UPDATE OR DELETE ON public.finance_pos_fees FOR EACH ROW EXECUTE FUNCTION public.guard_account_movement_rc13();
REVOKE ALL ON FUNCTION public.guard_account_sale_rc13(),public.guard_account_movement_rc13() FROM PUBLIC,anon,authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
