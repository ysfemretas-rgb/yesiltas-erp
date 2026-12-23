SELECT c.relname AS tablo,k.conname AS kisit,pg_get_constraintdef(k.oid) AS tanim
FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('qq102_rates','qq102_settings','qq102_quotes') AND k.contype='c'
ORDER BY c.relname,k.conname;
