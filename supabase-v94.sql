BEGIN;
-- Sınırlı v93 denetimi: hiçbir kalıcı test kaydı veya toplu silme yok.
CREATE OR REPLACE FUNCTION public.v94_check_landed_cost(p_purchase uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE src jsonb; expected jsonb; result jsonb; rejected boolean; n integer;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Yönetici yetkisi gerekli'; END IF;
 IF EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.purchase_landed_costs'::regclass AND NOT tgisinternal AND tgenabled<>'D') THEN RAISE EXCEPTION 'Masraf tablosunda ek tetikleyici var; test durduruldu'; END IF;
 SELECT items::jsonb INTO src FROM public.purchases WHERE id=p_purchase AND kind='supplier' FOR UPDATE;
 IF NOT FOUND OR src IS NULL OR jsonb_typeof(src)<>'array' THEN RAISE EXCEPTION 'Uygun alış bulunamadı'; END IF;
 IF EXISTS(SELECT 1 FROM public.purchase_landed_costs WHERE purchase_id=p_purchase) THEN RAISE EXCEPTION 'Mevcut masraf belgesi var; test durduruldu'; END IF;
 SELECT jsonb_agg(jsonb_build_object('quantity',(x->>'quantity')::numeric,'unitCostTRY',(x->>'unitCostTRY')::numeric,'name',coalesce(x->>'name','')) ORDER BY ord) INTO expected FROM jsonb_array_elements(src) WITH ORDINALITY t(x,ord);
 BEGIN
  PERFORM public.v93_save_landed_cost(p_purchase,60,40,expected);
  SELECT jsonb_build_object('allocation',allocation,'total',(SELECT sum((a->>'share')::numeric) FROM jsonb_array_elements(allocation) a)) INTO result FROM public.purchase_landed_costs WHERE purchase_id=p_purchase;
  IF result IS NULL OR (result->>'total')::numeric IS DISTINCT FROM 100::numeric THEN RAISE EXCEPTION 'Dağıtım toplamı hatalı'; END IF;
  PERFORM public.v93_save_landed_cost(p_purchase,60,40,expected);
  SELECT count(*) INTO n FROM public.purchase_landed_costs WHERE purchase_id=p_purchase;
  IF n<>1 THEN RAISE EXCEPTION 'Mükerrer belge'; END IF;
  rejected:=false;
  BEGIN PERFORM public.v93_save_landed_cost(p_purchase,61,40,expected); EXCEPTION WHEN raise_exception THEN IF SQLERRM='Bu alış için masraf zaten kayıtlı' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Farklı tutar kabul edildi'; END IF;
  rejected:=false;
  BEGIN PERFORM public.v93_save_landed_cost(p_purchase,-1,40,expected); EXCEPTION WHEN raise_exception THEN IF SQLERRM='Geçersiz masraf' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Negatif tutar kabul edildi'; END IF;
  rejected:=false;
  BEGIN PERFORM public.v93_save_landed_cost(p_purchase,60,40,'[]'::jsonb); EXCEPTION WHEN raise_exception THEN IF SQLERRM='Alış değişti; yeniden açın' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Eski satır kontrolü başarısız'; END IF;
  RAISE EXCEPTION USING ERRCODE='Z9401', MESSAGE='v94 kontrollü geri alma';
 EXCEPTION WHEN SQLSTATE 'Z9401' THEN
  IF SQLERRM<>'v94 kontrollü geri alma' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT 1 FROM public.purchase_landed_costs WHERE purchase_id=p_purchase) THEN RAISE EXCEPTION 'Geri alma doğrulanamadı'; END IF;
 RETURN result || jsonb_build_object('rollback',true,'duplicate',true,'different_amount_rejected',true,'negative_rejected',true,'stale_rejected',true);
END $$;
REVOKE ALL ON FUNCTION public.v94_check_landed_cost(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v94_check_landed_cost(uuid) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
