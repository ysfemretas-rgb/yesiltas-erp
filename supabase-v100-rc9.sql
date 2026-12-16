BEGIN;
ALTER TABLE public.devices ADD COLUMN IF NOT EXISTS cancelled_at_rc9 timestamptz;
CREATE TABLE IF NOT EXISTS public.repair_cancel_journal_rc9 (
 repair_id uuid PRIMARY KEY REFERENCES public.devices(id) ON DELETE RESTRICT,
 before_row jsonb NOT NULL, cancelled_at timestamptz NOT NULL DEFAULT now(), actor uuid NOT NULL
);
ALTER TABLE public.repair_cancel_journal_rc9 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.repair_cancel_journal_rc9 FROM anon, authenticated;
CREATE OR REPLACE FUNCTION public.guard_cancelled_repair_rc9() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF OLD.cancelled_at_rc9 IS NOT NULL THEN RAISE EXCEPTION 'İptal edilmiş servis değiştirilemez'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF NEW.cancelled_at_rc9 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.repair_cancel_journal_rc9 WHERE repair_id=OLD.id) THEN RAISE EXCEPTION 'İptal fonksiyonunu kullanın'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_cancelled_repair_rc9 ON public.devices;
CREATE TRIGGER guard_cancelled_repair_rc9 BEFORE UPDATE OR DELETE ON public.devices FOR EACH ROW EXECUTE FUNCTION public.guard_cancelled_repair_rc9();
CREATE OR REPLACE FUNCTION public.cancel_unpaid_repair_rc9(p_id uuid,p_cost numeric,p_remaining numeric,p_parts jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.devices%ROWTYPE; d record; nm text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Yönetici yetkisi gerekli'; END IF;
 SELECT * INTO STRICT r FROM public.devices WHERE id=p_id FOR UPDATE;
 IF r.cancelled_at_rc9 IS NOT NULL THEN RETURN to_jsonb(r); END IF;
 IF r.status NOT IN ('waiting','in_progress') OR r.status IS NULL OR r.stage IN ('delivered','completed') OR r.delivered_date IS NOT NULL OR r.completed_date IS NOT NULL OR r.paid_amount IS DISTINCT FROM 0::numeric OR r.cost IS NULL OR r.cost<0 OR r.remaining_amount IS DISTINCT FROM r.cost OR r.payment_type IS DISTINCT FROM 'unpaid' OR coalesce(r.labor_cost,0)<>0 THEN RAISE EXCEPTION 'Yalnız ödemesiz, teslim edilmemiş ve işçilik maliyeti olmayan servis desteklenir'; END IF;
 IF r.cost IS DISTINCT FROM p_cost OR r.remaining_amount IS DISTINCT FROM p_remaining OR coalesce(r.parts,'[]'::jsonb) IS DISTINCT FROM p_parts THEN RAISE EXCEPTION 'Servis değişti; yenileyin'; END IF;
 IF EXISTS(SELECT 1 FROM public.debts WHERE source_id=p_id) OR EXISTS(SELECT 1 FROM public.transactions WHERE related_id=p_id) OR EXISTS(SELECT 1 FROM public.collection_journal_rc8 WHERE source_id=p_id) THEN RAISE EXCEPTION 'Bağlı finans kaydı var; bu sürümde iptal desteklenmiyor'; END IF;
 IF jsonb_typeof(p_parts)<>'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_parts) x WHERE x->>'productId' IS NULL OR x->>'quantity' IS NULL OR (x->>'quantity')::numeric<=0 OR (x->>'quantity')::numeric<>trunc((x->>'quantity')::numeric)) THEN RAISE EXCEPTION 'Geçersiz parça listesi'; END IF;
 INSERT INTO public.repair_cancel_journal_rc9(repair_id,before_row,actor) VALUES(p_id,to_jsonb(r),auth.uid());
 FOR d IN SELECT (x->>'productId')::uuid AS pid,sum((x->>'quantity')::integer)::integer AS qty FROM jsonb_array_elements(p_parts) x GROUP BY 1 ORDER BY 1 LOOP
  UPDATE public.inventory SET quantity=quantity+d.qty WHERE id=d.pid AND quantity>=0 RETURNING name INTO STRICT nm;
  INSERT INTO public.stock_movements(product_id,product_name,delta,reason,user_name) VALUES(d.pid,nm,d.qty,'RC9 servis iptali '||p_id,auth.uid()::text);
 END LOOP;
 UPDATE public.devices SET status='cancelled',cancelled_at_rc9=now(),cost=0,discount=0,paid_amount=0,remaining_amount=0,parts='[]'::jsonb,parts_cost=0 WHERE id=p_id RETURNING * INTO STRICT r;
 RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.cancel_unpaid_repair_rc9(uuid,numeric,numeric,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cancel_unpaid_repair_rc9(uuid,numeric,numeric,jsonb) TO authenticated;
COMMIT;
