begin;
-- Vitrin erişimini kapat; eski kayıtları sakla.
revoke all on function public.showcase_public_v70() from public, anon, authenticated;
revoke all on function public.showcase_manage_v70(uuid,text,text,boolean,boolean) from public, anon, authenticated;
revoke all on table public.phone_showcase_v70 from public, anon, authenticated;
alter table public.inventory add column if not exists manufacturer_code text, add column if not exists compatible_models text, add column if not exists part_quality text;
commit;
