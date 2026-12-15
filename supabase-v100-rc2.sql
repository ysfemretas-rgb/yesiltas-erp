-- Önce izole test veritabanında çalıştırın. Geçmiş satırları değiştirmez.
BEGIN;
CREATE OR REPLACE FUNCTION public.guard_repair_discount_rc2() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE gross numeric; rebate numeric;
BEGIN
 IF TG_OP='UPDATE' THEN
   IF NEW.cost IS NOT DISTINCT FROM OLD.cost AND NEW.discount IS NOT DISTINCT FROM OLD.discount THEN RETURN NEW; END IF;
 END IF;
 rebate:=coalesce(NEW.discount,0); gross:=NEW.cost+rebate;
 IF NEW.cost IS NULL OR NEW.cost::text IN ('NaN','Infinity','-Infinity') OR rebate::text IN ('NaN','Infinity','-Infinity') OR NEW.cost<0 OR rebate<0 OR gross>999999999 OR NEW.cost<>round(NEW.cost,2) OR rebate<>round(rebate,2) OR rebate>trunc(gross*0.05,2) THEN
   RAISE EXCEPTION 'Geçersiz servis ücreti veya yüzde 5 iskonto sınırı';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_repair_discount_rc2 ON public.devices;
CREATE TRIGGER guard_repair_discount_rc2 BEFORE INSERT OR UPDATE OF cost,discount ON public.devices FOR EACH ROW EXECUTE FUNCTION public.guard_repair_discount_rc2();
COMMIT;
