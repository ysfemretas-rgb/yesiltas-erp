-- Yeşiltaş ERP v101 RC1 -- yalnız güvenlik DDL, iş kayıtlarına DML yok.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
-- Beklenmeyen şema veya yönetici yokluğu halinde dur.
DO $$
DECLARE t text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE role='Yönetici' AND is_active IS TRUE)
 THEN RAISE EXCEPTION 'Aktif yönetici yok; kurulum durdu'; END IF;
 FOREACH t IN ARRAY ARRAY['customers','suppliers','inventory','devices','sales','transactions','debts','warranties','appointments','consumables','tasks','staff','fixed_assets','repair_notes','supplier_payments','stock_movements','device_purchases','products','app_settings','cash_counts','scheduled_payments','settlement_discounts','activity_log','purchases','finance_named_accounts','finance_account_allocations','finance_account_counts','finance_account_transfers','finance_pos_fees','device_cost_entries','stock_reservations','purchase_landed_costs','collection_journal_rc8','finance_pos_rates_rc11','finance_sales_rc13','finance_sale_parts_rc13','finance_sale_cancel_rc14','finance_reversal_movements_rc14','repair_cancel_journal_rc9','reservation_sale_links_v97','landed_cost_applied_rc12'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname=t AND c.relkind IN ('r','p') AND c.relrowsecurity)
  THEN RAISE EXCEPTION 'Beklenen RLS tablosu bulunamadı: %',t; END IF;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname='profiles' AND c.relrowsecurity AND NOT c.relforcerowsecurity)
 THEN RAISE EXCEPTION 'profiles RLS yapısı beklenenden farklı'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname='profiles'
    AND (pg_has_role(current_user,c.relowner,'USAGE') OR EXISTS
      (SELECT 1 FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))))
 THEN RAISE EXCEPTION 'SQL Editor güvenilir tablo sahibi/BYPASSRLS rolü gerekli'; END IF;
END $$;

-- Yetki kaynağı istemci/localStorage değil, auth.uid ve canlı profiles satırı.
CREATE OR REPLACE FUNCTION public.v101_active_user() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active IS TRUE)
$$;
CREATE OR REPLACE FUNCTION public.v101_active_manager() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active IS TRUE AND role='Yönetici')
$$;
REVOKE ALL ON FUNCTION public.v101_active_user(),public.v101_active_manager() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v101_active_user(),public.v101_active_manager() TO authenticated;

-- RESTRICTIVE: eski izin veren politikalar OR ile bu engeli aşamaz.
-- Mevcut izin veren rol ve modül politikaları değiştirilmez.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['customers','suppliers','inventory','devices','sales','transactions','debts','warranties','appointments','consumables','tasks','staff','fixed_assets','repair_notes','supplier_payments','stock_movements','device_purchases','products','app_settings','cash_counts','scheduled_payments','settlement_discounts','activity_log','purchases','finance_named_accounts','finance_account_allocations','finance_account_counts','finance_account_transfers','finance_pos_fees','device_cost_entries','stock_reservations','purchase_landed_costs','collection_journal_rc8','finance_pos_rates_rc11','finance_sales_rc13','finance_sale_parts_rc13','finance_sale_cancel_rc14','finance_reversal_movements_rc14','repair_cancel_journal_rc9','reservation_sale_links_v97','landed_cost_applied_rc12'] LOOP
  EXECUTE format('DROP POLICY IF EXISTS v101_active_access ON public.%I',t);
  EXECUTE format('CREATE POLICY v101_active_access ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.v101_active_user())) WITH CHECK ((SELECT public.v101_active_user()))',t);
  EXECUTE format('DROP POLICY IF EXISTS v101_manager_delete ON public.%I',t);
  EXECUTE format('CREATE POLICY v101_manager_delete ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING ((SELECT public.v101_active_manager()))',t);
  -- TRUNCATE RLS kapsamı dışındadır.
  EXECUTE format('REVOKE TRUNCATE ON TABLE public.%I FROM PUBLIC,anon,authenticated',t);
 END LOOP;
END $$;

-- Profiller Supabase Dashboard/yetkili sunucu üzerinden yönetilir.
-- Eski uygulama kaynaklarında profiles yalnız okunuyor.
-- Kolon grants ayrıca kaldırılır; tablo REVOKE tek başına yeterli değil.
DO $$
DECLARE cols text;
BEGIN
 SELECT string_agg(format('%I',attname),',') INTO cols
 FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attnum>0 AND NOT attisdropped;
 REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.profiles FROM PUBLIC,anon,authenticated;
 EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON public.profiles FROM PUBLIC,anon,authenticated',cols,cols);
END $$;
-- Var olan self/profile okuma politikalarını daraltır, pasif kullanıcı kendi
-- profilini okuyup uygulamadan çıkabilir; diğer profil bilgilerini okuyamaz.
DROP POLICY IF EXISTS v101_profile_read ON public.profiles;
CREATE POLICY v101_profile_read ON public.profiles AS RESTRICTIVE FOR SELECT TO authenticated
 USING (id=auth.uid() OR (SELECT public.v101_active_user()));

