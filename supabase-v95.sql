BEGIN;
CREATE OR REPLACE FUNCTION public.v95_landed_candidates() RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='Yönetici' AND is_active IS TRUE) THEN RAISE EXCEPTION 'Yönetici yetkisi gerekli'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'code',coalesce(to_jsonb(p)->>'code',to_jsonb(p)->>'purchase_code',p.id::text),'party',coalesce(to_jsonb(p)->>'party_name',''),'date',coalesce(to_jsonb(p)->>'date',to_jsonb(p)->>'created_at',''),'total',coalesce(to_jsonb(p)->>'total','0')) ORDER BY p.id),'[]'::jsonb) INTO result
 FROM public.purchases p WHERE p.kind='supplier' AND jsonb_typeof(p.items::jsonb)='array' AND NOT EXISTS(SELECT 1 FROM public.purchase_landed_costs l WHERE l.purchase_id=p.id);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.v95_landed_candidates() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v95_landed_candidates() TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
