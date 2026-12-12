-- v65: yeni satış, stok, borç ve kasa tek transaction. Mevcut kayıtları değiştirmez.
begin;
create or replace function public.create_sale_v65(p_id uuid,p_row jsonb,p_finance_note text)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare s public.sales%rowtype; d record; item jsonb; nm text; cols text; vals text; cash numeric; gift_cost numeric; trade jsonb; trade_id uuid; names text;
begin
 if auth.uid() is null or p_id is null then raise exception 'Oturum gerekli'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into s from public.sales where id=p_id;
 if found then
   if s.customer_id is distinct from (p_row->>'customer_id')::uuid or s.items is distinct from p_row->'items' or s.total_price is distinct from (p_row->>'total_price')::numeric or s.paid_amount is distinct from (p_row->>'paid_amount')::numeric then raise exception 'Satış işlem kimliği zaten kullanılmış'; end if;
   return to_jsonb(s);
 end if;
 if jsonb_typeof(p_row->'items') is distinct from 'array' or jsonb_array_length(p_row->'items')=0 then raise exception 'Sepet boş'; end if;
 for item in select value from jsonb_array_elements(p_row->'items') loop
   if item->>'productId' is null or coalesce((item->>'quantity')::numeric,0)<=0 or (item->>'quantity')::numeric<>trunc((item->>'quantity')::numeric) or coalesce((item->>'price')::numeric,-1)<0 then raise exception 'Geçersiz ürün adedi veya fiyatı'; end if;
 end loop;
 trade := p_row->'trade_in';
 cash := (p_row->>'paid_amount')::numeric-coalesce((trade->>'value')::numeric,0);
 if cash is null or cash<0 or coalesce((p_row->>'total_price')::numeric,-1)<0 or coalesce((p_row->>'discount')::numeric,-1)<0 then raise exception 'Geçersiz ödeme'; end if;
 if p_row->>'payment_method'<>'gift' and (p_row->>'remaining_amount')::numeric is distinct from round((p_row->>'total_price')::numeric-(p_row->>'paid_amount')::numeric,2) then raise exception 'Kalan borç tutarsız'; end if;
 for d in select (x->>'productId')::uuid id,sum((x->>'quantity')::integer)::integer qty from jsonb_array_elements(p_row->'items') x group by 1 order by 1 loop
   update public.inventory set quantity=coalesce(quantity,0)-d.qty where id=d.id and coalesce(quantity,0)>=d.qty returning name into nm;
   if not found then raise exception 'Stok yetersiz veya ürün erişilemiyor: %',d.id; end if;
   insert into public.stock_movements(product_id,product_name,delta,reason,user_name) values(d.id,nm,-d.qty,'Satış v65 '||p_id,auth.uid()::text);
 end loop;
 if jsonb_typeof(trade)='object' then
   if coalesce((trade->>'value')::numeric,0)<=0 or nullif(trim(trade->>'name'),'') is null then raise exception 'Geçersiz takas'; end if;
   if nullif(trade->>'imei','') is not null then
     perform pg_advisory_xact_lock(hashtextextended('imei:'||(trade->>'imei'),0));
     if exists(select 1 from public.inventory where imei=trade->>'imei' and quantity>0) then raise exception 'Takas IMEI zaten stokta'; end if;
   end if;
   insert into public.inventory(name,sku,category,quantity,min_stock,purchase_price,purchase_currency,profit_margin,sale_price,supplier,location,payment_status,paid_amount,imei,total_purchased_qty)
   values(trim(trade->>'name')||' (Takas)','','İkinci El',1,0,(trade->>'value')::numeric,'TRY',20,round((trade->>'value')::numeric*1.2),'','','paid',0,nullif(trade->>'imei',''),1) returning id,name into trade_id,nm;
   insert into public.stock_movements(product_id,product_name,delta,reason,user_name) values(trade_id,nm,1,'Takas v65 '||p_id,auth.uid()::text);
   p_row:=jsonb_set(p_row,'{trade_in}',trade||jsonb_build_object('productId',trade_id));
 end if;
 p_row:=p_row||jsonb_build_object('id',p_id);
 select string_agg(format('%I',k),',' order by k),string_agg(format('r.%I',k),',' order by k) into cols,vals from jsonb_object_keys(p_row) keys(k)
 where k in ('id','items','item_name','quantity','customer_id','customer_name','customer_code','customer_phone','total_price','unit_price','discount','paid_amount','remaining_amount','payment_method','sale_date','sale_status','payments','installment_plan','refunds','trade_in','extra_cost','extra_cost_note');
 execute format('insert into public.sales (%s) select %s from jsonb_populate_record(null::public.sales,$1) r returning *',cols,vals) into strict s using p_row;
 select string_agg(x->>'name',', '),round(sum(coalesce((x->>'purchasePrice')::numeric,0)*(x->>'quantity')::integer),2) into names,gift_cost from jsonb_array_elements(s.items) x;
 if s.payment_method<>'gift' and s.remaining_amount>0 then
 insert into public.debts(customer_id,description,total_amount,paid_amount,remaining_amount,status,source_type,source_id) values(s.customer_id,'Satış bakiyesi: '||names,s.remaining_amount,0,s.remaining_amount,'Beklemede','sale',s.id);
 end if;
 if s.payment_method='gift' and gift_cost>0 then
 insert into public.transactions(type,category,amount,description,transaction_date,customer,related_table,related_id) values('expense','Eşantiyon/Bedelsiz Verilen',gift_cost,'Eşantiyon: '||s.customer_name||' - '||names,s.sale_date,s.customer_name,'sale',s.id);
 elsif s.payment_method<>'gift' and cash>0 then
 insert into public.transactions(type,category,amount,description,transaction_date,customer,related_table,related_id) values('income','Satış',cash,'Satış: '||s.customer_name||' - '||names||coalesce(' ('||nullif(p_finance_note,'')||')',''),s.sale_date,s.customer_name,'sale',s.id);
 end if;
 return to_jsonb(s);
end $$;
revoke all on function public.create_sale_v65(uuid,jsonb,text) from public,anon;
grant execute on function public.create_sale_v65(uuid,jsonb,text) to authenticated;
commit;
