-- Ön sürüm. Önce ayrı test projesinde çalıştırın. Mevcut satışları değiştirmez.
BEGIN;
CREATE OR REPLACE FUNCTION public.v89_device_cost_totals()
RETURNS TABLE(product_id uuid,total numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.is_active) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 RETURN QUERY SELECT d.product_id,sum(d.amount) FROM public.device_cost_entries d JOIN public.inventory i ON i.id=d.product_id WHERE i.quantity>0 AND i.category='İkinci El' AND i.purchase_currency='TRY' AND coalesce(trim(i.imei),'')<>'' GROUP BY d.product_id;
END $$;
REVOKE ALL ON FUNCTION public.v89_device_cost_totals() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v89_device_cost_totals() TO authenticated;
CREATE OR REPLACE FUNCTION public.v89_guard_device_cost() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE item jsonb; i public.inventory%ROWTYPE; extra numeric; expected numeric; actual numeric;
BEGIN
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  SELECT * INTO STRICT i FROM public.inventory WHERE id=(item->>'productId')::uuid FOR SHARE;
  IF i.category='İkinci El' AND i.purchase_currency='TRY' AND coalesce(trim(i.imei),'')<>'' THEN
   SELECT coalesce(sum(amount),0) INTO extra FROM public.device_cost_entries WHERE product_id=i.id;
   IF extra>0 THEN
    IF i.purchase_price IS NULL OR i.purchase_price<0 THEN RAISE EXCEPTION 'Cihaz alış maliyeti eksik'; END IF;
    expected:=round(i.purchase_price+extra,2);
    actual:=(item->>'purchasePrice')::numeric;
    IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Cihaz maliyeti değişti. Satış taslağını yeniden açın.'; END IF;
   END IF;
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.v89_guard_device_cost() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS v89_guard_device_cost ON public.sales;
CREATE TRIGGER v89_guard_device_cost BEFORE INSERT ON public.sales FOR EACH ROW EXECUTE FUNCTION public.v89_guard_device_cost();
COMMIT;
NOTIFY pgrst,'reload schema';
