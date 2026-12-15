-- Ön sürüm: önce ayrı test ortamında doğrulayın. Mevcut satırları değiştirmez.
BEGIN;
ALTER TABLE public.devices ADD CONSTRAINT devices_cost_v100_check
CHECK (cost IS NOT NULL AND cost >= 0 AND cost <= 999999999 AND cost = round(cost, 2)) NOT VALID;
COMMIT;
-- NOT VALID: geçmiş satırlar taranmaz; yeni veya güncellenen satırlar kontrol edilir.
-- Sayısal sütun, giriş metninin özgün biçimini (örn. 1.234) saklamaz.
