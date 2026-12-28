-- RC9: public repair lookup protection. No business-row writes.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $guard$
BEGIN
 IF current_user <> 'postgres'
 OR to_regprocedure('public.get_repair_public(uuid)') IS NULL
 OR to_regprocedure('public.get_repair_public_by_code(text,text)') IS NULL
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.get_repair_public(uuid)')) IS DISTINCT FROM 'c53d3bc77a04228f96388895ea8cbda7'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.get_repair_public_by_code(text,text)')) IS DISTINCT FROM 'de7ba08549c740d2084f6f25536b459f'
 OR to_regclass('public.rc9_public_lookup_limits') IS NOT NULL
 OR to_regprocedure('public.rc9_take_lookup_slot(text,integer,integer)') IS NOT NULL
 THEN RAISE EXCEPTION 'RC9: mevcut SQL tanımı farklı veya RC9 zaten kurulu. Durun ve kontrol edin.'; END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.devices'::regclass)
 THEN RAISE EXCEPTION 'RC9: devices RLS kapalı'; END IF;
END $guard$;

CREATE TEMP TABLE rc9_baseline ON COMMIT DROP AS SELECT
 (SELECT count(*) FROM public.devices) AS repairs,
 (SELECT count(*) FROM public.customers) AS customers,
 (SELECT count(*) FROM public.sales) AS sales,
 (SELECT count(*) FROM public.inventory) AS inventory,
 (SELECT count(*) FROM public.purchases) AS purchases,
 (SELECT count(*) FROM public.transactions) AS cash_count,
 (SELECT coalesce(sum(CASE WHEN type='income' THEN amount ELSE -amount END),0) FROM public.transactions) AS cash_net;

CREATE TABLE public.rc9_public_lookup_limits (
 bucket_key text NOT NULL,
 bucket_start bigint NOT NULL,
 hits integer NOT NULL CHECK(hits>0 AND hits<=120),
 PRIMARY KEY(bucket_key,bucket_start)
);
ALTER TABLE public.rc9_public_lookup_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rc9_public_lookup_limits FROM PUBLIC,anon,authenticated,service_role;
-- No client policy. Only the owner of the security-definer RPC writes counters.
CREATE FUNCTION public.rc9_take_lookup_slot(p_key text,p_seconds integer,p_limit integer)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp
AS $fn$
DECLARE v_now bigint:=floor(extract(epoch FROM clock_timestamp()))::bigint; v_bucket bigint; v_hits integer;
BEGIN
 IF p_seconds NOT IN (60,600) OR p_limit NOT BETWEEN 1 AND 120 OR p_key IS NULL THEN
  RAISE EXCEPTION 'RC9: invalid internal rate limit configuration';
 END IF;
 v_bucket:=(v_now/p_seconds)*p_seconds;
 INSERT INTO public.rc9_public_lookup_limits AS b(bucket_key,bucket_start,hits)
 VALUES(p_key,v_bucket,1)
 ON CONFLICT(bucket_key,bucket_start) DO UPDATE SET hits=b.hits+1 WHERE b.hits<p_limit
 RETURNING hits INTO v_hits;
 -- Bounded retention: remove expired counters on first allowed global request per minute.
 IF p_key IN ('global:code','global:qr') AND v_hits=1 THEN
  DELETE FROM public.rc9_public_lookup_limits WHERE bucket_start < v_now-1200;
 END IF;
 RETURN v_hits IS NOT NULL;
