begin;
create or replace function public.cleanup_test_v652(p_execute boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare c uuid[]; i uuid[]; s uuid[]; d uuid[]; t uuid[]; result jsonb; net numeric;
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and role='Yönetici' and is_active is true) then raise exception 'Yönetici yetkisi gerekli'; end if;
 lock table public.customers,public.inventory,public.sales,public.debts,public.transactions,public.stock_movements,public.customer_payments,public.warranties,public.devices,public.appointments,public.purchases,public.app_settings in share row exclusive mode;
 select coalesce(array_agg(id),'{}') into c from public.customers where (name='TEST' and notes='ERP_TEST_V652') or (customer_code='YTM-0011' and name in ('TEST_V65_1213_MUSTERI Otomatik Test','TEST_V65_1213_MUSTERI'));
 select coalesce(array_agg(id),'{}') into i from public.inventory where (name='TEST' and supplier_barcode='ERP_TEST_V652') or (product_code='YTE-0026' and name='TEST_V65_1213_URUN_A') or (product_code='YTE-0027' and name='TEST_V65_1213_URUN_B') or (product_code='YTE-0028' and name='TEST_V65_1213_TAKAS (Takas)');
 select coalesce(array_agg(id),'{}') into s from public.sales where customer_id=any(c);
 -- Takas kartı yalnızca TEST satışından geliyorsa ve stokta kalmadıysa dahil edilir.
 select i || coalesce(array_agg(v.id),'{}') into i from public.inventory v where v.name='TEST (Takas)' and v.quantity=0 and exists(select 1 from public.sales a where a.id=any(s) and a.trade_in->>'productId'=v.id::text);
 if exists(select 1 from public.sales where id=any(s) and (sale_status is distinct from 'cancelled' or jsonb_typeof(items) is distinct from 'array')) then raise exception 'Önce tüm TEST satışlarını uygulamadan iptal edin'; end if;
 if exists(select 1 from public.sales a cross join lateral jsonb_array_elements(a.items) x where a.id=any(s) and not coalesce((x->>'productId')::uuid=any(i),false)) then raise exception 'TEST satışında gerçek veya bilinmeyen ürün var'; end if;
 if exists(select 1 from public.sales a where a.id=any(s) and jsonb_typeof(a.trade_in)='object' and not coalesce((a.trade_in->>'productId')::uuid=any(i),false)) then raise exception 'Takas bağlantısı doğrulanamadı'; end if;
 if exists(select 1 from public.sales a where not(a.id=any(s)) and (exists(select 1 from unnest(i) z where coalesce(a.items::text,'') like '%'||z::text||'%' or coalesce(a.trade_in::text,'') like '%'||z::text||'%'))) then raise exception 'TEST ürününe bağlı başka satış var'; end if;
 if exists(select 1 from public.devices a where a.customer_id=any(c) or exists(select 1 from unnest(i) z where coalesce(a.parts::text,'') like '%'||z::text||'%')) or exists(select 1 from public.purchases a where exists(select 1 from unnest(i) z where a.items::text like '%'||z::text||'%')) then raise exception 'Servis veya alış bağlantısı var; otomatik temizlik durduruldu'; end if;
 if exists(select 1 from public.appointments where customer_id=any(c)) then raise exception 'TEST randevusu var; bu paket satış temizliği içindir'; end if;
 select coalesce(array_agg(id),'{}') into d from public.debts where customer_id=any(c) or (source_type='sale' and source_id=any(s));
 if exists(select 1 from public.debts where id=any(d) and (coalesce(remaining_amount,0)<>0 or not coalesce(source_type='sale' and source_id=any(s),false))) or exists(select 1 from public.customer_payments where customer_id=any(c) or debt_id=any(d)) then raise exception 'Borç/tahsilat bağlantısı ayrıca incelenmeli'; end if;
 select coalesce(array_agg(id),'{}'),coalesce(sum(case when type='income' then amount when type='expense' then -amount else null end),0) into t,net from public.transactions where related_table='sale' and related_id=any(s);
 if net<>0 or exists(select 1 from public.transactions where id=any(t) and (type is null or type not in ('income','expense') or amount is null)) then raise exception 'TEST kasa etkisi sıfır değil veya hareket türü bilinmiyor'; end if;
 if exists(select 1 from public.transactions where not(id=any(t)) and (customer in (select name from public.customers where id=any(c)) or related_id=any(i) or related_id=any(c) or related_id=any(s))) then raise exception 'Ek kasa bağlantısı var'; end if;
 if exists(select 1 from public.stock_movements m where not(m.product_id=any(i)) and exists(select 1 from unnest(s) z where m.reason like '%'||z::text||'%')) then raise exception 'Gerçek stok hareketi bulundu'; end if;
 result:=jsonb_build_object('customers',cardinality(c),'inventory',(select count(*) from public.inventory where id=any(i)),'sales',cardinality(s),'debts',cardinality(d),'transactions',cardinality(t),'stock_movements',(select count(*) from public.stock_movements where product_id=any(i)),'warranties',(select count(*) from public.warranties where sale_id=any(s)),'net',net,'deleted',p_execute);
 if p_execute is distinct from true then return result; end if;
 delete from public.warranties where sale_id=any(s);
 delete from public.transactions where id=any(t);
 delete from public.stock_movements where product_id=any(i);
 delete from public.debts where id=any(d);
 delete from public.sales where id=any(s);
 update public.app_settings set value=(select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements(value) x where not coalesce((x->>'id')::uuid=any(i),false)),updated_at=now() where key='inventory_removed_v1' and jsonb_typeof(value)='array';
 delete from public.inventory where id=any(i);
 delete from public.customers where id=any(c);
 return result;
end $$;
revoke all on function public.cleanup_test_v652(boolean) from public,anon;
grant execute on function public.cleanup_test_v652(boolean) to authenticated;
commit;
