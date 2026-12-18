-- Sadece okuma. Çıktıda müşteri, personel adı veya kayıt içeriği yok.
BEGIN READ ONLY;
SET LOCAL statement_timeout='45s';
SELECT jsonb_build_object(
 'rls', (SELECT jsonb_agg(jsonb_build_object('table',c.relname,'rls',c.relrowsecurity,'force_rls',c.relforcerowsecurity) ORDER BY c.relname)
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p')),
 'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY p.tablename,p.policyname) FROM pg_policies p WHERE schemaname='public'),
 'table_grants',(SELECT jsonb_agg(to_jsonb(g) ORDER BY g.table_name,g.grantee,g.privilege_type)
 FROM information_schema.table_privileges g WHERE table_schema='public' AND grantee IN ('PUBLIC','anon','authenticated')),
 'column_grants',(SELECT jsonb_agg(to_jsonb(g) ORDER BY g.table_name,g.column_name,g.grantee,g.privilege_type)
 FROM information_schema.column_privileges g WHERE table_schema='public' AND grantee IN ('PUBLIC','anon','authenticated')
 AND privilege_type IN ('INSERT','UPDATE')),
 'functions',(SELECT jsonb_agg(jsonb_build_object('name',p.proname,'args',pg_get_function_identity_arguments(p.oid),
 'security_definer',p.prosecdef,'settings',p.proconfig,
 'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),
 'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE')) ORDER BY p.proname)
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f'),
 'profiles_role_counts',(SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT role,is_active,count(*) FROM public.profiles GROUP BY role,is_active) x),
 'views',(SELECT jsonb_agg(jsonb_build_object('name',c.relname,'options',c.reloptions,'anon_select',has_table_privilege('anon',c.oid,'SELECT'),'auth_select',has_table_privilege('authenticated',c.oid,'SELECT')))
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('v','m')),
 'unique_indexes',(SELECT jsonb_agg(to_jsonb(i)) FROM pg_indexes i WHERE schemaname='public' AND indexdef LIKE 'CREATE UNIQUE INDEX%'),
 'baseline',jsonb_build_object('customers',(SELECT count(*) FROM public.customers),'inventory',(SELECT count(*) FROM public.inventory),
 'sales',(SELECT count(*) FROM public.sales),'repairs',(SELECT count(*) FROM public.devices),'purchases',(SELECT count(*) FROM public.purchases),
 'cash_count',(SELECT count(*) FROM public.transactions),'cash_net',(SELECT coalesce(sum(CASE WHEN type='income' THEN amount WHEN type='expense' THEN -amount ELSE 0 END),0) FROM public.transactions))
) AS v101_security_audit;
ROLLBACK;
