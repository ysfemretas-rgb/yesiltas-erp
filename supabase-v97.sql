-- v97: sınırlı sunucu ön sürümü; önce geri alınabilir test.
BEGIN;
CREATE TABLE IF NOT EXISTS public.reservation_sale_links_v97 (
 reservation_id uuid PRIMARY KEY REFERENCES public.stock_reservations(id) ON DELETE RESTRICT,
 sale_id uuid NOT NULL UNIQUE REFERENCES public.sales(id) ON DELETE RESTRICT,
 request_row jsonb NOT NULL, finance_note text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.reservation_sale_links_v97 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reservation_sale_links_v97 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.v97_convert_reservation(p_reservation uuid,p_sale uuid,p_row jsonb,p_finance_note text DEFAULT '') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.stock_reservations%ROWTYPE; l public.reservation_sale_links_v97%ROWTYPE; pid uuid; item jsonb; result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 IF p_reservation IS NULL OR p_sale IS NULL OR jsonb_typeof(p_row) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Geçersiz istek'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_sale::text,0));
 SELECT product_id INTO STRICT pid FROM public.stock_reservations WHERE id=p_reservation;
 PERFORM 1 FROM public.inventory WHERE id=pid FOR UPDATE;
 SELECT * INTO STRICT r FROM public.stock_reservations WHERE id=p_reservation FOR UPDATE;
 SELECT * INTO l FROM public.reservation_sale_links_v97 WHERE reservation_id=p_reservation;
 IF FOUND THEN
  IF l.sale_id IS DISTINCT FROM p_sale OR l.request_row IS DISTINCT FROM p_row OR l.finance_note IS DISTINCT FROM coalesce(p_finance_note,'') THEN RAISE EXCEPTION 'Rezervasyon zaten satışa dönüştürüldü'; END IF;
  SELECT to_jsonb(s) INTO STRICT result FROM public.sales s WHERE s.id=l.sale_id;
  RETURN result;
 END IF;
 IF r.cancelled_at IS NOT NULL OR EXISTS(SELECT 1 FROM public.sales WHERE id=p_sale) THEN RAISE EXCEPTION 'Rezervasyon kapalı veya satış kimliği kullanılmış'; END IF;
 IF jsonb_typeof(p_row->'items') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Geçersiz sepet'; END IF;
 IF jsonb_array_length(p_row->'items')<>1 THEN RAISE EXCEPTION 'Yalnızca tek rezervasyon satırı desteklenir'; END IF;
 item:=p_row->'items'->0;
 IF (item->>'productId')::uuid IS DISTINCT FROM r.product_id OR (item->>'quantity')::numeric IS DISTINCT FROM r.quantity::numeric THEN RAISE EXCEPTION 'Sepet rezervasyonla eşleşmiyor'; END IF;
 IF p_row->>'sale_status' IS DISTINCT FROM 'completed' OR p_row->>'payment_method' IS DISTINCT FROM 'cash' OR jsonb_typeof(p_row->'trade_in')='object' OR coalesce((p_row->>'extra_cost')::numeric,0)<>0 OR (p_row->>'remaining_amount')::numeric IS DISTINCT FROM 0::numeric OR (p_row->>'paid_amount')::numeric IS DISTINCT FROM (p_row->>'total_price')::numeric THEN RAISE EXCEPTION 'Ön sürüm yalnızca tam ödenmiş nakit satış destekler'; END IF;
 -- Mevcut satış fonksiyonu tek stok düşümü yapar. Hata olursa rezervasyon kapanışı da geri alınır.
 UPDATE public.stock_reservations SET cancelled_at=now() WHERE id=r.id;
 result:=public.create_sale_v65(p_sale,p_row,coalesce(p_finance_note,''));
 INSERT INTO public.reservation_sale_links_v97(reservation_id,sale_id,request_row,finance_note) VALUES(r.id,p_sale,p_row,coalesce(p_finance_note,''));
 RETURN result;
END $$;
-- Ön sürüm: tarayıcıya açılmıyor. Yönetici RPC erişimi ancak ayrı testten sonra verilmelidir.
REVOKE ALL ON FUNCTION public.v97_convert_reservation(uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
