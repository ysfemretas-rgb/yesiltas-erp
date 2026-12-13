begin;
alter table public.consumables add column if not exists notes text default '';
create or replace function public.cleanup_test_v66(p_execute boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare a uuid[]; c uuid[]; ids uuid[]; r record; linked boolean; result jsonb;
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and role='Yönetici' and is_active is true) then raise exception 'Yönetici yetkisi gerekli'; end if;
 perform set_config('lock_timeout','3s',true);
 lock table public.fixed_assets,public.consumables in share row exclusive mode;
 select coalesce(array_agg(id),'{}'::uuid[]) into a from public.fixed_assets where name='TEST' and notes='ERP_TEST_V652';
 select coalesce(array_agg(id),'{}'::uuid[]) into c from public.consumables where name='TEST' and notes='ERP_TEST_V652';
 ids:=a||c;
 if cardinality(ids)>0 then
  -- Conservative: block any UUID reference in another public base table, including JSON.
  -- Lock tables in stable order; contention aborts rather than allowing partial cleanup.
  for r in select schemaname,tablename from pg_tables where schemaname='public' order by tablename loop
   execute format('lock table %I.%I in share row exclusive mode',r.schemaname,r.tablename);
  end loop;
  if exists(select 1 from public.fixed_assets where id=any(a) and (purchase_price is distinct from 0 or coalesce(supplier,'')<>'')) or exists(select 1 from public.consumables where id=any(c) and (unit_price is distinct from 0 or quantity is distinct from 0 or coalesce(supplier,'')<>'')) then raise exception 'Maliyet, stok veya tedarikçi bağlantısı var'; end if;
  -- Do not allow unknown FK cascades, even if no matching row is visible.
  if exists(select 1 from pg_constraint where contype='f' and confrelid in ('public.fixed_assets'::regclass,'public.consumables'::regclass) and not (conrelid='public.consumable_usage'::regclass and confrelid='public.consumables'::regclass and pg_get_constraintdef(oid) like 'FOREIGN KEY (consumable_id)%')) then raise exception 'Desteklenmeyen yabancı anahtar bağlantısı'; end if;
  for r in select schemaname,tablename from pg_tables where schemaname='public' and tablename not in ('fixed_assets','consumables') order by tablename loop
   execute format('select exists(select 1 from %I.%I t where exists(select 1 from unnest($1::uuid[]) x where strpos(to_jsonb(t)::text,x::text)>0))',r.schemaname,r.tablename) into linked using ids;
   if linked then raise exception 'TEST kaydına bağlantı var: %',r.tablename; end if;
  end loop;
  if exists(select 1 from public.purchases where party_name='TEST' or items::text like '%"TEST"%') or exists(select 1 from public.transactions where customer='TEST') then raise exception 'İsimle bağlı olabilecek alış veya kasa hareketi var'; end if;
 end if;
 result:=public.cleanup_test_v656(p_execute);
 if p_execute is true then
  delete from public.fixed_assets where id=any(a);
  delete from public.consumables where id=any(c);
 end if;
 return result||jsonb_build_object('fixed_assets',cardinality(a),'consumables',cardinality(c));
end $$;
revoke all on function public.cleanup_test_v66(boolean) from public,anon;
grant execute on function public.cleanup_test_v66(boolean) to authenticated;
commit;
