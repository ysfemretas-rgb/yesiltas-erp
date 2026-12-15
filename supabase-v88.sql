-- Ön sürüm: yalnız yeni satışlarda sunucu iskonto sınırı. Önce test ortamı.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sale_discount_policy_v88 (
 id integer PRIMARY KEY CHECK(id=1),
 max_percent numeric NOT NULL CHECK(max_percent BETWEEN 0 AND 100)
);
INSERT INTO public.sale_discount_policy_v88 VALUES(1,5) ON CONFLICT(id) DO NOTHING;
ALTER TABLE public.sale_discount_policy_v88 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sale_discount_policy_v88 FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.sale_discount_policy_v88 TO authenticated;
DROP POLICY IF EXISTS read_policy_v88 ON public.sale_discount_policy_v88;
CREATE POLICY read_policy_v88 ON public.sale_discount_policy_v88 FOR SELECT TO authenticated USING(auth.uid() IS NOT NULL);
CREATE OR REPLACE FUNCTION public.guard_new_sale_discount_v88() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE item jsonb; list_total numeric:=0; line_total numeric:=0; line_discount numeric:=0; qty numeric; price numeric; list_price numeric; cap numeric;
BEGIN
 SELECT max_percent INTO STRICT cap FROM public.sale_discount_policy_v88 WHERE id=1;
 IF jsonb_typeof(NEW.items) IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.items)=0 THEN RAISE EXCEPTION 'Satış sepeti geçersiz'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
   qty := (item->>'quantity')::numeric; price := (item->>'price')::numeric;
   SELECT sale_price INTO STRICT list_price FROM public.inventory WHERE id=(item->>'productId')::uuid FOR SHARE;
   IF qty IS NULL OR qty<=0 OR qty<>trunc(qty) OR price IS NULL OR price<0 OR list_price IS NULL OR list_price<0 OR qty::text IN ('NaN','Infinity','-Infinity') OR price::text IN ('NaN','Infinity','-Infinity') OR list_price::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Geçersiz satış satırı'; END IF;
   list_total:=list_total+list_price*qty;
   line_total:=line_total+price*qty;
   line_discount:=line_discount+greatest(0,list_price-price)*qty;
 END LOOP;
 IF NEW.payment_method='gift' THEN RETURN NEW; END IF;
 IF NEW.discount IS NULL OR NEW.discount<0 OR NEW.discount::text IN ('NaN','Infinity','-Infinity') OR NEW.total_price IS NULL OR NEW.total_price::text IN ('NaN','Infinity','-Infinity') OR NEW.total_price<0 OR abs(NEW.total_price-(line_total-NEW.discount))>0.005 THEN RAISE EXCEPTION 'Satış toplamı veya iskonto tutarsız'; END IF;
 IF line_discount+NEW.discount>list_total*cap/100+0.005 THEN RAISE EXCEPTION 'Sunucu iskonto sınırı aşıldı (% yüzde)',cap; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_new_sale_discount_v88() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS guard_new_sale_discount_v88 ON public.sales;
CREATE TRIGGER guard_new_sale_discount_v88 BEFORE INSERT ON public.sales FOR EACH ROW EXECUTE FUNCTION public.guard_new_sale_discount_v88();
COMMIT;
NOTIFY pgrst,'reload schema';