END $fn$;
REVOKE ALL ON FUNCTION public.rc9_take_lookup_slot(text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;

-- Keep the exact old RPC signatures and result shapes. QR URLs remain unchanged.
-- The UUID is still a bearer link; do not publish QR URLs.
CREATE OR REPLACE FUNCTION public.get_repair_public(p_id uuid)
 RETURNS TABLE(id uuid, repair_code text, customer_code text, customer_name text, phone1 text, device_type text, brand text, model text, complaint text, status text, cost numeric, discount numeric, paid_amount numeric, remaining_amount numeric, payment_type text, notes text, imei text, received_date text, completed_date text)
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO 'pg_catalog', 'pg_temp'
AS $fn$
BEGIN
 IF p_id IS NULL OR p_id='00000000-0000-0000-0000-000000000000'::uuid THEN RETURN; END IF;
 IF NOT public.rc9_take_lookup_slot('global:qr',60,120) THEN RETURN; END IF;
 IF NOT public.rc9_take_lookup_slot('qr:'||md5(p_id::text),600,30) THEN RETURN; END IF;
 RETURN QUERY SELECT d.id,d.repair_code::text,''::text,
 CASE WHEN length(btrim(coalesce(d.customer_name,'')))>0 THEN left(btrim(d.customer_name),1)||'***' ELSE '' END,
 ''::text,d.device_type::text,d.brand::text,d.model::text,''::text,d.status::text,d.cost::numeric,0::numeric,d.paid_amount::numeric,d.remaining_amount::numeric,
 ''::text,''::text,''::text,d.received_date::text,d.completed_date::text
 FROM public.devices d WHERE d.id=p_id LIMIT 1;
END $fn$;
CREATE OR REPLACE FUNCTION public.get_repair_public_by_code(p_code text,p_last4 text)
 RETURNS TABLE(id uuid, repair_code text, customer_name text, device_type text, brand text, model text, complaint text, status text, cost numeric, discount numeric, paid_amount numeric, remaining_amount numeric, payment_type text, received_date text, completed_date text)
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO 'pg_catalog', 'pg_temp'
AS $fn$
DECLARE v_code text;
BEGIN
 IF p_code IS NULL OR p_last4 IS NULL OR length(p_code)>80 OR length(p_last4)>8 THEN RETURN; END IF;
 v_code:=upper(btrim(p_code));
 IF length(v_code) NOT BETWEEN 1 AND 40 OR btrim(p_last4) !~ '^[0-9]{4}$' THEN RETURN; END IF;
 IF NOT public.rc9_take_lookup_slot('global:code',60,120) THEN RETURN; END IF;
 IF NOT public.rc9_take_lookup_slot('code:'||md5(v_code),600,8) THEN RETURN; END IF;
 RETURN QUERY SELECT NULL::uuid,d.repair_code::text,
 CASE WHEN length(btrim(coalesce(d.customer_name,'')))>0 THEN left(btrim(d.customer_name),1)||'***' ELSE '' END,
 d.device_type::text,d.brand::text,d.model::text,''::text,d.status::text,d.cost::numeric,d.discount::numeric,d.paid_amount::numeric,d.remaining_amount::numeric,
 ''::text,d.received_date::text,d.completed_date::text
 FROM public.devices d WHERE upper(btrim(d.repair_code))=v_code
 AND right(regexp_replace(coalesce(d.phone1,''),'[^0-9]','','g'),4)=btrim(p_last4)
 LIMIT 1;
END $fn$;
REVOKE ALL ON FUNCTION public.get_repair_public(uuid),public.get_repair_public_by_code(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_repair_public(uuid),public.get_repair_public_by_code(text,text) TO anon,authenticated;

DO $verify$
DECLARE r text;
BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF has_table_privilege(r,'public.rc9_public_lookup_limits','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
   OR has_function_privilege(r,'public.rc9_take_lookup_slot(text,integer,integer)','EXECUTE') THEN
   RAISE EXCEPTION 'RC9: unauthorized counter access: %',r;
  END IF;
 END LOOP;
 IF NOT has_function_privilege('anon','public.get_repair_public(uuid)','EXECUTE')
 OR NOT has_function_privilege('anon','public.get_repair_public_by_code(text,text)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.get_repair_public(uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.get_repair_public_by_code(text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'RC9: public compatibility check failed'; END IF;
END $verify$;

SET LOCAL ROLE anon;
DO $invalid$
BEGIN
 IF EXISTS(SELECT 1 FROM public.get_repair_public(NULL)) OR
 EXISTS(SELECT 1 FROM public.get_repair_public_by_code('','')) THEN
 RAISE EXCEPTION 'RC9 invalid lookup returned data'; END IF;
END $invalid$;
RESET ROLE;
-- Internal synthetic counter only; no existing repair queried. Counter removed within transaction.
DO $counter$
DECLARE i integer;
BEGIN
 FOR i IN 1..8 LOOP
  IF NOT public.rc9_take_lookup_slot('internal-proof',600,8) THEN RAISE EXCEPTION 'RC9 limit prematurely rejected'; END IF;
 END LOOP;
 IF public.rc9_take_lookup_slot('internal-proof',600,8) THEN RAISE EXCEPTION 'RC9 rate limit not enforced'; END IF;
 DELETE FROM public.rc9_public_lookup_limits WHERE bucket_key='internal-proof';
 IF EXISTS(SELECT 1 FROM public.rc9_public_lookup_limits) THEN RAISE EXCEPTION 'RC9 unexpected counter'; END IF;
END $counter$;
DO $baseline$
BEGIN
 IF EXISTS(SELECT 1 FROM rc9_baseline b WHERE b.repairs<>(SELECT count(*) FROM public.devices)
 OR b.customers<>(SELECT count(*) FROM public.customers) OR b.sales<>(SELECT count(*) FROM public.sales)
 OR b.inventory<>(SELECT count(*) FROM public.inventory) OR b.purchases<>(SELECT count(*) FROM public.purchases)
 OR b.cash_count<>(SELECT count(*) FROM public.transactions)
 OR b.cash_net<>(SELECT coalesce(sum(CASE WHEN type='income' THEN amount ELSE -amount END),0) FROM public.transactions))
 THEN RAISE EXCEPTION 'RC9 business totals changed; rollback'; END IF;
END $baseline$;

SELECT 'RC9_PROVA_KONTROLLERI_BASARILI' AS status;
ROLLBACK;
SELECT 'RC9_DRY_RUN_ROLLED_BACK' AS result;
