BEGIN;
-- Yalnızca uygulamanın ürettiği dahili barkodlar; mevcut mükerrer varsa migration durur.
CREATE UNIQUE INDEX IF NOT EXISTS inventory_internal_barcode_rc8 ON public.inventory (upper(btrim(supplier_barcode))) WHERE upper(btrim(supplier_barcode)) ~ '^YT-[0-9A-F]{32}$';
CREATE TABLE IF NOT EXISTS public.collection_journal_rc8 (
 id uuid PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('sale','repair')), source_id uuid NOT NULL,
 debt_id uuid NOT NULL, income_id uuid NOT NULL UNIQUE, reversal_id uuid UNIQUE,
 amount numeric NOT NULL CHECK(amount>0), before_paid numeric NOT NULL, before_remaining numeric NOT NULL,
 before_debt jsonb NOT NULL, after_debt jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), cancelled_at timestamptz
);
ALTER TABLE public.collection_journal_rc8 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.collection_journal_rc8 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.collect_rc8(p_id uuid,p_kind text,p_source uuid,p_amount numeric,p_date date) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r jsonb; d public.debts%ROWTYPE; a numeric; b numeric; n numeric; tid uuid; oldd jsonb; j public.collection_journal_rc8%ROWTYPE; st text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Yönetici yetkisi gerekli'; END IF;
 IF p_id IS NULL OR p_source IS NULL OR p_date IS NULL OR p_kind IS NULL OR p_kind NOT IN ('sale','repair') OR p_amount IS NULL OR NOT (p_amount>0 AND p_amount<=999999999 AND p_amount=round(p_amount,2)) THEN RAISE EXCEPTION 'Geçersiz tahsilat'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 SELECT * INTO j FROM public.collection_journal_rc8 WHERE id=p_id;
 IF FOUND THEN
  IF j.kind<>p_kind OR j.source_id<>p_source OR j.amount<>p_amount OR j.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'İstek kimliği kullanılmış'; END IF;
  RETURN jsonb_build_object('paid',j.before_paid+j.amount,'remaining',j.before_remaining-j.amount,'collected',j.amount);
 END IF;
 IF p_kind='sale' THEN SELECT to_jsonb(s) INTO STRICT r FROM public.sales s WHERE id=p_source FOR UPDATE; st:='sale';
 ELSE SELECT to_jsonb(s) INTO STRICT r FROM public.devices s WHERE id=p_source FOR UPDATE; st:='device'; END IF;
 IF r->>'sale_status'='cancelled' OR r->>'payment_method'='gift' OR r->>'payment_type'='gift' OR r->>'status' IN ('İptal','İptal Edildi','cancelled') OR (CASE WHEN jsonb_typeof(r->'installment_plan')='array' THEN jsonb_array_length(r->'installment_plan')>0 ELSE false END) THEN RAISE EXCEPTION 'Bu kayıt için ayrı tahsilat işlemi gerekli'; END IF;
 a:=(r->>'paid_amount')::numeric; b:=(r->>'remaining_amount')::numeric;
 IF a IS NULL OR b IS NULL OR a<0 OR b<p_amount OR a+b>999999999 THEN RAISE EXCEPTION 'Bakiye uyuşmuyor'; END IF;
 SELECT * INTO STRICT d FROM public.debts WHERE source_type=st AND source_id=p_source FOR UPDATE;
 IF d.remaining_amount IS DISTINCT FROM b THEN RAISE EXCEPTION 'Borç bakiyesi uyuşmuyor'; END IF;
 oldd:=to_jsonb(d); n:=b-p_amount;
 IF p_kind='sale' THEN UPDATE public.sales SET paid_amount=a+p_amount,remaining_amount=n WHERE id=p_source;
 ELSE UPDATE public.devices SET paid_amount=a+p_amount,remaining_amount=n WHERE id=p_source; END IF;
 UPDATE public.debts SET total_amount=CASE WHEN n=0 THEN d.total_amount ELSE n END,paid_amount=CASE WHEN n=0 THEN d.total_amount ELSE 0 END,remaining_amount=n,status=CASE WHEN n=0 THEN 'Tamamlandı' ELSE 'Beklemede' END WHERE id=d.id RETURNING * INTO d;
 INSERT INTO public.transactions(type,category,amount,description,transaction_date,customer,related_table,related_id) VALUES('income','Borç Tahsilatı',p_amount,'RC8 tahsilat '||p_id,p_date,r->>'customer_name',p_kind,p_source) RETURNING id INTO tid;
 INSERT INTO public.collection_journal_rc8(id,kind,source_id,debt_id,income_id,amount,before_paid,before_remaining,before_debt,after_debt) VALUES(p_id,p_kind,p_source,d.id,tid,p_amount,a,b,oldd,to_jsonb(d));
 RETURN jsonb_build_object('paid',a+p_amount,'remaining',n,'collected',p_amount);
