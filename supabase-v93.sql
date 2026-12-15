BEGIN;
CREATE TABLE IF NOT EXISTS public.purchase_landed_costs (
 purchase_id uuid PRIMARY KEY REFERENCES public.purchases(id) ON DELETE RESTRICT,
 shipping numeric NOT NULL CHECK(shipping BETWEEN 0 AND 999999999 AND shipping=round(shipping,2)),
 customs numeric NOT NULL CHECK(customs BETWEEN 0 AND 999999999 AND customs=round(customs,2)),
 source_items jsonb NOT NULL, allocation jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), created_by uuid NOT NULL
);
ALTER TABLE public.purchase_landed_costs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.purchase_landed_costs FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.purchase_landed_costs TO authenticated;
DROP POLICY IF EXISTS manager_read ON public.purchase_landed_costs;
CREATE POLICY manager_read ON public.purchase_landed_costs FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active));
CREATE OR REPLACE FUNCTION public.v93_save_landed_cost(p_purchase uuid,p_shipping numeric,p_customs numeric,p_expected jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE src jsonb; result jsonb; old public.purchase_landed_costs%ROWTYPE; total numeric; cents numeric;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 IF p_shipping IS NULL OR p_customs IS NULL OR NOT (p_shipping BETWEEN 0 AND 999999999 AND p_customs BETWEEN 0 AND 999999999 AND p_shipping=round(p_shipping,2) AND p_customs=round(p_customs,2)) OR p_shipping+p_customs<=0 THEN RAISE EXCEPTION 'Geçersiz masraf'; END IF;
 SELECT items::jsonb INTO src FROM public.purchases WHERE id=p_purchase AND kind='supplier' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tedarikçi alışı bulunamadı'; END IF;
 IF (SELECT jsonb_agg(jsonb_build_object('quantity',(x->>'quantity')::numeric,'unitCostTRY',(x->>'unitCostTRY')::numeric,'name',coalesce(x->>'name','')) ORDER BY ord) FROM jsonb_array_elements(src) WITH ORDINALITY t(x,ord)) IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'Alış değişti; yeniden açın'; END IF;
 SELECT * INTO old FROM public.purchase_landed_costs WHERE purchase_id=p_purchase;
 IF FOUND THEN IF old.shipping=p_shipping AND old.customs=p_customs AND old.source_items=src THEN RETURN; END IF; RAISE EXCEPTION 'Bu alış için masraf zaten kayıtlı'; END IF;
 IF jsonb_typeof(src)<>'array' OR jsonb_array_length(src)=0 THEN RAISE EXCEPTION 'Geçersiz satırlar'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(src) x WHERE coalesce((x->>'quantity')::numeric,0)<=0 OR (x->>'quantity')::numeric<>trunc((x->>'quantity')::numeric) OR coalesce((x->>'unitCostTRY')::numeric,-1)<0) THEN RAISE EXCEPTION 'Geçersiz satır maliyeti'; END IF;
 SELECT sum((x->>'quantity')::numeric*(x->>'unitCostTRY')::numeric) INTO total FROM jsonb_array_elements(src) x;
 IF total IS NULL OR total<=0 THEN RAISE EXCEPTION 'Pozitif alış toplamı gerekir'; END IF;
 cents=(p_shipping+p_customs)*100;
 WITH weights AS (SELECT ord, (x->>'quantity')::numeric qty,(x->>'unitCostTRY')::numeric unit FROM jsonb_array_elements(src) WITH ORDINALITY AS t(x,ord)),
 raw AS (SELECT *,qty*unit*cents/total AS exact FROM weights),
 ranked AS (SELECT *,floor(exact) AS base,row_number() OVER(ORDER BY exact-floor(exact) DESC,ord) AS rank,sum(floor(exact)) OVER() AS bases FROM raw),
 shares AS (SELECT *, (base+CASE WHEN rank<=cents-bases THEN 1 ELSE 0 END)/100 AS share FROM ranked)
 SELECT jsonb_agg(jsonb_build_object('share',share,'total',qty*unit+share,'unit',unit+share/qty) ORDER BY ord) INTO result FROM shares;
 INSERT INTO public.purchase_landed_costs(purchase_id,shipping,customs,source_items,allocation,created_by) VALUES(p_purchase,p_shipping,p_customs,src,result,auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.v93_save_landed_cost(uuid,numeric,numeric,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v93_save_landed_cost(uuid,numeric,numeric,jsonb) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
