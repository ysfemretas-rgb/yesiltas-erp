-- Salt okunur; gerçek müşteri sorgusu yapmaz, sayaç yazmaz.
SELECT jsonb_build_object(
 'status', CASE WHEN to_regclass('public.rc9_public_lookup_limits') IS NULL THEN 'RC9_NOT_INSTALLED' ELSE 'RC9_PRESENT' END,
 'counter_rls',(SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.rc9_public_lookup_limits')),
 'anon_counter_access',has_table_privilege('anon',to_regclass('public.rc9_public_lookup_limits'),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'),
 'auth_counter_access',has_table_privilege('authenticated',to_regclass('public.rc9_public_lookup_limits'),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'),
 'anon_helper_access',has_function_privilege('anon',to_regprocedure('public.rc9_take_lookup_slot(text,integer,integer)'),'EXECUTE'),
 'auth_helper_access',has_function_privilege('authenticated',to_regprocedure('public.rc9_take_lookup_slot(text,integer,integer)'),'EXECUTE'),
 'anon_qr_exec',has_function_privilege('anon',to_regprocedure('public.get_repair_public(uuid)'),'EXECUTE'),
 'anon_code_exec',has_function_privilege('anon',to_regprocedure('public.get_repair_public_by_code(text,text)'),'EXECUTE'),
 'qr_limit_in_definition',coalesce((SELECT strpos(prosrc,'rc9_take_lookup_slot')>0 FROM pg_proc WHERE oid=to_regprocedure('public.get_repair_public(uuid)')),false),
 'code_limit_in_definition',coalesce((SELECT strpos(prosrc,'rc9_take_lookup_slot')>0 FROM pg_proc WHERE oid=to_regprocedure('public.get_repair_public_by_code(text,text)')),false),
 'customers',(SELECT count(*) FROM public.customers),'inventory',(SELECT count(*) FROM public.inventory),
 'sales',(SELECT count(*) FROM public.sales),'repairs',(SELECT count(*) FROM public.devices),
 'purchases',(SELECT count(*) FROM public.purchases),'cash_count',(SELECT count(*) FROM public.transactions),
 'cash_net',(SELECT coalesce(sum(CASE WHEN type='income' THEN amount ELSE -amount END),0) FROM public.transactions)
) AS rc9_verify;
