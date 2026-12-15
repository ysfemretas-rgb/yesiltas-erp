-- v64: SQL Editor'de bir kez çalıştırın. Mevcut kayıtları değiştirmez.
begin;
alter table public.devices add column if not exists labor_cost numeric;
alter table public.devices drop constraint if exists devices_labor_cost_v87_check;
alter table public.devices add constraint devices_labor_cost_v87_check check (labor_cost is null or (labor_cost >= 0 and labor_cost <= 9999999999 and labor_cost = round(labor_cost,2)));
create or replace function public.repair_parts_v64(p_action text, p_id uuid, p_row jsonb, p_expected jsonb)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  old_r public.devices%rowtype;
  new_r public.devices%rowtype;
  old_parts jsonb := '[]';
  new_parts jsonb := '[]';
  cols text; vals text; d record; part jsonb; stock_name text;
begin
  if auth.uid() is null then raise exception 'Oturum gerekli'; end if;
  if p_action not in ('create','update','delete') then raise exception 'Geçersiz işlem'; end if;
  if p_action <> 'create' then
    select * into strict old_r from public.devices where id=p_id for update;
    old_parts := coalesce(old_r.parts,'[]'::jsonb);
    if p_action='update' and (p_expected is null or old_parts is distinct from p_expected->'parts'
      or old_r.cost is distinct from (p_expected->>'cost')::numeric
      or coalesce(old_r.discount,0) is distinct from (p_expected->>'discount')::numeric
      or coalesce(old_r.paid_amount,0) is distinct from (p_expected->>'paid_amount')::numeric
      or old_r.payment_type is distinct from p_expected->>'payment_type') then
      raise exception 'Servis başka bir işlemde değişti. Sayfayı yenileyin.';
    end if;
  end if;
  if p_action <> 'delete' then
    new_parts := coalesce(p_row->'parts','[]'::jsonb);
    if jsonb_typeof(new_parts) <> 'array' then raise exception 'Geçersiz parça listesi'; end if;
    for part in select value from jsonb_array_elements(new_parts) loop
      if part->>'productId' is null or part->>'quantity' is null or (part->>'quantity')::numeric <= 0
        or (part->>'quantity')::numeric <> trunc((part->>'quantity')::numeric)
        or coalesce((part->>'unitCost')::numeric,-1) < 0
        or (part ? 'salePrice' and coalesce((part->>'salePrice')::numeric,-1) < 0) then
        raise exception 'Geçersiz parça adedi veya fiyatı';
      end if;
    end loop;
  end if;
  if p_action='create' then
    -- Sadece uygulamanın izinli alanları; diğer sütunların varsayılanları ve kod tetikleyicileri korunur.
    select string_agg(format('%I',k),',' order by k), string_agg(format('r.%I',k),',' order by k)
      into cols,vals from jsonb_object_keys(p_row) as keys(k)
      where k in ('customer_code','customer_name','phone1','phone2','device_type','brand','model','complaint','imei','status','cost','discount','paid_amount','remaining_amount','payment_type','notes','stage','estimated_delivery','parts','parts_cost','labor_cost');
    execute format('insert into public.devices (%s) select %s from jsonb_populate_record(null::public.devices,$1) r returning *',cols,vals) into strict new_r using p_row;
  elsif p_action='update' then
    update public.devices set parts=new_parts, parts_cost=(p_row->>'parts_cost')::numeric,
      cost=(p_row->>'cost')::numeric, discount=(p_row->>'discount')::numeric,
      remaining_amount=(p_row->>'remaining_amount')::numeric, payment_type=p_row->>'payment_type'
      where id=p_id returning * into strict new_r;
  else
    delete from public.devices where id=p_id returning * into strict new_r;
  end if;
  -- Ürün başına net fark; sabit kilit sırası, eşzamanlı stok işlemlerinde negatif stok yok.
  for d in
    select product_id, sum(delta)::integer as delta from (
      select (x->>'productId')::uuid product_id,(x->>'quantity')::integer delta from jsonb_array_elements(old_parts) x
      union all
      select (x->>'productId')::uuid,-(x->>'quantity')::integer from jsonb_array_elements(new_parts) x
    ) q group by product_id having sum(delta)<>0 order by product_id
  loop
    update public.inventory set quantity=coalesce(quantity,0)+d.delta
      where id=d.product_id and coalesce(quantity,0)+d.delta>=0 returning name into stock_name;
    if not found then raise exception 'Stok yetersiz veya ürün erişilemiyor: %',d.product_id; end if;
    insert into public.stock_movements(product_id,product_name,delta,reason,user_name)
      values(d.product_id,stock_name,d.delta,'Tamir v64 '||coalesce(new_r.repair_code,''),auth.uid()::text);
  end loop;
  return to_jsonb(new_r);
end $$;
revoke all on function public.repair_parts_v64(text,uuid,jsonb,jsonb) from public, anon;
grant execute on function public.repair_parts_v64(text,uuid,jsonb,jsonb) to authenticated;
commit;
