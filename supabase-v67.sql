begin;
-- Existing cleanup chain is retained. Bind approval to a locked database snapshot.
create or replace function public.cleanup_test_v67(p_execute boolean default false, p_snapshot text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare r record; h text; snapshot text := ''; result jsonb;
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and role='Yönetici' and is_active is true) then raise exception 'Yönetici yetkisi gerekli'; end if;
 perform set_config('lock_timeout','3s',true);
 for r in select schemaname,tablename from pg_tables where schemaname='public' order by tablename loop
   execute format('lock table %I.%I in share row exclusive mode',r.schemaname,r.tablename);
 end loop;
 -- Recheck authorization after locks are held.
 if not exists(select 1 from public.profiles where id=auth.uid() and role='Yönetici' and is_active is true) then raise exception 'Yönetici yetkisi gerekli'; end if;
 for r in select schemaname,tablename from pg_tables where schemaname='public' order by tablename loop
   execute format('select md5(coalesce(string_agg(md5(to_jsonb(t)::text), '''' order by md5(to_jsonb(t)::text)), '''')) from %I.%I t',r.schemaname,r.tablename) into h;
   snapshot := snapshot || r.tablename || ':' || h || ';';
 end loop;
 snapshot := md5(auth.uid()::text || ':' || snapshot);
 if p_execute is true and p_snapshot is distinct from snapshot then raise exception 'Tarama sonrasında kayıtlar değişti. Yeniden tarayın.'; end if;
 result := public.cleanup_test_v66(p_execute);
 return result || jsonb_build_object('snapshot',case when p_execute is true then null else snapshot end);
end $$;
revoke all on function public.cleanup_test_v67(boolean,text) from public,anon;
grant execute on function public.cleanup_test_v67(boolean,text) to authenticated;
-- Prevent direct bypass of the new approval check. Owner can still call nested functions.
revoke execute on function public.cleanup_test_v66(boolean),public.cleanup_test_v656(boolean),public.cleanup_test_v654(boolean),public.cleanup_test_v653(boolean),public.cleanup_test_v652(boolean) from public,anon,authenticated;
commit;
