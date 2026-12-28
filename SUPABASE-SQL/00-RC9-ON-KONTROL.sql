-- SALT OKUNUR. Kurulum öncesi mevcut fonksiyon gövdelerini ve izinlerini doğrular.
WITH expected(signature, body_hash) AS (
 VALUES ('public.get_repair_public(uuid)','c53d3bc77a04228f96388895ea8cbda7'),
        ('public.get_repair_public_by_code(text,text)','de7ba08549c740d2084f6f25536b459f')
)
SELECT e.signature, p.oid IS NOT NULL AS present, md5(p.prosrc) AS current_hash,
 e.body_hash AS expected_hash, coalesce(md5(p.prosrc)=e.body_hash,false) AS matches,
 p.prosecdef AS security_definer,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_exec,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_exec
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature);
