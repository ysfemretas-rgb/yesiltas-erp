begin;
create or replace function public.cleanup_test_v656(p_execute boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare result jsonb; ids uuid[]; r record; linked boolean;
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and role='Yönetici' and is_active is true) then raise exception 'Yönetici yetkisi gerekli'; end if;
 -- Preserve the existing cleanup chain. Lock known supplier relationship tables before checking.
 lock table public.suppliers,public.inventory,public.assets,public.fixed_assets,public.consumables,public.stock_serials,public.purchase_orders,public.purchases,public.supplier_payments,public.settlement_discounts,public.scheduled_payments,public.transactions,public.notifications,public.app_settings in share row exclusive mode;
 select coalesce(array_agg(id),'{}'::uuid[]) into ids from public.suppliers where name='TEST' and notes='ERP_TEST_V652';
 if cardinality(ids)>0 then
  if exists(select 1 from public.suppliers where id=any(ids) and (coalesce(balance,0)<>0 or coalesce(total_orders,0)<>0 or last_order_date is not null)) then raise exception 'TEST tedarikçisinde borç veya alış geçmişi var'; end if;
  if exists(select 1 from public.inventory where supplier_id=any(ids) or supplier='TEST')
   or exists(select 1 from public.assets where supplier_id=any(ids))
   or exists(select 1 from public.fixed_assets where supplier='TEST')
   or exists(select 1 from public.consumables where supplier='TEST')
   or exists(select 1 from public.stock_serials where supplier_id=any(ids))
   or exists(select 1 from public.purchase_orders where supplier_id=any(ids))
   or exists(select 1 from public.purchases where party_name='TEST')
   or exists(select 1 from public.supplier_payments where supplier_name='TEST')
   or exists(select 1 from public.settlement_discounts where party_name='TEST')
   or exists(select 1 from public.scheduled_payments where title='TEST')
   or exists(select 1 from public.transactions where related_id=any(ids) or customer='TEST')
   or exists(select 1 from public.notifications where entity_id=any(ids))
   or exists(select 1 from public.app_settings a where exists(select 1 from unnest(ids) x where a.value::text like '%'||x::text||'%') or a.value::text like '%"TEST"%') then raise exception 'TEST tedarikçisine olası bağlantı var; temizlik durduruldu'; end if;
  -- Unknown declared foreign keys: fail closed, rather than cascade into unrelated records.
  for r in select conname from pg_constraint where contype='f' and confrelid='public.suppliers'::regclass and not (conrelid='public.inventory'::regclass and pg_get_constraintdef(oid) like 'FOREIGN KEY (supplier_id)%') loop
   raise exception 'Yeni tedarikçi bağlantı kısıtı bulundu: %',r.conname;
  end loop;
 end if;
 result:=public.cleanup_test_v654(p_execute);
 if p_execute is true then delete from public.suppliers where id=any(ids); end if;
 return result || jsonb_build_object('suppliers',cardinality(ids));
end $$;
revoke all on function public.cleanup_test_v656(boolean) from public,anon;
grant execute on function public.cleanup_test_v656(boolean) to authenticated;
commit;
