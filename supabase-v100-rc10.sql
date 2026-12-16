BEGIN;
ALTER TABLE public.devices DROP CONSTRAINT devices_status_check;
ALTER TABLE public.devices ADD CONSTRAINT devices_status_check CHECK(status IN ('waiting','in_progress','completed','cancelled'));
CREATE OR REPLACE FUNCTION public.convert_reservation_rc10(p_reservation uuid,p_sale uuid,p_customer uuid,p_price numeric,p_cost numeric,p_date date) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.stock_reservations%ROWTYPE; i public.inventory%ROWTYPE; c public.customers%ROWTYPE; l public.reservation_sale_links_v97%ROWTYPE; row_data jsonb; total numeric; result jsonb; pid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 IF p_reservation IS NULL OR p_sale IS NULL OR p_customer IS NULL OR p_date IS NULL OR p_price IS NULL OR p_cost IS NULL OR NOT(p_price>0 AND p_price<=999999999 AND p_cost>=0 AND p_cost<=999999999 AND p_price=round(p_price,2) AND p_cost=round(p_cost,2)) THEN RAISE EXCEPTION 'Geçersiz satış'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_sale::text,0));
 SELECT product_id INTO STRICT pid FROM public.stock_reservations WHERE id=p_reservation;
 SELECT * INTO STRICT i FROM public.inventory WHERE id=pid FOR UPDATE;
 SELECT * INTO STRICT r FROM public.stock_reservations WHERE id=p_reservation FOR UPDATE;
 SELECT * INTO l FROM public.reservation_sale_links_v97 WHERE reservation_id=p_reservation;
 IF FOUND THEN
  IF l.sale_id IS DISTINCT FROM p_sale OR (l.request_row->>'customer_id')::uuid IS DISTINCT FROM p_customer OR (l.request_row->'items'->0->>'price')::numeric IS DISTINCT FROM p_price OR (l.request_row->'items'->0->>'purchasePrice')::numeric IS DISTINCT FROM p_cost OR (l.request_row->>'sale_date')::date IS DISTINCT FROM p_date THEN RAISE EXCEPTION 'Rezervasyon zaten satışa dönüştürüldü'; END IF;
  SELECT to_jsonb(s) INTO STRICT result FROM public.sales s WHERE id=l.sale_id; RETURN result;
 END IF;
 IF r.cancelled_at IS NOT NULL OR i.quantity<r.quantity OR i.purchase_currency IS DISTINCT FROM 'TRY' OR coalesce(trim(i.imei),'')<>'' OR btrim(i.category) IN ('İkinci El','Telefon (İkinci El)') OR EXISTS(SELECT 1 FROM public.device_cost_entries WHERE product_id=i.id) THEN RAISE EXCEPTION 'Yalnız aktif normal TL ürün rezervasyonu desteklenir'; END IF;
 IF i.sale_price IS DISTINCT FROM p_price OR i.purchase_price IS DISTINCT FROM p_cost THEN RAISE EXCEPTION 'Fiyat veya maliyet değişti; yenileyin'; END IF;
 SELECT * INTO STRICT c FROM public.customers WHERE id=p_customer FOR SHARE;
 IF c.status IS DISTINCT FROM 'active' OR coalesce(trim(c.phone),'')='' THEN RAISE EXCEPTION 'Aktif telefonlu müşteri gerekli'; END IF;
 total:=p_price*r.quantity;
 IF total>999999999 THEN RAISE EXCEPTION 'Tutar sınırı aşıldı'; END IF;
 row_data:=jsonb_build_object('customer_id',c.id,'customer_name',c.name,'customer_code',c.customer_code,'customer_phone',c.phone,'items',jsonb_build_array(jsonb_build_object('productId',i.id,'name',i.name,'quantity',r.quantity,'price',p_price,'listPrice',p_price,'purchasePrice',p_cost)),'item_name',left(i.name||' x'||r.quantity,250),'quantity',r.quantity,'total_price',total,'unit_price',total,'discount',0,'paid_amount',total,'remaining_amount',0,'payment_method','cash','sale_date',p_date,'sale_status','completed','payments','[]'::jsonb,'installment_plan','[]'::jsonb,'extra_cost',0);
 RETURN public.v97_convert_reservation(p_reservation,p_sale,row_data,'RC10 rezervasyon '||p_reservation::text);
END $$;
REVOKE ALL ON FUNCTION public.convert_reservation_rc10(uuid,uuid,uuid,numeric,numeric,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.convert_reservation_rc10(uuid,uuid,uuid,numeric,numeric,date) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
