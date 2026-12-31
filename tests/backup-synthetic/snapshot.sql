SELECT 'services', count(*), md5(coalesce(string_agg(row_to_json(t)::text, ',' ORDER BY id), '')) FROM public.services t
UNION ALL
SELECT 'professionals', count(*), md5(coalesce(string_agg(row_to_json(t)::text, ',' ORDER BY id), '')) FROM public.professionals t
UNION ALL
SELECT 'professional_services', count(*), md5(coalesce(string_agg(row_to_json(t)::text, ',' ORDER BY professional_id, service_id), '')) FROM public.professional_services t
UNION ALL
SELECT 'bookings', count(*), md5(coalesce(string_agg(row_to_json(t)::text, ',' ORDER BY id), '')) FROM public.bookings t
UNION ALL
SELECT 'settings', count(*), md5(coalesce(string_agg(row_to_json(t)::text, ',' ORDER BY id), '')) FROM public.settings t
UNION ALL
SELECT 'audit_log', count(*), md5(coalesce(string_agg(row_to_json(t)::text, ',' ORDER BY id), '')) FROM public.audit_log t
ORDER BY 1;
