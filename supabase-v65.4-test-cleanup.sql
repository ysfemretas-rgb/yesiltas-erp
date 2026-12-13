begin;
create or replace function public.cleanup_test_v654(p_execute boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare result jsonb; appointment_ids uuid[];
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and role='Yönetici' and is_active is true) then raise exception 'Yönetici yetkisi gerekli'; end if;
 lock table public.tasks in share row exclusive mode;
 lock table public.appointments, public.notifications in share row exclusive mode;
 -- Only standalone, explicitly marked appointments. Linked appointments remain blocked by v652.
 select coalesce(array_agg(id),'{}'::uuid[]) into appointment_ids from public.appointments
 where customer_id is null and customer_name='TEST' and notes='ERP_TEST_V652';
 result:=public.cleanup_test_v653(p_execute);
 if exists(select 1 from public.transactions where related_id=any(appointment_ids)) or exists(select 1 from public.notifications where entity_id::text in (select unnest(appointment_ids)::text)) then
     raise exception 'Randevuya bağlı hareket veya bildirim var; temizlik durduruldu';
 end if;
 if p_execute is true then
   delete from public.appointments where id=any(appointment_ids);
 end if;
 return result || jsonb_build_object('appointments',cardinality(appointment_ids));
end $$;
revoke all on function public.cleanup_test_v654(boolean) from public,anon;
grant execute on function public.cleanup_test_v654(boolean) to authenticated;
commit;