-- Özel RPC işlem günlükleri yalnız fonksiyonlar tarafından yazılabilir.
-- SELECT yetkileri ve mevcut politikalar korunur. Audit log INSERT korunur.
DO $$
DECLARE t text; cols text;
BEGIN
 FOREACH t IN ARRAY ARRAY['collection_journal_rc8','finance_pos_rates_rc11','finance_sales_rc13','finance_sale_parts_rc13','finance_sale_cancel_rc14','finance_reversal_movements_rc14','repair_cancel_journal_rc9','reservation_sale_links_v97','landed_cost_applied_rc12'] LOOP
  SELECT string_agg(format('%I',attname),',') INTO cols FROM pg_attribute
   WHERE attrelid=to_regclass(format('public.%I',t)) AND attnum>0 AND NOT attisdropped;
  EXECUTE format('REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON public.%I FROM PUBLIC,anon,authenticated',cols,cols,t);
 END LOOP;
 SELECT string_agg(format('%I',attname),',') INTO cols FROM pg_attribute
 WHERE attrelid='public.activity_log'::regclass AND attnum>0 AND NOT attisdropped;
 REVOKE UPDATE,DELETE,TRUNCATE ON public.activity_log FROM PUBLIC,anon,authenticated;
 EXECUTE format('REVOKE UPDATE (%s) ON public.activity_log FROM PUBLIC,anon,authenticated',cols);
END $$;

-- Doğrudan RPC olarak çağrılmaması gereken iki mevcut trigger fonksiyonu.
-- Trigger'ları veya fonksiyon gövdelerini değiştirme.
REVOKE EXECUTE ON FUNCTION public.guard_cancelled_repair_rc9(),public.guard_landed_purchase_rc12() FROM PUBLIC,anon,authenticated;

-- Önceki v95 belirsiz denetim fonksiyonunu asla çağırma; doğrudan erişim kapalı kalsın.
REVOKE EXECUTE ON FUNCTION public.v94_check_landed_cost(uuid) FROM PUBLIC,anon,authenticated;

-- Güvenli son koşullar: miras yoluyla kalan grant varsa tüm DDL geri alınır.
DO $$
DECLARE t text; r text;
BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
  FOREACH t IN ARRAY ARRAY['collection_journal_rc8','finance_pos_rates_rc11','finance_sales_rc13','finance_sale_parts_rc13','finance_sale_cancel_rc14','finance_reversal_movements_rc14','repair_cancel_journal_rc9','reservation_sale_links_v97','landed_cost_applied_rc12'] || ARRAY['profiles'] LOOP
   IF has_table_privilege(r,'public.'||t,'INSERT,UPDATE,DELETE,TRUNCATE')
      OR has_any_column_privilege(r,'public.'||t,'INSERT,UPDATE') THEN
     RAISE EXCEPTION 'Yazma yetkisi devam ediyor: % %',r,t; END IF;
  END LOOP;
  IF has_table_privilege(r,'public.activity_log','UPDATE,DELETE,TRUNCATE')
    OR has_any_column_privilege(r,'public.activity_log','UPDATE')
    OR has_function_privilege(r,'public.guard_cancelled_repair_rc9()','EXECUTE')
    OR has_function_privilege(r,'public.guard_landed_purchase_rc12()','EXECUTE')
    OR has_function_privilege(r,'public.v94_check_landed_cost(uuid)','EXECUTE')
  THEN RAISE EXCEPTION 'Koruma doğrulanamadı: %',r; END IF;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['customers','suppliers','inventory','devices','sales','transactions','debts','warranties','appointments','consumables','tasks','staff','fixed_assets','repair_notes','supplier_payments','stock_movements','device_purchases','products','app_settings','cash_counts','scheduled_payments','settlement_discounts','activity_log','purchases','finance_named_accounts','finance_account_allocations','finance_account_counts','finance_account_transfers','finance_pos_fees','device_cost_entries','stock_reservations','purchase_landed_costs','collection_journal_rc8','finance_pos_rates_rc11','finance_sales_rc13','finance_sale_parts_rc13','finance_sale_cancel_rc14','finance_reversal_movements_rc14','repair_cancel_journal_rc9','reservation_sale_links_v97','landed_cost_applied_rc12'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=t AND policyname='v101_active_access' AND permissive='RESTRICTIVE')
    OR has_table_privilege('authenticated','public.'||t,'TRUNCATE')
    OR has_table_privilege('anon','public.'||t,'TRUNCATE')
  THEN RAISE EXCEPTION 'RLS/TRUNCATE kontrolü başarısız: %',t; END IF;
 END LOOP;
END $$;
SELECT 'V101_HARDENING_CHECK_PASSED' AS result;
-- JWT simülasyonu: olmayan profil, veri satırı yazmadan gerçek RLS okuma testi.
-- Geçici değerlerin tamamı transaction sonunda silinir.
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000000',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE t text; visible boolean;
BEGIN
 IF public.v101_active_user() OR public.v101_active_manager() THEN
  RAISE EXCEPTION 'Profil yokluğu testinde erişim verildi'; END IF;
 FOREACH t IN ARRAY ARRAY['customers','suppliers','inventory','devices','sales','transactions','debts','warranties','appointments','consumables','tasks','staff','fixed_assets','repair_notes','supplier_payments','stock_movements','device_purchases','products','app_settings','cash_counts','scheduled_payments','settlement_discounts','activity_log','purchases','finance_named_accounts','finance_account_allocations','finance_account_counts','finance_account_transfers','finance_pos_fees','device_cost_entries','stock_reservations','purchase_landed_costs','collection_journal_rc8','finance_pos_rates_rc11','finance_sales_rc13','finance_sale_parts_rc13','finance_sale_cancel_rc14','finance_reversal_movements_rc14','repair_cancel_journal_rc9','reservation_sale_links_v97','landed_cost_applied_rc12'] LOOP
  IF has_table_privilege(current_user,'public.'||t,'SELECT') THEN
   EXECUTE format('SELECT EXISTS(SELECT 1 FROM public.%I)',t) INTO visible;
   IF visible THEN RAISE EXCEPTION 'Profilsiz kullanıcı veri görüyor: %',t; END IF;
  END IF;
 END LOOP;
END $$;
RESET ROLE;
SELECT 'V101_NO_PROFILE_READ_DENIED' AS result;
COMMIT;
NOTIFY pgrst,'reload schema';
SELECT 'V101_INSTALLED' AS result;
