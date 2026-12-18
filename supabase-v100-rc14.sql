-- Apply only over confirmed RC13. No historical data changes on installation.
BEGIN;
CREATE TABLE IF NOT EXISTS public.finance_sale_cancel_rc14 (
 sale_id uuid PRIMARY KEY REFERENCES public.finance_sales_rc13(sale_id) ON DELETE RESTRICT,
 before_row jsonb NOT NULL, refund_fee boolean NOT NULL, reason text NOT NULL,
 reversal_date date NOT NULL, actor uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.finance_reversal_movements_rc14 (
 original_id uuid PRIMARY KEY REFERENCES public.transactions(id) ON DELETE RESTRICT,
 reversal_id uuid UNIQUE NOT NULL REFERENCES public.transactions(id) ON DELETE RESTRICT,
 source_kind text NOT NULL CHECK(source_kind IN ('sale','repair')),
 source_id uuid NOT NULL, account_id uuid REFERENCES public.finance_named_accounts(id),
 amount numeric NOT NULL CHECK(amount>0 AND amount=round(amount,2)),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.finance_sale_cancel_rc14 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_reversal_movements_rc14 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_sale_cancel_rc14,public.finance_reversal_movements_rc14 FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.finance_sale_cancel_rc14,public.finance_reversal_movements_rc14 TO authenticated;
DROP POLICY IF EXISTS rc14_manager_read ON public.finance_sale_cancel_rc14;
CREATE POLICY rc14_manager_read ON public.finance_sale_cancel_rc14 FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE));
DROP POLICY IF EXISTS rc14_manager_read ON public.finance_reversal_movements_rc14;
CREATE POLICY rc14_manager_read ON public.finance_reversal_movements_rc14 FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE));

-- Only the exact one-way transition backed by a private journal is permitted.
CREATE OR REPLACE FUNCTION public.guard_account_sale_rc13() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.finance_sales_rc13 j WHERE j.sale_id=OLD.id) THEN
  IF TG_OP='UPDATE' THEN
   IF OLD.sale_status='completed' AND NEW.sale_status='cancelled'
    AND (to_jsonb(NEW)-'sale_status'-'updated_at')=(to_jsonb(OLD)-'sale_status'-'updated_at')
    AND EXISTS(SELECT 1 FROM public.finance_sale_cancel_rc14 j WHERE j.sale_id=OLD.id AND j.before_row=to_jsonb(OLD)) THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Hesaplı satış değiştirilemez; yalnız RC14 tam iade fonksiyonu kullanılabilir';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;

-- Original and reversal ledger movements are immutable; not available for reallocation or new POS fees.
CREATE OR REPLACE FUNCTION public.guard_reversals_rc14() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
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
 IF EXISTS(SELECT 1 FROM public.finance_reversal_movements_rc14 r WHERE r.original_id IN(old_id,new_id) OR r.reversal_id IN(old_id,new_id)) THEN RAISE EXCEPTION 'RC14 iade ve asıl hareketi değiştirilemez'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_reversals_rc14 ON public.transactions;
