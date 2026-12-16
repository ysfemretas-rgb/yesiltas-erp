BEGIN;
-- Preserve the verified RC10.1 hotfix, including on installations still at RC10.
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.convert_reservation_rc10(uuid,uuid,uuid,numeric,numeric,date)'::regprocedure);
 IF strpos(d,' AND p_cost=round(p_cost,2)')>0 THEN EXECUTE replace(d,' AND p_cost=round(p_cost,2)',''); END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='v77_pos_fee' AND p.proargnames[1:2]=ARRAY['p_income','p_rate']::text[]) THEN RAISE EXCEPTION 'Mevcut POS fonksiyonu bulunamadı'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.finance_pos_rates_rc11 (
 account_id uuid PRIMARY KEY REFERENCES public.finance_named_accounts(id),
 rate numeric NOT NULL CHECK(rate>0 AND rate<=100 AND rate=round(rate,2)),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.finance_pos_rates_rc11 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_pos_rates_rc11 FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.finance_pos_rates_rc11 TO authenticated;
DROP POLICY IF EXISTS rc11_manager_read ON public.finance_pos_rates_rc11;
CREATE POLICY rc11_manager_read ON public.finance_pos_rates_rc11 FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active));
CREATE OR REPLACE FUNCTION public.rc11_set_pos_rate(p_account uuid,p_rate numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.finance_named_accounts WHERE id=p_account AND kind='pos') THEN RAISE EXCEPTION 'POS hesabı gerekli'; END IF;
 IF p_rate IS NULL OR p_rate<0 OR p_rate>100 OR p_rate<>round(p_rate,2) THEN RAISE EXCEPTION 'Geçersiz oran'; END IF;
 IF p_rate=0 THEN DELETE FROM public.finance_pos_rates_rc11 WHERE account_id=p_account; ELSE INSERT INTO public.finance_pos_rates_rc11(account_id,rate) VALUES(p_account,p_rate) ON CONFLICT(account_id) DO UPDATE SET rate=excluded.rate,updated_at=now(); END IF;
END $$;
CREATE OR REPLACE FUNCTION public.rc11_allocate(p_transaction uuid,p_account uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE t public.transactions%ROWTYPE; a public.finance_named_accounts%ROWTYPE; old_account uuid; rate_value numeric;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 SELECT * INTO STRICT t FROM public.transactions WHERE id=p_transaction FOR UPDATE;
 SELECT * INTO STRICT a FROM public.finance_named_accounts WHERE id=p_account;
 SELECT account_id INTO old_account FROM public.finance_account_allocations WHERE transaction_id=t.id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.finance_pos_fees WHERE income_id=t.id) THEN
  IF old_account IS DISTINCT FROM a.id THEN RAISE EXCEPTION 'Komisyonlu hareket başka hesaba taşınamaz'; END IF;
  RETURN;
 END IF;
 INSERT INTO public.finance_account_allocations(transaction_id,account_id) VALUES(t.id,a.id) ON CONFLICT(transaction_id) DO UPDATE SET account_id=excluded.account_id;
 SELECT rate INTO rate_value FROM public.finance_pos_rates_rc11 WHERE account_id=a.id;
 IF a.kind='pos' AND t.type='income' AND rate_value IS NOT NULL AND round(t.amount*rate_value/100,2)>0 THEN
  PERFORM public.v77_pos_fee(p_income=>t.id,p_rate=>rate_value);
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.rc11_set_pos_rate(uuid,numeric),public.rc11_allocate(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rc11_set_pos_rate(uuid,numeric),public.rc11_allocate(uuid,uuid) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
