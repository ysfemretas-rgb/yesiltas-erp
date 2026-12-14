begin;
-- Existing v67 locking, authorization, snapshot and cleanup remain authoritative.
create or replace function public.cleanup_test_v69(p_execute boolean default false,p_snapshot text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare r jsonb; candidates jsonb; mismatch boolean;
begin
 r:=public.cleanup_test_v67(false,null);
 if p_execute is true and p_snapshot is distinct from r->>'snapshot' then raise exception 'Tarama sonrasında kayıtlar değişti. Yeniden tarayın.'; end if;
 with c as (select id from public.customers where (name='TEST' and notes='ERP_TEST_V652') or (customer_code='YTM-0011' and name in ('TEST_V65_1213_MUSTERI Otomatik Test','TEST_V65_1213_MUSTERI'))),
 s as (select id,trade_in from public.sales where customer_id in (select id from c)),
 i as (select id from public.inventory where (name='TEST' and supplier_barcode='ERP_TEST_V652') or (product_code='YTE-0026' and name='TEST_V65_1213_URUN_A') or (product_code='YTE-0027' and name='TEST_V65_1213_URUN_B') or (product_code='YTE-0028' and name='TEST_V65_1213_TAKAS (Takas)') or (name='TEST (Takas)' and quantity=0 and exists(select 1 from s where s.trade_in->>'productId'=inventory.id::text))),
 a as (
 select 'customers' as tbl,id from c union all select 'sales',id from s union all select 'inventory',id from i
 union all select 'debts',id from public.debts where customer_id in(select id from c) or (source_type='sale' and source_id in(select id from s))
 union all select 'transactions',id from public.transactions where related_table='sale' and related_id in(select id from s)
 union all select 'stock_movements',id from public.stock_movements where product_id in(select id from i)
 union all select 'warranties',id from public.warranties where sale_id in(select id from s)
 union all select 'tasks',id from public.tasks where title='TEST' and description='ERP_TEST_V652'
 union all select 'appointments',id from public.appointments where customer_id is null and customer_name='TEST' and notes='ERP_TEST_V652'
 union all select 'suppliers',id from public.suppliers where name='TEST' and notes='ERP_TEST_V652'
 union all select 'fixed_assets',id from public.fixed_assets where name='TEST' and notes='ERP_TEST_V652'
 union all select 'consumables',id from public.consumables where name='TEST' and notes='ERP_TEST_V652'
 ) select coalesce(jsonb_agg(jsonb_build_object('table',tbl,'id',id) order by tbl,id),'[]'::jsonb) into candidates from a;
 select exists(select 1 from unnest(array['customers','sales','inventory','debts','transactions','stock_movements','warranties','tasks','appointments','suppliers','fixed_assets','consumables']) k where (r->>k)::bigint is distinct from (select count(*) from jsonb_array_elements(candidates) x where x->>'table'=k)) into mismatch;
 if mismatch then raise exception 'Aday kimlikleri ve sayaçlar uyuşmuyor; işlem durduruldu'; end if;
 if p_execute is true then return public.cleanup_test_v67(true,p_snapshot); end if;
 return r||jsonb_build_object('candidates',candidates);
end $$;
revoke all on function public.cleanup_test_v69(boolean,text) from public,anon;
grant execute on function public.cleanup_test_v69(boolean,text) to authenticated;
revoke execute on function public.cleanup_test_v67(boolean,text) from public,anon,authenticated;
commit;