CREATE TRIGGER guard_reversals_rc14 BEFORE UPDATE OR DELETE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.guard_reversals_rc14();
DROP TRIGGER IF EXISTS guard_reversals_rc14 ON public.finance_account_allocations;
CREATE TRIGGER guard_reversals_rc14 BEFORE INSERT OR UPDATE OR DELETE ON public.finance_account_allocations FOR EACH ROW EXECUTE FUNCTION public.guard_reversals_rc14();
DROP TRIGGER IF EXISTS guard_reversals_rc14 ON public.finance_pos_fees;
CREATE TRIGGER guard_reversals_rc14 BEFORE INSERT OR UPDATE OR DELETE ON public.finance_pos_fees FOR EACH ROW EXECUTE FUNCTION public.guard_reversals_rc14();
REVOKE ALL ON FUNCTION public.guard_reversals_rc14() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.cancel_account_sale_rc14(p_sale uuid,p_date date,p_refund_fee boolean,p_reason text DEFAULT '') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE s public.sales%ROWTYPE; j public.finance_sale_cancel_rc14%ROWTYPE; p public.finance_sale_parts_rc13%ROWTYPE;
 t public.transactions%ROWTYPE; e public.transactions%ROWTYPE; d record; nm text; rid uuid; gross numeric; fee_total numeric; before_doc jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 IF p_sale IS NULL OR p_date IS NULL OR p_refund_fee IS NULL OR length(coalesce(p_reason,''))>500 THEN RAISE EXCEPTION 'Geçersiz iade isteği'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_sale::text,0));
 SELECT * INTO STRICT s FROM public.sales WHERE id=p_sale FOR UPDATE;
 SELECT * INTO j FROM public.finance_sale_cancel_rc14 WHERE sale_id=p_sale;
 IF FOUND THEN
  IF j.refund_fee IS DISTINCT FROM p_refund_fee OR j.reason IS DISTINCT FROM coalesce(p_reason,'') OR j.reversal_date IS DISTINCT FROM p_date THEN RAISE EXCEPTION 'Satış önceden farklı iade isteğiyle iptal edildi'; END IF;
  IF s.sale_status IS DISTINCT FROM 'cancelled' THEN RAISE EXCEPTION 'İptal geçmişi uyuşmuyor'; END IF;
  RETURN to_jsonb(s);
 END IF;
 SELECT request_row INTO STRICT before_doc FROM public.finance_sales_rc13 WHERE sale_id=p_sale;
 IF s.sale_status IS DISTINCT FROM 'completed' OR s.paid_amount IS DISTINCT FROM s.total_price OR s.remaining_amount IS DISTINCT FROM 0::numeric OR s.total_price<=0
 OR s.items::jsonb IS DISTINCT FROM before_doc->'items' OR s.trade_in IS NOT NULL AND s.trade_in::jsonb<>'null'::jsonb
 OR coalesce(s.refunds::jsonb,'[]'::jsonb)<>'[]'::jsonb OR coalesce(s.installment_plan::jsonb,'[]'::jsonb)<>'[]'::jsonb
 OR EXISTS(SELECT 1 FROM public.debts WHERE source_id=p_sale) OR EXISTS(SELECT 1 FROM public.collection_journal_rc8 WHERE source_id=p_sale) THEN RAISE EXCEPTION 'Satış değişmiş veya desteklenmeyen bağlantı var'; END IF;
 SELECT sum(x.amount),sum(x.fee) INTO gross,fee_total FROM public.finance_sale_parts_rc13 x WHERE x.sale_id=p_sale;
 IF gross IS DISTINCT FROM s.total_price OR fee_total IS NULL OR (p_refund_fee AND fee_total=0) THEN RAISE EXCEPTION 'Ödeme/komisyon toplamı uyuşmuyor'; END IF;
 -- Require exact original sale movements, no unexpected linked transaction.
 PERFORM 1 FROM public.transactions WHERE related_id=p_sale ORDER BY id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.transactions x WHERE x.related_id=p_sale AND NOT EXISTS(SELECT 1 FROM public.finance_sale_parts_rc13 y WHERE y.sale_id=p_sale AND (y.income_id=x.id OR y.expense_id=x.id))) THEN RAISE EXCEPTION 'Beklenmeyen bağlı kasa hareketi'; END IF;
 FOR p IN SELECT * FROM public.finance_sale_parts_rc13 WHERE sale_id=p_sale ORDER BY income_id LOOP
  SELECT * INTO STRICT t FROM public.transactions WHERE id=p.income_id FOR UPDATE;
  IF t.type IS DISTINCT FROM 'income' OR t.related_table IS DISTINCT FROM 'sale' OR t.related_id IS DISTINCT FROM p_sale OR t.amount IS DISTINCT FROM p.amount OR
   NOT EXISTS(SELECT 1 FROM public.finance_account_allocations a WHERE a.transaction_id=t.id AND a.account_id=p.account_id) THEN RAISE EXCEPTION 'Asıl gelir/hesap uyuşmuyor'; END IF;
  IF p.fee>0 THEN
   SELECT * INTO STRICT e FROM public.transactions WHERE id=p.expense_id FOR UPDATE;
   IF e.type IS DISTINCT FROM 'expense' OR e.category IS DISTINCT FROM 'POS Komisyonu' OR e.amount IS DISTINCT FROM p.fee OR
    NOT EXISTS(SELECT 1 FROM public.finance_pos_fees f WHERE f.income_id=t.id AND f.expense_id=e.id AND f.rate=p.rate) OR
    NOT EXISTS(SELECT 1 FROM public.finance_account_allocations a WHERE a.transaction_id=e.id AND a.account_id=p.account_id) THEN RAISE EXCEPTION 'Asıl POS gideri uyuşmuyor'; END IF;
  ELSIF p.expense_id IS NOT NULL THEN RAISE EXCEPTION 'Beklenmeyen POS gideri'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.stock_movements WHERE reason IN ('RC14 satış iadesi '||p_sale,'Satış iptali v65.1 '||p_sale)) THEN RAISE EXCEPTION 'Stok iadesi zaten var'; END IF;
 IF jsonb_typeof(s.items::jsonb) IS DISTINCT FROM 'array' OR jsonb_array_length(s.items::jsonb)=0 THEN RAISE EXCEPTION 'Sepet yok'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(s.items::jsonb) x WHERE x->>'productId' IS NULL OR x->>'quantity' IS NULL OR (x->>'quantity')::numeric<=0 OR (x->>'quantity')::numeric<>trunc((x->>'quantity')::numeric)) THEN RAISE EXCEPTION 'Geçersiz stok satırı'; END IF;
 IF EXISTS(SELECT 1 FROM (SELECT (x->>'productId')::uuid pid,sum((x->>'quantity')::integer) qty FROM jsonb_array_elements(s.items::jsonb) x GROUP BY 1) q
 FULL JOIN (SELECT product_id pid,sum(delta) delta FROM public.stock_movements WHERE reason='Satış v65 '||p_sale GROUP BY 1) m USING(pid)
 WHERE q.qty IS NULL OR m.delta IS DISTINCT FROM -q.qty) THEN RAISE EXCEPTION 'Stok çıkışı satışla uyuşmuyor'; END IF;
 -- Only non-serial normal stock in this release; serialized devices need separate inspection.
 FOR d IN SELECT (x->>'productId')::uuid pid,sum((x->>'quantity')::integer)::integer qty FROM jsonb_array_elements(s.items::jsonb) x GROUP BY 1 ORDER BY 1 LOOP
  UPDATE public.inventory SET quantity=quantity+d.qty WHERE id=d.pid AND quantity>=0 AND coalesce(trim(imei),'')='' AND coalesce(btrim(category),'') NOT IN ('İkinci El','Telefon (İkinci El)') RETURNING name INTO STRICT nm;
  INSERT INTO public.stock_movements(product_id,product_name,delta,reason,user_name) VALUES(d.pid,nm,d.qty,'RC14 satış iadesi '||p_sale,auth.uid()::text);
 END LOOP;
 INSERT INTO public.finance_sale_cancel_rc14(sale_id,before_row,refund_fee,reason,reversal_date,actor) VALUES(p_sale,to_jsonb(s),p_refund_fee,coalesce(p_reason,''),p_date,auth.uid());
 FOR p IN SELECT * FROM public.finance_sale_parts_rc13 WHERE sale_id=p_sale ORDER BY income_id LOOP
  INSERT INTO public.transactions(type,category,amount,description,transaction_date,customer,related_table,related_id)
   VALUES('expense','Satış İptali',p.amount,'RC14 satış iadesi '||p.income_id,p_date,s.customer_name,'sale',p_sale) RETURNING id INTO rid;
  INSERT INTO public.finance_account_allocations(transaction_id,account_id) VALUES(rid,p.account_id);
  INSERT INTO public.finance_reversal_movements_rc14(original_id,reversal_id,source_kind,source_id,account_id,amount) VALUES(p.income_id,rid,'sale',p_sale,p.account_id,p.amount);
  IF p_refund_fee AND p.fee>0 THEN
   INSERT INTO public.transactions(type,category,amount,description,transaction_date,customer,related_table,related_id)
    VALUES('income','POS Komisyon İadesi',p.fee,'RC14 POS komisyon iadesi '||p.expense_id,p_date,s.customer_name,'sale',p_sale) RETURNING id INTO rid;
   INSERT INTO public.finance_account_allocations(transaction_id,account_id) VALUES(rid,p.account_id);
   INSERT INTO public.finance_reversal_movements_rc14(original_id,reversal_id,source_kind,source_id,account_id,amount) VALUES(p.expense_id,rid,'sale',p_sale,p.account_id,p.fee);
  END IF;
 END LOOP;
 UPDATE public.sales SET sale_status='cancelled' WHERE id=p_sale RETURNING * INTO STRICT s;
 RETURN to_jsonb(s);
