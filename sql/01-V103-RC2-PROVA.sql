BEGIN;
DO $$ BEGIN
 IF to_regclass('public.qq103_market_prices') IS NULL OR to_regprocedure('public.v101_active_manager()') IS NULL THEN RAISE EXCEPTION 'Önce v103-rc1 kurulmalıdır'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.qq103_source_runs (
 source_id text NOT NULL CHECK(source_id IN ('alpatel-screen','alpatel-battery','egemek-iphone')),
 observed_on date NOT NULL CHECK(observed_on <= (now() AT TIME ZONE 'Europe/Istanbul')::date),
 status text NOT NULL CHECK(status IN ('running','ok','failed')),
 count integer NOT NULL CHECK(count BETWEEN 0 AND 250),
 started_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz,
 PRIMARY KEY(source_id,observed_on)
);
CREATE TABLE IF NOT EXISTS public.qq103_source_candidates (
 source_id text NOT NULL,
 source_name text NOT NULL CHECK(length(source_name) BETWEEN 1 AND 120),
 source_url text NOT NULL CHECK(source_url IN ('https://www.alpatel.com.tr/iphone-ekran-ve-on-cam-degisimi-fiyat-listesi/','https://www.alpatel.com.tr/iphone-batarya-pil-degisimi-fiyat-listesi/','https://egemek.com.tr/iphone-servis-ucretleri/')),
 kind text NOT NULL CHECK(kind IN ('repair','authorized')),
 region text NOT NULL CHECK(region IN ('ankara','other','online')),
 model text NOT NULL CHECK(length(model) BETWEEN 1 AND 160),
 model_key text NOT NULL CHECK(length(model_key) BETWEEN 1 AND 160),
 service text NOT NULL CHECK(service IN ('screen','battery')),
 quality_label text NOT NULL CHECK(length(quality_label) BETWEEN 1 AND 160),
 price_try numeric NOT NULL CHECK(price_try>0 AND price_try<=999999999 AND price_try=round(price_try,2)),
 observed_on date NOT NULL,
 PRIMARY KEY(source_id,model_key,service,quality_label,observed_on),
 FOREIGN KEY(source_id,observed_on) REFERENCES public.qq103_source_runs(source_id,observed_on) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS qq103_candidate_model ON public.qq103_source_candidates(model_key,service,observed_on DESC);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['qq103_source_runs','qq103_source_candidates'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('DROP POLICY IF EXISTS qq103_auto_manager ON public.%I',t);
  EXECUTE format('CREATE POLICY qq103_auto_manager ON public.%I FOR SELECT TO authenticated USING ((SELECT public.v101_active_manager()))',t);
  EXECUTE format('DROP POLICY IF EXISTS qq103_auto_guard ON public.%I',t);
  EXECUTE format('CREATE POLICY qq103_auto_guard ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING ((SELECT public.v101_active_manager()))',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT ON public.%I TO service_role',t);
 END LOOP;
END $$;
GRANT UPDATE(status,count,finished_at) ON public.qq103_source_runs TO service_role;
ROLLBACK;
SELECT 'V103_RC2_DRY_RUN_ROLLED_BACK' AS result;
