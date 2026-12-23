SELECT c.relname AS tablo,c.relrowsecurity AS rls,
 (SELECT count(*) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname IN ('qq102_manager','qq102_manager_guard')) AS ilgili_politika,
 has_table_privilege('anon',c.oid,'SELECT') OR has_any_column_privilege('anon',c.oid,'SELECT') AS anonim_okuma,
 has_table_privilege('anon',c.oid,'INSERT,UPDATE,DELETE') OR has_any_column_privilege('anon',c.oid,'INSERT,UPDATE') AS anonim_yazma
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('qq102_catalog','qq102_rates','qq102_settings','qq102_supplier_quotes','qq102_quotes')
ORDER BY c.relname;
