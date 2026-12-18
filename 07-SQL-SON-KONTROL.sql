-- Son kontrol, sadece okuma. İşletme kayıtları değiştirilmez.
BEGIN READ ONLY;
SELECT jsonb_build_object(
 'rls_total',(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p')),
 'rls_enabled',(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relrowsecurity),
 'truncate_or_trigger_grants',(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN (VALUES ('anon'),('authenticated')) r(role) WHERE n.nspname='public' AND c.relkind IN ('r','p') AND has_table_privilege(r.role,c.oid,'TRUNCATE,TRIGGER')),
 'active_policy_count',(SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname='v101_active_access' AND permissive='RESTRICTIVE'),
 'manager_delete_policy_count',(SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname='v101_manager_delete' AND permissive='RESTRICTIVE'),
 'profile_roles_write_blocked',NOT EXISTS(SELECT 1 FROM (VALUES('anon'),('authenticated')) r(role) WHERE has_table_privilege(r.role,'public.profiles','INSERT,UPDATE,DELETE,TRUNCATE') OR has_any_column_privilege(r.role,'public.profiles','INSERT,UPDATE')),
 'anon_companies_read_blocked',NOT has_any_column_privilege('anon','public.companies','SELECT'),
 'audit_history_write_blocked',NOT (has_table_privilege('authenticated','public.activity_log','UPDATE,DELETE,TRUNCATE') OR has_any_column_privilege('authenticated','public.activity_log','UPDATE')),
 'anon_supplier_payment_blocked',NOT has_function_privilege('anon','public.apply_supplier_payment(text,numeric,jsonb,numeric,text)','EXECUTE'),
 'public_repair_lookup_available',has_function_privilege('anon','public.get_repair_public(uuid)','EXECUTE') AND has_function_privilege('anon','public.get_repair_public_by_code(text,text)','EXECUTE'),
 'baseline',jsonb_build_object('sales',(SELECT count(*) FROM public.sales),'repairs',(SELECT count(*) FROM public.devices),'inventory',(SELECT count(*) FROM public.inventory),'customers',(SELECT count(*) FROM public.customers),'purchases',(SELECT count(*) FROM public.purchases),'cash_count',(SELECT count(*) FROM public.transactions),'cash_net',(SELECT coalesce(sum(CASE WHEN type='income' THEN amount WHEN type='expense' THEN -amount ELSE 0 END),0) FROM public.transactions))
) AS v101_final_review;
ROLLBACK;
