SELECT (SELECT count(*) FROM public.qq102_catalog) AS katalog,
 (SELECT count(*) FROM public.qq102_quotes) AS teklifler,
 (SELECT count(*) FROM public.qq102_supplier_quotes) AS tedarikci_fiyatlari,
 EXISTS(SELECT 1 FROM public.qq102_quotes WHERE id='a4edb781-d25e-4665-9e4e-58a2d36ecb78' AND customer='TEST_V102_MUSTERI' AND total=1950 AND status='accepted') AS teklif_korundu,
 (SELECT count(*) FROM public.qq102_supplier_quotes WHERE product_id='YTQ-3515195483A6' AND supplier IN ('TEST_V102_TED_A','TEST_V102_TED_B')) AS test_tedarikci;