END $$;

-- Paid repair: initial direct unallocated payment only, no later collections/debt or delivery.
CREATE OR REPLACE FUNCTION public.cancel_paid_repair_rc14(p_id uuid,p_cost numeric,p_paid numeric,p_remaining numeric,p_parts jsonb,p_date date) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.devices%ROWTYPE; t public.transactions%ROWTYPE; d record; nm text; rid uuid; movement_reason text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 IF p_id IS NULL OR p_date IS NULL THEN RAISE EXCEPTION 'Geçersiz istek'; END IF;
 SELECT * INTO STRICT r FROM public.devices WHERE id=p_id FOR UPDATE;
 IF r.cancelled_at_rc9 IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM public.finance_reversal_movements_rc14 WHERE source_kind='repair' AND source_id=p_id) THEN RETURN to_jsonb(r); END IF;
  RAISE EXCEPTION 'Servis önceden iptal edilmiş';
 END IF;
 IF r.status IS NULL OR r.status NOT IN ('waiting','in_progress') OR r.stage IN ('delivered','completed') OR r.delivered_date IS NOT NULL OR r.completed_date IS NOT NULL OR
  r.payment_type IS NULL OR r.payment_type NOT IN ('cash','partial') OR r.paid_amount IS NULL OR r.paid_amount<=0 OR r.cost IS NULL OR r.cost<r.paid_amount OR r.remaining_amount IS DISTINCT FROM r.cost-r.paid_amount OR coalesce(r.labor_cost,0)<>0 THEN RAISE EXCEPTION 'Yalnız teslim edilmemiş doğrudan ödemeli, işçilik maliyeti olmayan servis desteklenir'; END IF;
 IF r.cost IS DISTINCT FROM p_cost OR r.paid_amount IS DISTINCT FROM p_paid OR r.remaining_amount IS DISTINCT FROM p_remaining OR coalesce(r.parts,'[]'::jsonb) IS DISTINCT FROM p_parts THEN RAISE EXCEPTION 'Servis değişti; yenileyin'; END IF;
 IF EXISTS(SELECT 1 FROM public.debts WHERE source_id=p_id) OR EXISTS(SELECT 1 FROM public.collection_journal_rc8 WHERE source_id=p_id) THEN RAISE EXCEPTION 'Bağlı borç veya sonraki tahsilat var'; END IF;
 SELECT * INTO STRICT t FROM public.transactions WHERE related_id=p_id FOR UPDATE;
 IF t.type IS DISTINCT FROM 'income' OR t.related_table IS DISTINCT FROM 'repair' OR t.category IS DISTINCT FROM 'Tamir Geliri' OR t.amount IS DISTINCT FROM r.paid_amount OR coalesce(t.finance_account,'unassigned')<>'unassigned' OR EXISTS(SELECT 1 FROM public.finance_account_allocations a WHERE a.transaction_id=t.id) OR EXISTS(SELECT 1 FROM public.finance_pos_fees f WHERE f.income_id=t.id) THEN RAISE EXCEPTION 'İlk servis geliri uyuşmuyor veya hesaba atanmış'; END IF;
 IF jsonb_typeof(p_parts) IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_parts) x WHERE x->>'productId' IS NULL OR x->>'quantity' IS NULL OR (x->>'quantity')::numeric<=0 OR (x->>'quantity')::numeric<>trunc((x->>'quantity')::numeric)) THEN RAISE EXCEPTION 'Geçersiz parça listesi'; END IF;
 IF coalesce(r.repair_code,'')='' THEN RAISE EXCEPTION 'Servis kodu yok'; END IF;
 movement_reason:='Tamir v64 '||r.repair_code;
 IF EXISTS(SELECT 1 FROM (SELECT (x->>'productId')::uuid pid,sum((x->>'quantity')::integer) qty FROM jsonb_array_elements(p_parts) x GROUP BY 1) q
 FULL JOIN (SELECT product_id pid,sum(delta) delta FROM public.stock_movements WHERE reason=movement_reason GROUP BY 1 HAVING sum(delta)<>0) m USING(pid)
 WHERE q.qty IS NULL OR m.delta IS DISTINCT FROM -q.qty) THEN RAISE EXCEPTION 'Parça geçmişi uyuşmuyor'; END IF;
 FOR d IN SELECT (x->>'productId')::uuid pid,sum((x->>'quantity')::integer)::integer qty FROM jsonb_array_elements(p_parts) x GROUP BY 1 ORDER BY 1 LOOP
  UPDATE public.inventory SET quantity=quantity+d.qty WHERE id=d.pid AND quantity>=0 RETURNING name INTO STRICT nm;
  INSERT INTO public.stock_movements(product_id,product_name,delta,reason,user_name) VALUES(d.pid,nm,d.qty,'RC14 servis iptali '||p_id,auth.uid()::text);
 END LOOP;
 INSERT INTO public.repair_cancel_journal_rc9(repair_id,before_row,actor) VALUES(p_id,to_jsonb(r),auth.uid());
 INSERT INTO public.transactions(type,category,amount,description,transaction_date,customer,related_table,related_id)
 VALUES('expense','Servis İptali',r.paid_amount,'RC14 servis iadesi '||t.id,p_date,r.customer_name,'repair',p_id) RETURNING id INTO rid;
 INSERT INTO public.finance_reversal_movements_rc14(original_id,reversal_id,source_kind,source_id,amount) VALUES(t.id,rid,'repair',p_id,r.paid_amount);
 -- Preserve legal status value (RC9.1 fix); cancellation marker is authoritative.
 UPDATE public.devices SET cancelled_at_rc9=now(),cost=0,discount=0,paid_amount=0,remaining_amount=0,parts='[]'::jsonb,parts_cost=0 WHERE id=p_id RETURNING * INTO STRICT r;
 RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.cancel_account_sale_rc14(uuid,date,boolean,text),public.cancel_paid_repair_rc14(uuid,numeric,numeric,numeric,jsonb,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_account_sale_rc14(uuid,date,boolean,text),public.cancel_paid_repair_rc14(uuid,numeric,numeric,numeric,jsonb,date) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
