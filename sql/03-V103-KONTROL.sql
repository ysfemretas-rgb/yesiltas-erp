SELECT c.relname AS tablo,c.relrowsecurity AS rls,
 (SELECT count(*) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname IN ('qq103_manager','qq103_manager_guard')) AS politika,
 has_table_privilege('anon',c.oid,'SELECT') OR has_any_column_privilege('anon',c.oid,'SELECT') AS anonim_okuma,
 has_table_privilege('anon',c.oid,'INSERT,UPDATE,DELETE') OR has_any_column_privilege('anon',c.oid,'INSERT,UPDATE') AS anonim_yazma,
 has_table_privilege('authenticated',c.oid,'UPDATE,DELETE,TRUNCATE') OR has_any_column_privilege('authenticated',c.oid,'UPDATE') AS istemci_degistirme_silme
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='qq103_market_prices';
SELECT count(*) AS piyasa_gozlemi FROM public.qq103_market_prices;
