BEGIN;
CREATE TABLE IF NOT EXISTS public.landed_cost_applied_rc12 (
 purchase_id uuid PRIMARY KEY REFERENCES public.purchase_landed_costs(purchase_id) ON DELETE RESTRICT,
 changes jsonb NOT NULL, applied_at timestamptz NOT NULL DEFAULT now(), applied_by uuid NOT NULL
);
ALTER TABLE public.landed_cost_applied_rc12 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.landed_cost_applied_rc12 FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.landed_cost_applied_rc12 TO authenticated;
DROP POLICY IF EXISTS manager_read ON public.landed_cost_applied_rc12;
CREATE POLICY manager_read ON public.landed_cost_applied_rc12 FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active));
CREATE OR REPLACE FUNCTION public.apply_landed_cost_rc12(p_purchase uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE src jsonb; doc public.purchase_landed_costs%ROWTYPE; line jsonb; a jsonb; i public.inventory%ROWTYPE; pid uuid; qty numeric; oldcost numeric; newcost numeric; changes jsonb:='[]'; idx integer; previous jsonb; actual numeric;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 SELECT items::jsonb INTO STRICT src FROM public.purchases WHERE id=p_purchase AND kind='supplier' FOR UPDATE;
 SELECT changes INTO previous FROM public.landed_cost_applied_rc12 WHERE purchase_id=p_purchase;
 IF FOUND THEN RETURN previous; END IF;
 SELECT * INTO STRICT doc FROM public.purchase_landed_costs WHERE purchase_id=p_purchase FOR UPDATE;
 IF src IS DISTINCT FROM doc.source_items OR jsonb_typeof(src) IS DISTINCT FROM 'array' OR jsonb_array_length(src)=0 OR jsonb_array_length(src) IS DISTINCT FROM jsonb_array_length(doc.allocation) THEN RAISE EXCEPTION 'Alış veya masraf satırları değişmiş'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(src) x WHERE coalesce(x->>'inventoryId','')='' OR x->>'currency' IS DISTINCT FROM 'TRY') THEN RAISE EXCEPTION 'Yalnız stok bağlantılı TL alışları desteklenir'; END IF;
 IF (SELECT count(DISTINCT x->>'inventoryId') FROM jsonb_array_elements(src) x)<>jsonb_array_length(src) THEN RAISE EXCEPTION 'Tekrarlanan ürün satırı desteklenmez'; END IF;
 PERFORM 1 FROM public.inventory WHERE id IN (SELECT (x->>'inventoryId')::uuid FROM jsonb_array_elements(src) x) ORDER BY id FOR UPDATE;
 FOR idx IN 0..jsonb_array_length(src)-1 LOOP
  line:=src->idx; a:=doc.allocation->idx; pid:=(line->>'inventoryId')::uuid; qty:=(line->>'quantity')::numeric; oldcost:=(line->>'unitCostTRY')::numeric;
  SELECT * INTO STRICT i FROM public.inventory WHERE id=pid;
  IF qty IS NULL OR qty<=0 OR qty<>trunc(qty) OR oldcost IS NULL OR oldcost<0 OR i.quantity IS DISTINCT FROM qty OR i.total_purchased_qty IS DISTINCT FROM qty OR i.purchase_currency IS DISTINCT FROM 'TRY' OR i.purchase_price IS DISTINCT FROM oldcost OR coalesce(trim(i.imei),'')<>'' OR btrim(i.category) IN ('İkinci El','Telefon (İkinci El)') THEN RAISE EXCEPTION 'Ürün maliyeti veya stok uygun değil: %',i.name; END IF;
  IF EXISTS(SELECT 1 FROM public.purchases p CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(p.items::jsonb)='array' THEN p.items::jsonb ELSE '[]'::jsonb END) x WHERE p.id<>p_purchase AND x->>'inventoryId'=pid::text) OR EXISTS(SELECT 1 FROM public.stock_movements WHERE product_id=pid AND delta<0) OR EXISTS(SELECT 1 FROM public.device_cost_entries WHERE product_id=pid) OR EXISTS(SELECT 1 FROM public.stock_reservations WHERE product_id=pid AND cancelled_at IS NULL) OR EXISTS(SELECT 1 FROM public.sales s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.items::jsonb)='array' THEN s.items::jsonb ELSE '[]'::jsonb END) x WHERE x->>'productId'=pid::text) THEN RAISE EXCEPTION 'Ürün geçmişi veya rezervasyonu nedeniyle aktarım engellendi: %',i.name; END IF;
  IF (a->>'share')::numeric IS NULL OR (a->>'share')::numeric<0 THEN RAISE EXCEPTION 'Geçersiz masraf payı'; END IF;
  newcost:=round(oldcost+(a->>'share')::numeric/qty,4);
  IF (newcost-oldcost)*qty IS DISTINCT FROM (a->>'share')::numeric THEN RAISE EXCEPTION 'Birim maliyet hassasiyeti tam dağıtıma izin vermiyor: %',i.name; END IF;
  UPDATE public.inventory SET purchase_price=newcost WHERE id=pid RETURNING purchase_price INTO actual;
  IF actual IS DISTINCT FROM newcost THEN RAISE EXCEPTION 'Veritabanı maliyet hassasiyeti yetersiz'; END IF;
  changes:=changes||jsonb_build_array(jsonb_build_object('product_id',pid,'quantity',qty,'old',oldcost,'new',newcost,'share',(a->>'share')::numeric));
 END LOOP;
 IF (SELECT sum((x->>'share')::numeric) FROM jsonb_array_elements(changes) x) IS DISTINCT FROM doc.shipping+doc.customs THEN RAISE EXCEPTION 'Masraf toplamı uyuşmuyor'; END IF;
 INSERT INTO public.landed_cost_applied_rc12(purchase_id,changes,applied_by) VALUES(p_purchase,changes,auth.uid());
 RETURN changes;
END $$;
REVOKE ALL ON FUNCTION public.apply_landed_cost_rc12(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.apply_landed_cost_rc12(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.guard_landed_purchase_rc12() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.landed_cost_applied_rc12 WHERE purchase_id=OLD.id) THEN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Masraf aktarılmış alış silinemez'; END IF;
  IF NEW.items::jsonb IS DISTINCT FROM OLD.items::jsonb THEN RAISE EXCEPTION 'Masraf aktarılmış alış satırları değiştirilemez'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_landed_purchase_rc12 ON public.purchases;
CREATE TRIGGER guard_landed_purchase_rc12 BEFORE UPDATE OR DELETE ON public.purchases FOR EACH ROW EXECUTE FUNCTION public.guard_landed_purchase_rc12();
COMMIT;
NOTIFY pgrst,'reload schema';
