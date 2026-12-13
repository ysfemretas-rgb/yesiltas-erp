begin;
create or replace function public.cleanup_test_v653(p_execute boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare result jsonb; task_ids uuid[];
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and role='Yönetici' and is_active is true) then raise exception 'Yönetici yetkisi gerekli'; end if;
 lock table public.tasks in share row exclusive mode;
 select coalesce(array_agg(id),'{}'::uuid[]) into task_ids from public.tasks where title='TEST' and description='ERP_TEST_V652';
 -- Existing verified sale cleanup remains the authority; errors roll back the entire call.
 result:=public.cleanup_test_v652(p_execute);
 if p_execute is true then
   delete from public.tasks where id=any(task_ids);
 end if;
 return result || jsonb_build_object('tasks',cardinality(task_ids));
end $$;
revoke all on function public.cleanup_test_v653(boolean) from public,anon;
grant execute on function public.cleanup_test_v653(boolean) to authenticated;
commit;
