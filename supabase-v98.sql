BEGIN;
-- Sadece yöneticiye rezervasyon bağlantılarının yedek amaçlı okunması.
GRANT SELECT ON public.reservation_sale_links_v97 TO authenticated;
DROP POLICY IF EXISTS v98_manager_read ON public.reservation_sale_links_v97;
CREATE POLICY v98_manager_read ON public.reservation_sale_links_v97 FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE));
-- Önceki denetimin sonucu belirsiz: yeniden çalıştırmayı sunucuda da kapat.
REVOKE EXECUTE ON FUNCTION public.v94_check_landed_cost(uuid) FROM PUBLIC,anon,authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
