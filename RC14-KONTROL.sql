-- Read-only post-install/post-test verification.
SELECT s.sale_code,s.sale_status,j.refund_fee,j.reason,
 count(r.reversal_id) AS ters_hareket,
 sum(CASE WHEN t.type='income' THEN t.amount ELSE -t.amount END) AS net_iade
FROM public.finance_sale_cancel_rc14 j
JOIN public.sales s ON s.id=j.sale_id
LEFT JOIN public.finance_reversal_movements_rc14 r ON r.source_kind='sale' AND r.source_id=s.id
LEFT JOIN public.transactions t ON t.id=r.reversal_id
GROUP BY s.sale_code,s.sale_status,j.refund_fee,j.reason ORDER BY s.sale_code;
SELECT r.source_kind,r.source_id,r.original_id,r.reversal_id,n.name AS hesap,
 o.type AS onceki_tur,t.type AS ters_tur,t.amount,
 (o.amount=t.amount AND o.type<>t.type AND (r.account_id IS NULL OR (a.account_id=r.account_id AND b.account_id=r.account_id))) AS uyumlu
FROM public.finance_reversal_movements_rc14 r
JOIN public.transactions o ON o.id=r.original_id
JOIN public.transactions t ON t.id=r.reversal_id
LEFT JOIN public.finance_named_accounts n ON n.id=r.account_id
LEFT JOIN public.finance_account_allocations a ON a.transaction_id=o.id
LEFT JOIN public.finance_account_allocations b ON b.transaction_id=t.id
ORDER BY r.created_at;
