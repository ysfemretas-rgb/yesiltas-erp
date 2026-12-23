SELECT 'V102_READ_ONLY' AS result,
 (SELECT count(*) FROM public.qq102_catalog) AS catalog_count,
 (SELECT count(*) FROM public.qq102_catalog WHERE reference_max_usd IS NULL) AS missing_price,
 (SELECT count(*) FROM public.qq102_rates) AS pricing_rules,
 (SELECT count(*) FROM public.qq102_quotes) AS saved_quotes,
 (SELECT count(*) FROM public.qq102_supplier_quotes) AS supplier_prices,
 (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('qq102_catalog','qq102_rates','qq102_settings','qq102_supplier_quotes','qq102_quotes') AND c.relrowsecurity) AS quote_rls_enabled,
 (SELECT count(*) FROM information_schema.role_table_grants WHERE table_schema='public' AND table_name IN ('qq102_catalog','qq102_rates','qq102_settings','qq102_supplier_quotes','qq102_quotes') AND grantee IN ('anon','PUBLIC')) AS anonymous_grants,
 (SELECT count(*) FROM public.customers) AS customers,
 (SELECT count(*) FROM public.inventory) AS inventory,
 (SELECT count(*) FROM public.sales) AS sales,
 (SELECT count(*) FROM public.devices) AS repairs,
 (SELECT count(*) FROM public.purchases) AS purchases,
 (SELECT count(*) FROM public.transactions) AS cash_count;

-- Kısıt ve politika tanımları (yazma yok).
SELECT tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname='public' AND tablename IN
('qq102_catalog','qq102_rates','qq102_settings','qq102_supplier_quotes','qq102_quotes')
ORDER BY tablename,policyname;
SELECT c.relname AS table_name, k.conname, pg_get_constraintdef(k.oid) AS definition
FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('qq102_rates','qq102_settings','qq102_quotes') AND k.contype='c'
ORDER BY c.relname,k.conname;
