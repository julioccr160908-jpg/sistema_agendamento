-- Representative synthetic schema for the PostgreSQL data round trip.
-- This fixture does not reproduce Supabase platform behavior.
CREATE TABLE public.services (
  id integer PRIMARY KEY,
  name text NOT NULL
);
CREATE TABLE public.professionals (
  id integer PRIMARY KEY,
  name text NOT NULL
);
CREATE TABLE public.professional_services (
  professional_id integer REFERENCES public.professionals(id),
  service_id integer REFERENCES public.services(id),
  PRIMARY KEY (professional_id, service_id)
);
CREATE TABLE public.bookings (
  id integer PRIMARY KEY,
  professional_id integer NOT NULL,
  service_id integer NOT NULL,
  customer_name text NOT NULL,
  starts_at timestamptz NOT NULL,
  FOREIGN KEY (professional_id, service_id)
    REFERENCES public.professional_services(professional_id, service_id)
);
CREATE TABLE public.settings (
  id integer PRIMARY KEY CHECK (id = 1),
  site_name text NOT NULL
);
CREATE TABLE public.audit_log (
  id integer PRIMARY KEY,
  event text NOT NULL
);
INSERT INTO public.services VALUES (1, 'Servico ficticio');
INSERT INTO public.professionals VALUES (1, 'Profissional ficticio');
INSERT INTO public.professional_services VALUES (1, 1);
INSERT INTO public.bookings VALUES (1, 1, 1, 'Cliente ficticio', '2030-01-01 10:00:00+00');
INSERT INTO public.settings VALUES (1, 'Agenda ficticia');
INSERT INTO public.audit_log VALUES (1, 'evento ficticio');