END $$;
CREATE OR REPLACE FUNCTION public.cancel_collection_rc8(p_income uuid,p_date date) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE j public.collection_journal_rc8%ROWTYPE; t public.transactions%ROWTYPE; d public.debts%ROWTYPE; r jsonb; rid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Yönetici yetkisi gerekli'; END IF;
 IF p_date IS NULL THEN RAISE EXCEPTION 'Tarih gerekli'; END IF;
 SELECT * INTO STRICT j FROM public.collection_journal_rc8 WHERE income_id=p_income FOR UPDATE;
 IF j.reversal_id IS NOT NULL THEN RETURN j.reversal_id; END IF;
 IF j.kind='sale' THEN SELECT to_jsonb(s) INTO STRICT r FROM public.sales s WHERE id=j.source_id FOR UPDATE;
 ELSE SELECT to_jsonb(s) INTO STRICT r FROM public.devices s WHERE id=j.source_id FOR UPDATE; END IF;
 SELECT * INTO STRICT d FROM public.debts WHERE id=j.debt_id FOR UPDATE;
 SELECT * INTO STRICT t FROM public.transactions WHERE id=p_income FOR UPDATE;
 IF (r->>'paid_amount')::numeric IS DISTINCT FROM j.before_paid+j.amount OR (r->>'remaining_amount')::numeric IS DISTINCT FROM j.before_remaining-j.amount OR to_jsonb(d) IS DISTINCT FROM j.after_debt OR r->>'sale_status'='cancelled' OR r->>'status' IN ('İptal','İptal Edildi','cancelled') THEN RAISE EXCEPTION 'Bakiye değişmiş; son tahsilattan başlayın'; END IF;
 IF t.type IS DISTINCT FROM 'income' OR t.category IS DISTINCT FROM 'Borç Tahsilatı' OR t.amount IS DISTINCT FROM j.amount OR t.related_id IS DISTINCT FROM j.source_id OR t.related_table IS DISTINCT FROM j.kind OR coalesce(t.finance_account,'unassigned')<>'unassigned' OR EXISTS(SELECT 1 FROM public.finance_account_allocations WHERE transaction_id=t.id) THEN RAISE EXCEPTION 'Kasa kaydı değişmiş veya hesaba atanmış'; END IF;
 IF j.kind='sale' THEN UPDATE public.sales SET paid_amount=j.before_paid,remaining_amount=j.before_remaining WHERE id=j.source_id;
 ELSE UPDATE public.devices SET paid_amount=j.before_paid,remaining_amount=j.before_remaining WHERE id=j.source_id; END IF;
 UPDATE public.debts SET total_amount=(j.before_debt->>'total_amount')::numeric,paid_amount=(j.before_debt->>'paid_amount')::numeric,remaining_amount=(j.before_debt->>'remaining_amount')::numeric,status=j.before_debt->>'status' WHERE id=j.debt_id;
 INSERT INTO public.transactions(type,category,amount,description,transaction_date,customer,related_table,related_id) VALUES('expense','Tahsilat İptali',j.amount,'RC8 tahsilat iptali '||j.id,p_date,t.customer,j.kind,j.source_id) RETURNING id INTO rid;
 UPDATE public.collection_journal_rc8 SET reversal_id=rid,cancelled_at=now() WHERE id=j.id;
 RETURN rid;
END $$;
REVOKE ALL ON FUNCTION public.collect_rc8(uuid,text,uuid,numeric,date),public.cancel_collection_rc8(uuid,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.collect_rc8(uuid,text,uuid,numeric,date),public.cancel_collection_rc8(uuid,date) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
