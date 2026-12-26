SELECT c.relname,c.relrowsecurity,(SELECT count(*) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname IN ('qq103_auto_manager','qq103_auto_guard')) AS policy_count,
 has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') OR has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE') AS anon_access,
 has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE') OR has_any_column_privilege('authenticated',c.oid,'INSERT,UPDATE') AS client_write
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('qq103_source_runs','qq103_source_candidates');
SELECT source_id,observed_on,status,count FROM public.qq103_source_runs ORDER BY observed_on DESC,source_id LIMIT 20;
SELECT count(*) AS candidates FROM public.qq103_source_candidates;
