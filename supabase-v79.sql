BEGIN;
CREATE TABLE IF NOT EXISTS public.device_cost_entries (
 id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES public.inventory(id) ON DELETE RESTRICT,
 imei text NOT NULL, category text NOT NULL CHECK(category IN ('Ekran','Batarya','Yedek Parça','İşçilik','Diğer')),
 amount numeric NOT NULL CHECK(amount>0 AND amount<=999999999 AND amount=round(amount,2)),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=250), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS device_cost_entries_product_idx ON public.device_cost_entries(product_id);
ALTER TABLE public.device_cost_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.device_cost_entries FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.device_cost_entries TO authenticated;
DROP POLICY IF EXISTS manager_read ON public.device_cost_entries;
CREATE POLICY manager_read ON public.device_cost_entries FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='Yönetici' AND p.is_active));
CREATE OR REPLACE FUNCTION public.v79_add_device_cost(p_id uuid,p_product uuid,p_category text,p_amount numeric,p_note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE i public.inventory%ROWTYPE; old public.device_cost_entries%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 SELECT * INTO i FROM public.inventory WHERE id=p_product FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cihaz bulunamadı'; END IF;
 SELECT * INTO old FROM public.device_cost_entries WHERE id=p_id;
 IF FOUND THEN
 IF old.product_id=p_product AND old.category=p_category AND old.amount=p_amount AND old.note=coalesce(p_note,'') THEN RETURN p_id; END IF;
 RAISE EXCEPTION 'İstek kimliği çakışması'; END IF;
 IF i.category IS DISTINCT FROM 'İkinci El' OR i.quantity IS DISTINCT FROM 1 OR i.purchase_currency IS DISTINCT FROM 'TRY' OR coalesce(trim(i.imei),'')='' THEN RAISE EXCEPTION 'Yalnız stoktaki TL alışlı tekil IMEI cihazı'; END IF;
 INSERT INTO public.device_cost_entries(id,product_id,imei,category,amount,note) VALUES(p_id,p_product,i.imei,p_category,p_amount,coalesce(p_note,'')); RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION public.v79_add_device_cost(uuid,uuid,text,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v79_add_device_cost(uuid,uuid,text,numeric,text) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
