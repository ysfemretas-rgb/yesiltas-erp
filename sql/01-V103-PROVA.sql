BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.v101_active_manager()') IS NULL OR to_regclass('public.qq102_catalog') IS NULL THEN
  RAISE EXCEPTION 'v101 güvenlik ve v102 katalog kurulumu gerekli';
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.qq103_market_prices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id text NOT NULL REFERENCES public.qq102_catalog(id) ON DELETE RESTRICT,
 source_name text NOT NULL CHECK (length(btrim(source_name)) BETWEEN 1 AND 120),
 source_url text NOT NULL DEFAULT '' CHECK (length(source_url)<=500 AND (source_url='' OR (source_url ~ '^https://[^/@[:space:]]+([/][^[:space:]]*)?$' AND position(chr(92) in source_url)=0))),
 observed_on date NOT NULL CHECK (observed_on >= DATE '2000-01-01' AND observed_on <= (now() AT TIME ZONE 'Europe/Istanbul')::date),
 kind text NOT NULL CHECK(kind IN ('repair','authorized','retail')),
 region text NOT NULL CHECK(region IN ('ankara','other','online')),
 price_try numeric NOT NULL CHECK(price_try > 0 AND price_try <= 999999999 AND price_try=round(price_try,2)),
 matched boolean NOT NULL,
 tax_included boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 created_by uuid NOT NULL DEFAULT auth.uid()
);
CREATE UNIQUE INDEX IF NOT EXISTS qq103_market_unique ON public.qq103_market_prices(product_id,lower(regexp_replace(btrim(source_name),'[[:space:]]+',' ','g')),kind,region,observed_on);
CREATE INDEX IF NOT EXISTS qq103_market_product_date ON public.qq103_market_prices(product_id,observed_on DESC,created_at DESC);
ALTER TABLE public.qq103_market_prices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.qq103_market_prices FROM PUBLIC,anon,authenticated;
DROP POLICY IF EXISTS qq103_manager ON public.qq103_market_prices;
CREATE POLICY qq103_manager ON public.qq103_market_prices FOR ALL TO authenticated USING ((SELECT public.v101_active_manager())) WITH CHECK ((SELECT public.v101_active_manager()));
DROP POLICY IF EXISTS qq103_manager_guard ON public.qq103_market_prices;
CREATE POLICY qq103_manager_guard ON public.qq103_market_prices AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.v101_active_manager())) WITH CHECK ((SELECT public.v101_active_manager()));
GRANT SELECT ON public.qq103_market_prices TO authenticated;
GRANT INSERT(product_id,source_name,source_url,observed_on,kind,region,price_try,matched,tax_included) ON public.qq103_market_prices TO authenticated;
-- Silme/güncelleme verilmez: gözlemler tarihsel olarak korunur.
ROLLBACK;
SELECT 'V103_MARKET_DRY_RUN_ROLLED_BACK' AS result;
