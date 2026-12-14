begin;
create table if not exists public.phone_showcase_v70 (
 inventory_id uuid primary key references public.inventory(id) on delete cascade,
 public_id uuid not null unique default gen_random_uuid(),
 title text not null check (char_length(title) between 1 and 120),
 description text not null default '' check (char_length(description)<=500),
 photo_url text,
 enabled boolean not null default false
);
alter table public.phone_showcase_v70 enable row level security;
revoke all on public.phone_showcase_v70 from public, anon, authenticated;
create or replace function public.showcase_manage_v70(p_id uuid default null,p_title text default null,p_description text default null,p_enabled boolean default false,p_photo boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and role='Yönetici' and is_active=true) then raise exception 'Yetkisiz işlem'; end if;
 if p_id is not null then
  if not exists(select 1 from public.inventory where id=p_id and category in ('Telefon (Sıfır)','Telefon (İkinci El)')) then raise exception 'Telefon kaydı bulunamadı'; end if;
  if p_title is null or btrim(p_title)='' then raise exception 'Vitrin başlığı zorunlu'; end if;
  insert into public.phone_showcase_v70(inventory_id,title,description,enabled,photo_url) values(p_id,btrim(p_title),coalesce(p_description,''),coalesce(p_enabled,false),case when p_photo then (select image_url from public.inventory where id=p_id and image_url ~ '^https://bfhbajzezrucqsgnhuyq[.]supabase[.]co/storage/v1/object/public/product-images/[0-9]+-[a-z0-9]+[.](jpg|jpeg|png|webp)$') else null end) on conflict(inventory_id) do update set title=excluded.title,description=excluded.description,enabled=excluded.enabled,photo_url=excluded.photo_url;
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('inventory_id',inventory_id,'title',title,'description',description,'enabled',enabled,'photo_url',photo_url)) from public.phone_showcase_v70),'[]'::jsonb);
end $$;
create or replace function public.showcase_public_v70()
returns table(public_id uuid,title text,description text,category text,price numeric,photo_url text)
language sql stable security definer set search_path=pg_catalog,public as $$
 select s.public_id,s.title,s.description,i.category,i.sale_price::numeric,s.photo_url
 from public.phone_showcase_v70 s join public.inventory i on i.id=s.inventory_id
 where s.enabled and i.quantity>0 and i.sale_price>0 and i.category in ('Telefon (Sıfır)','Telefon (İkinci El)')
 and not exists(select 1 from public.app_settings a cross join lateral jsonb_array_elements(case when jsonb_typeof(a.value)='array' then a.value else '[]'::jsonb end) e where a.key='inventory_removed_v1' and e->>'id'=i.id::text)
 and not exists(select 1 from public.app_settings a where a.key='inventory_removed_v1' and jsonb_typeof(a.value) is distinct from 'array')
 and coalesce(i.name,'') !~* '^TEST' and coalesce(i.supplier_barcode,'') !~* '^ERP_TEST'
 order by s.title,s.public_id;
$$;
revoke all on function public.showcase_manage_v70(uuid,text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.showcase_manage_v70(uuid,text,text,boolean,boolean) to authenticated;
revoke all on function public.showcase_public_v70() from public,anon,authenticated;
grant execute on function public.showcase_public_v70() to anon,authenticated;
commit;
