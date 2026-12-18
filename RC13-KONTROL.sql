-- Yalnız okuma: SQL Editor'de kurulumdan ve aktif testten sonra çalıştırılabilir.
SELECT p.proname,
 CASE WHEN p.proname='convert_reservation_rc10' THEN strpos(pg_get_functiondef(p.oid),' AND p_cost=round(p_cost,2)')=0
 WHEN p.proname='apply_landed_cost_rc12' THEN strpos(pg_get_functiondef(p.oid),'SELECT changes INTO previous FROM public.landed_cost_applied_rc12 WHERE purchase_id=p_purchase')=0
 ELSE true END AS hotfix_preserved
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('create_account_sale_rc13','convert_reservation_rc10','apply_landed_cost_rc12');
SELECT s.id,s.sale_code,s.total_price,s.extra_cost,
 sum(p.amount) AS gross_income,sum(p.fee) AS pos_fee,
 sum(p.amount-p.fee) AS net_cash,
 count(*) AS payment_legs,
 bool_and(t.amount=p.amount AND al.account_id=p.account_id AND t.type='income') AS income_matches,
 bool_and(CASE WHEN p.fee=0 THEN p.expense_id IS NULL ELSE e.amount=p.fee AND e.type='expense' AND ea.account_id=p.account_id AND f.expense_id=p.expense_id END) AS expense_matches
FROM public.finance_sale_parts_rc13 p JOIN public.sales s ON s.id=p.sale_id
JOIN public.transactions t ON t.id=p.income_id
LEFT JOIN public.finance_account_allocations al ON al.transaction_id=p.income_id
LEFT JOIN public.transactions e ON e.id=p.expense_id
LEFT JOIN public.finance_account_allocations ea ON ea.transaction_id=p.expense_id
LEFT JOIN public.finance_pos_fees f ON f.income_id=p.income_id
WHERE s.customer_name LIKE 'TEST\_V100\_RC2\_261215134243\_%' ESCAPE '\'
GROUP BY s.id,s.sale_code,s.total_price,s.extra_cost ORDER BY s.sale_code;
