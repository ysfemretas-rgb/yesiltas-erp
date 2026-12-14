BEGIN;
CREATE TABLE IF NOT EXISTS public.stock_reservations (
 id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES public.inventory(id) ON DELETE RESTRICT,
 quantity integer NOT NULL CHECK(quantity>0), note text NOT NULL CHECK(length(note)<=250),
 created_at timestamptz NOT NULL DEFAULT now(), cancelled_at timestamptz
);
CREATE INDEX IF NOT EXISTS stock_reservations_active_idx ON public.stock_reservations(product_id) WHERE cancelled_at IS NULL;
ALTER TABLE public.stock_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stock_reservations FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.stock_reservations TO authenticated;
DROP POLICY IF EXISTS reservation_read ON public.stock_reservations;
CREATE POLICY reservation_read ON public.stock_reservations FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE OR REPLACE FUNCTION public.v80_reserve(p_id uuid,p_product uuid,p_qty integer,p_note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE q integer; r bigint; old public.stock_reservations%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 IF p_id IS NULL OR p_qty IS NULL OR p_qty<=0 OR length(coalesce(p_note,''))>250 THEN RAISE EXCEPTION 'Geçersiz rezervasyon'; END IF;
 SELECT quantity INTO q FROM public.inventory WHERE id=p_product FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ürün bulunamadı'; END IF;
 SELECT * INTO old FROM public.stock_reservations WHERE id=p_id;
 IF FOUND THEN IF old.product_id=p_product AND old.quantity=p_qty AND old.note=coalesce(p_note,'') AND old.cancelled_at IS NULL THEN RETURN p_id; END IF; RAISE EXCEPTION 'İstek kimliği çakışması'; END IF;
 SELECT coalesce(sum(quantity),0) INTO r FROM public.stock_reservations WHERE product_id=p_product AND cancelled_at IS NULL;
 IF coalesce(q,0)-r<p_qty THEN RAISE EXCEPTION 'Satılabilir stok yetersiz'; END IF;
 INSERT INTO public.stock_reservations(id,product_id,quantity,note) VALUES(p_id,p_product,p_qty,coalesce(p_note,'')); RETURN p_id;
END $$;
CREATE OR REPLACE FUNCTION public.v80_cancel_reservation(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE pid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active) THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
 SELECT product_id INTO pid FROM public.stock_reservations WHERE id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Rezervasyon bulunamadı'; END IF;
 PERFORM 1 FROM public.inventory WHERE id=pid FOR UPDATE;
 UPDATE public.stock_reservations SET cancelled_at=now() WHERE id=p_id AND cancelled_at IS NULL;
END $$;
CREATE OR REPLACE FUNCTION public.v80_guard_reserved_stock() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r bigint;
BEGIN
 SELECT coalesce(sum(quantity),0) INTO r FROM public.stock_reservations WHERE product_id=OLD.id AND cancelled_at IS NULL;
 IF r>0 AND coalesce(NEW.quantity,0)<r THEN RAISE EXCEPTION 'Rezerve stok kullanılamaz (% adet ayrılmış)',r; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS v80_guard_reserved_stock ON public.inventory;
CREATE TRIGGER v80_guard_reserved_stock BEFORE UPDATE OF quantity ON public.inventory FOR EACH ROW EXECUTE FUNCTION public.v80_guard_reserved_stock();
REVOKE ALL ON FUNCTION public.v80_reserve(uuid,uuid,integer,text),public.v80_cancel_reservation(uuid),public.v80_guard_reserved_stock() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v80_reserve(uuid,uuid,integer,text),public.v80_cancel_reservation(uuid) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
