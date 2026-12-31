DO $$
BEGIN
  IF (SELECT count(*) FROM public.settings WHERE id = 1) <> 1 THEN
    RAISE EXCEPTION 'settings singleton ausente';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    LEFT JOIN public.professional_services ps
      ON ps.professional_id = b.professional_id AND ps.service_id = b.service_id
    WHERE ps.professional_id IS NULL
  ) THEN
    RAISE EXCEPTION 'agendamento orfao';
  END IF;
  IF (SELECT count(*) FROM public.audit_log) <> 1 THEN
    RAISE EXCEPTION 'audit_log divergente';
  END IF;
END
$$;
