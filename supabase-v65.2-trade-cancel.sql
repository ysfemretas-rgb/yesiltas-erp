-- Önce test ortamında çalıştırın. Eski kayıtları değiştirmez.
begin;
create or replace function public.cancel_sale_v651(p_id uuid,p_date date)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare s public.sales%rowtype; d record; nm text; net numeric; expected numeric; trade_id uuid;
begin
 if auth.uid() is null then raise exception 'Oturum gerekli'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into s from public.sales where id=p_id for update;
 if not found then raise exception 'Satış bulunamadı'; end if;
 if s.sale_status='cancelled' then raise exception 'Satış zaten iptal edilmiş; hareketleri kontrol edin'; end if;
 if coalesce(jsonb_array_length(s.refunds),0)>0 or coalesce(jsonb_array_length(s.installment_plan),0)>0 then raise exception 'İadeli veya taksitli satış için ayrı mutabakat gerekli'; end if;
 if exists(select 1 from public.debts where source_type='sale' and source_id=p_id and coalesce(paid_amount,0)>0) then raise exception 'Sonradan tahsilat bulunan satış için ayrı mutabakat gerekli'; end if;
 if not exists(select 1 from public.stock_movements where reason='Satış v65 '||p_id) then raise exception 'Eski satış: otomatik iptal öncesi hareket mutabakatı gerekli'; end if;
 if exists(select 1 from public.stock_movements where reason='Satış iptali v65.1 '||p_id) then raise exception 'İptal hareketi zaten var'; end if;
 for d in select (x->>'productId')::uuid id,sum((x->>'quantity')::integer)::integer qty from jsonb_array_elements(s.items) x group by 1 order by 1 loop
   if d.qty<=0 or (select coalesce(sum(delta),0) from public.stock_movements where product_id=d.id and reason='Satış v65 '||p_id)<>-d.qty then raise exception 'Satış stok hareketi uyuşmuyor'; end if;
   update public.inventory set quantity=coalesce(quantity,0)+d.qty where id=d.id returning name into nm;
   if not found then raise exception 'Ürün bulunamadı'; end if;
   insert into public.stock_movements(product_id,product_name,delta,reason,user_name) values(d.id,nm,d.qty,'Satış iptali v65.1 '||p_id,auth.uid()::text);
 end loop;
 if jsonb_typeof(s.trade_in)='object' then
   trade_id:=(s.trade_in->>'productId')::uuid;
   update public.inventory set quantity=quantity-1 where id=trade_id and quantity=1 returning name into nm;
   if not found then raise exception 'Takas cihazı stokta değil veya miktarı değişmiş'; end if;
   insert into public.stock_movements(product_id,product_name,delta,reason,user_name) values(trade_id,nm,-1,'Takas iptali v65.1 '||p_id,auth.uid()::text);
   insert into public.app_settings(key,value,updated_at) values('inventory_removed_v1',jsonb_build_array(jsonb_build_object('id',trade_id,'reason','Takas iptali','date',p_date,'financialRecorded',true)),now()) on conflict(key) do update set value=coalesce(public.app_settings.value,'[]'::jsonb)||excluded.value,updated_at=now();
 end if;
 select coalesce(sum(case when type='income' then amount else -amount end),0) into net from public.transactions where related_table='sale' and related_id=p_id;
 if s.payment_method='gift' then select -round(coalesce(sum(coalesce((x->>'purchasePrice')::numeric,0)*(x->>'quantity')::integer),0),2) into expected from jsonb_array_elements(s.items) x;
 else expected:=s.paid_amount-coalesce((s.trade_in->>'value')::numeric,0); end if;
 if net is distinct from expected then raise exception 'Kasa hareketleri satışla uyuşmuyor'; end if;
 if (select coalesce(sum(remaining_amount),0) from public.debts where source_type='sale' and source_id=p_id) is distinct from coalesce(s.remaining_amount,0) then raise exception 'Borç hareketleri satışla uyuşmuyor'; end if;
 update public.debts set total_amount=0,paid_amount=0,remaining_amount=0,status='Tamamlandı' where source_type='sale' and source_id=p_id;
 if exists(select 1 from public.debts where source_type='sale' and source_id=p_id and remaining_amount<>0) then raise exception 'Borç kapatılamadı'; end if;
 if net<>0 then insert into public.transactions(type,category,amount,description,transaction_date,customer,related_table,related_id) values(case when net>0 then 'expense' else 'income' end,case when net>0 then 'Satış İptali' else 'Eşantiyon İptali' end,abs(net),'Satış iptali v65.1 '||p_id,p_date,s.customer_name,'sale',p_id); end if;
 update public.sales set sale_status='cancelled' where id=p_id returning * into s;
 if not found then raise exception 'Satış durumu güncellenemedi'; end if;
 return to_jsonb(s);
end $$;
revoke all on function public.cancel_sale_v651(uuid,date) from public,anon;
grant execute on function public.cancel_sale_v651(uuid,date) to authenticated;
commit;
