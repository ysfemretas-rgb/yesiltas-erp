BEGIN;
CREATE TABLE IF NOT EXISTS public.finance_named_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
 kind text NOT NULL CHECK (kind IN ('cash','bank','pos')), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind,name)
);
CREATE TABLE IF NOT EXISTS public.finance_account_allocations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), transaction_id uuid NOT NULL UNIQUE REFERENCES public.transactions(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES public.finance_named_accounts(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.finance_account_transfers (
 id uuid PRIMARY KEY, from_account uuid NOT NULL REFERENCES public.finance_named_accounts(id), to_account uuid NOT NULL REFERENCES public.finance_named_accounts(id),
 amount numeric NOT NULL CHECK (amount > 0 AND amount <= 999999999 AND amount = round(amount,2)), CHECK(from_account <> to_account), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.finance_account_counts (
 id uuid PRIMARY KEY, account_id uuid NOT NULL REFERENCES public.finance_named_accounts(id), counted numeric NOT NULL CHECK(counted >= 0 AND counted <= 999999999 AND counted = round(counted,2)),
 recorded_net numeric NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['finance_named_accounts','finance_account_allocations','finance_account_transfers','finance_account_counts'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated',t);
 EXECUTE format('GRANT SELECT, INSERT ON public.%I TO authenticated',t);
 EXECUTE format('DROP POLICY IF EXISTS manager_read ON public.%I',t);
 EXECUTE format('DROP POLICY IF EXISTS manager_insert ON public.%I',t);
 EXECUTE format('CREATE POLICY manager_read ON public.%I FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role=''Yönetici'' AND p.is_active))',t);
 EXECUTE format('CREATE POLICY manager_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role=''Yönetici'' AND p.is_active))',t);
 END LOOP;
END $$;
-- Allocation correction is allowed; transfers and counts are append-only.
GRANT UPDATE ON public.finance_account_allocations TO authenticated;
DROP POLICY IF EXISTS manager_update ON public.finance_account_allocations;
CREATE POLICY manager_update ON public.finance_account_allocations FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='Yönetici' AND p.is_active)) WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='Yönetici' AND p.is_active));
-- POS komisyonu: mevcut POS gelirine bir defa, tek atomik işlemle gider ekle.
CREATE TABLE IF NOT EXISTS public.finance_pos_fees (
 income_id uuid PRIMARY KEY REFERENCES public.transactions(id) ON DELETE RESTRICT,
 expense_id uuid NOT NULL UNIQUE REFERENCES public.transactions(id) ON DELETE RESTRICT,
 rate numeric NOT NULL CHECK(rate > 0 AND rate <= 100), created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.finance_pos_fees ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_pos_fees FROM anon, authenticated;
GRANT SELECT ON public.finance_pos_fees TO authenticated;
DROP POLICY IF EXISTS manager_read ON public.finance_pos_fees;
CREATE POLICY manager_read ON public.finance_pos_fees FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='Yönetici' AND p.is_active));
CREATE OR REPLACE FUNCTION public.v77_pos_fee(p_income uuid,p_rate numeric) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE t public.transactions%ROWTYPE; a uuid; e uuid; fee numeric;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 IF p_rate IS NULL OR p_rate<=0 OR p_rate>100 OR p_rate<>round(p_rate,2) THEN RAISE EXCEPTION 'Geçersiz oran'; END IF;
 SELECT * INTO t FROM public.transactions WHERE id=p_income FOR UPDATE;
 IF NOT FOUND OR t.type<>'income' OR t.amount<=0 THEN RAISE EXCEPTION 'Gelir seçin'; END IF;
 SELECT expense_id INTO e FROM public.finance_pos_fees WHERE income_id=p_income;
 IF FOUND THEN RETURN e; END IF;
 SELECT al.account_id INTO a FROM public.finance_account_allocations al JOIN public.finance_named_accounts n ON n.id=al.account_id WHERE al.transaction_id=p_income AND n.kind='pos';
 IF a IS NULL THEN RAISE EXCEPTION 'Önce POS hesabına eşleştirin'; END IF;
 fee:=round(t.amount*p_rate/100,2);
 IF fee<=0 THEN RAISE EXCEPTION 'Komisyon sıfır'; END IF;
 INSERT INTO public.transactions(type,amount,category,description,transaction_date,related_table,finance_account) VALUES('expense',fee,'POS Komisyonu','POS komisyonu: '||p_income::text,t.transaction_date,'manual','pos') RETURNING id INTO e;
 INSERT INTO public.finance_account_allocations(transaction_id,account_id) VALUES(e,a);
 INSERT INTO public.finance_pos_fees(income_id,expense_id,rate) VALUES(p_income,e,p_rate);
 RETURN e;
END $$;
REVOKE ALL ON FUNCTION public.v77_pos_fee(uuid,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v77_pos_fee(uuid,numeric) TO authenticated;
COMMIT;
NOTIFY pgrst, 'reload schema';
