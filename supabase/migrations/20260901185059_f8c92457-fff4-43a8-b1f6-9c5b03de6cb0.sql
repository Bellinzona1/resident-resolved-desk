-- ENUMS
CREATE TYPE public.app_role AS ENUM ('admin','residente');
CREATE TYPE public.claim_status AS ENUM ('recibido','en_revision','presupuestando','pendiente_aprobacion','contratista_asignado','trabajo_programado','en_proceso','demorado','resuelto','cancelado');
CREATE TYPE public.claim_category AS ENUM ('plomeria','electricidad','ascensor','espacios_comunes','seguridad','limpieza','gas','humedad','otros');
CREATE TYPE public.claim_priority AS ENUM ('baja','media','alta','urgente');
CREATE TYPE public.tenancy AS ENUM ('propietario','inquilino');

-- PROFILES
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  email text,
  full_name text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ROLES
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

-- BUILDINGS
CREATE TABLE public.buildings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text NOT NULL DEFAULT '',
  units_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.buildings TO authenticated;
GRANT ALL ON public.buildings TO service_role;
ALTER TABLE public.buildings ENABLE ROW LEVEL SECURITY;

-- UNITS
CREATE TABLE public.units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (building_id, label)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.units TO authenticated;
GRANT ALL ON public.units TO service_role;
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;

-- UNIT MEMBERS
CREATE TABLE public.unit_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  tenancy public.tenancy NOT NULL DEFAULT 'propietario',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (unit_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.unit_members TO authenticated;
GRANT ALL ON public.unit_members TO service_role;
ALTER TABLE public.unit_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_unit_member(_user_id uuid, _unit_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.unit_members WHERE user_id = _user_id AND unit_id = _unit_id);
$$;

CREATE OR REPLACE FUNCTION public.is_building_member(_user_id uuid, _building_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.unit_members m
    JOIN public.units u ON u.id = m.unit_id
    WHERE m.user_id = _user_id AND u.building_id = _building_id
  );
$$;

-- CONTRACTORS
CREATE TABLE public.contractors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  trade public.claim_category NOT NULL DEFAULT 'otros',
  phone text,
  email text,
  cuit text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contractors TO authenticated;
GRANT ALL ON public.contractors TO service_role;
ALTER TABLE public.contractors ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.contractor_buildings (
  contractor_id uuid NOT NULL REFERENCES public.contractors(id) ON DELETE CASCADE,
  building_id uuid NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  PRIMARY KEY (contractor_id, building_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contractor_buildings TO authenticated;
GRANT ALL ON public.contractor_buildings TO service_role;
ALTER TABLE public.contractor_buildings ENABLE ROW LEVEL SECURITY;

-- CLAIMS
CREATE SEQUENCE public.claim_number_seq START 1842;
GRANT USAGE, SELECT ON SEQUENCE public.claim_number_seq TO authenticated, service_role;

CREATE TABLE public.claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number integer NOT NULL DEFAULT nextval('public.claim_number_seq'),
  building_id uuid NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES public.units(id) ON DELETE SET NULL,
  created_by uuid NOT NULL,
  category public.claim_category NOT NULL DEFAULT 'otros',
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  location text,
  status public.claim_status NOT NULL DEFAULT 'recibido',
  priority public.claim_priority NOT NULL DEFAULT 'media',
  contractor_id uuid REFERENCES public.contractors(id) ON DELETE SET NULL,
  budget_amount numeric(12,2),
  budget_notes text,
  scheduled_date date,
  work_done text,
  occurred_on date NOT NULL DEFAULT current_date,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.claims TO authenticated;
GRANT ALL ON public.claims TO service_role;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;

-- CLAIM EVENTS
CREATE TABLE public.claim_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id uuid NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  actor_id uuid,
  actor_label text,
  from_status public.claim_status,
  to_status public.claim_status,
  comment text,
  attachment_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.claim_events TO authenticated;
GRANT ALL ON public.claim_events TO service_role;
ALTER TABLE public.claim_events ENABLE ROW LEVEL SECURITY;

-- CLAIM PHOTOS
CREATE TABLE public.claim_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id uuid NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  url text NOT NULL,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.claim_photos TO authenticated;
GRANT ALL ON public.claim_photos TO service_role;
ALTER TABLE public.claim_photos ENABLE ROW LEVEL SECURITY;

-- NOTIFICATIONS
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  claim_id uuid REFERENCES public.claims(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_view_claim(_user_id uuid, _claim_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.claims c
    WHERE c.id = _claim_id
      AND (
        c.created_by = _user_id
        OR public.has_role(_user_id, 'admin')
        OR (c.unit_id IS NOT NULL AND public.is_unit_member(_user_id, c.unit_id))
        OR (c.unit_id IS NULL AND public.is_building_member(_user_id, c.building_id))
      )
  );
$$;

-- POLICIES
CREATE POLICY "perfil propio o admin" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "crear perfil propio" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "editar perfil propio" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "roles propios o admin" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE POLICY "ver edificios propios o admin" ON public.buildings FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.is_building_member(auth.uid(), id));
CREATE POLICY "admin gestiona edificios" ON public.buildings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE POLICY "ver unidades" ON public.units FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.is_building_member(auth.uid(), building_id));
CREATE POLICY "admin gestiona unidades" ON public.units FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE POLICY "ver membresias" ON public.unit_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin gestiona membresias" ON public.unit_members FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "residente se une a unidad" ON public.unit_members FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "ver contratistas" ON public.contractors FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin gestiona contratistas" ON public.contractors FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE POLICY "ver contratista-edificio" ON public.contractor_buildings FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin gestiona contratista-edificio" ON public.contractor_buildings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE POLICY "ver reclamos" ON public.claims FOR SELECT TO authenticated
  USING (
    created_by = auth.uid()
    OR public.has_role(auth.uid(),'admin')
    OR (unit_id IS NOT NULL AND public.is_unit_member(auth.uid(), unit_id))
    OR (unit_id IS NULL AND public.is_building_member(auth.uid(), building_id))
  );
CREATE POLICY "crear reclamo propio" ON public.claims FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND (public.has_role(auth.uid(),'admin') OR public.is_building_member(auth.uid(), building_id)));
CREATE POLICY "admin edita reclamos" ON public.claims FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin borra reclamos" ON public.claims FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

CREATE POLICY "ver historial" ON public.claim_events FOR SELECT TO authenticated
  USING (public.can_view_claim(auth.uid(), claim_id));
CREATE POLICY "crear historial" ON public.claim_events FOR INSERT TO authenticated
  WITH CHECK (public.can_view_claim(auth.uid(), claim_id));

CREATE POLICY "ver fotos" ON public.claim_photos FOR SELECT TO authenticated
  USING (public.can_view_claim(auth.uid(), claim_id));
CREATE POLICY "subir fotos" ON public.claim_photos FOR INSERT TO authenticated
  WITH CHECK (public.can_view_claim(auth.uid(), claim_id));
CREATE POLICY "borrar fotos propias" ON public.claim_photos FOR DELETE TO authenticated
  USING (uploaded_by = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE POLICY "ver notificaciones propias" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "marcar notificaciones propias" ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "crear notificaciones" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(),'admin') OR user_id = auth.uid());

-- TRIGGERS: historial + notificaciones automaticas
CREATE OR REPLACE FUNCTION public.claims_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.claim_events (claim_id, actor_id, actor_label, to_status, comment)
  VALUES (NEW.id, NEW.created_by, 'Residente', NEW.status, 'Reclamo recibido.');
  INSERT INTO public.notifications (user_id, claim_id, title, body)
  VALUES (NEW.created_by, NEW.id, 'Reclamo #' || NEW.number || ' recibido', 'Tu reclamo fue recibido y será revisado por la administración.');
  RETURN NEW;
END;
$$;
CREATE TRIGGER claims_after_insert AFTER INSERT ON public.claims
FOR EACH ROW EXECUTE FUNCTION public.claims_after_insert();

CREATE OR REPLACE FUNCTION public.claims_after_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  cname text;
BEGIN
  NEW.updated_at := now();
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.claim_events (claim_id, actor_id, actor_label, from_status, to_status, comment)
    VALUES (NEW.id, auth.uid(), 'Administración', OLD.status, NEW.status, 'Estado actualizado.');
    INSERT INTO public.notifications (user_id, claim_id, title, body)
    VALUES (NEW.created_by, NEW.id, 'Reclamo #' || NEW.number || ' actualizado', 'Nuevo estado: ' || NEW.status);
  END IF;
  IF NEW.contractor_id IS DISTINCT FROM OLD.contractor_id AND NEW.contractor_id IS NOT NULL THEN
    SELECT name INTO cname FROM public.contractors WHERE id = NEW.contractor_id;
    INSERT INTO public.claim_events (claim_id, actor_id, actor_label, comment)
    VALUES (NEW.id, auth.uid(), 'Administración', 'Contratista asignado: ' || COALESCE(cname,''));
    INSERT INTO public.notifications (user_id, claim_id, title, body)
    VALUES (NEW.created_by, NEW.id, 'Contratista asignado', COALESCE(cname,'') || ' fue asignado a tu reclamo #' || NEW.number);
  END IF;
  IF NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date AND NEW.scheduled_date IS NOT NULL THEN
    INSERT INTO public.claim_events (claim_id, actor_id, actor_label, comment)
    VALUES (NEW.id, auth.uid(), 'Administración', 'Visita programada para el ' || to_char(NEW.scheduled_date,'DD/MM/YYYY'));
    INSERT INTO public.notifications (user_id, claim_id, title, body)
    VALUES (NEW.created_by, NEW.id, 'Visita programada', 'Fecha estimada: ' || to_char(NEW.scheduled_date,'DD/MM/YYYY'));
  END IF;
  IF NEW.budget_amount IS DISTINCT FROM OLD.budget_amount AND NEW.budget_amount IS NOT NULL THEN
    INSERT INTO public.claim_events (claim_id, actor_id, actor_label, comment)
    VALUES (NEW.id, auth.uid(), 'Administración', 'Presupuesto cargado: $' || NEW.budget_amount);
  END IF;
  IF NEW.status = 'resuelto' AND OLD.status <> 'resuelto' THEN
    NEW.resolved_at := now();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER claims_before_update BEFORE UPDATE ON public.claims
FOR EACH ROW EXECUTE FUNCTION public.claims_after_update();

-- SEED
INSERT INTO public.buildings (id, name, address, units_count) VALUES
  ('11111111-1111-1111-1111-111111111111','Torre Horizonte','Av. Libertador 4820, CABA', 24),
  ('22222222-2222-2222-2222-222222222222','Edificio Almagro','Medrano 380, CABA', 12);

INSERT INTO public.units (building_id, label) VALUES
  ('11111111-1111-1111-1111-111111111111','PB A'),
  ('11111111-1111-1111-1111-111111111111','1A'),
  ('11111111-1111-1111-1111-111111111111','2A'),
  ('11111111-1111-1111-1111-111111111111','4B'),
  ('11111111-1111-1111-1111-111111111111','5C'),
  ('22222222-2222-2222-2222-222222222222','PB'),
  ('22222222-2222-2222-2222-222222222222','1B'),
  ('22222222-2222-2222-2222-222222222222','3A');

INSERT INTO public.contractors (id, name, trade, phone, email, cuit, notes) VALUES
  ('33333333-3333-3333-3333-333333333331','Plomería Pérez','plomeria','+54 11 4555-1122','juan@plomeriaperez.com','20-12345678-9','Atiende urgencias 24hs'),
  ('33333333-3333-3333-3333-333333333332','Electricidad Río','electricidad','+54 11 4555-3344','contacto@electririo.com',NULL,'Matriculado'),
  ('33333333-3333-3333-3333-333333333333','Ascensores SA','ascensor','+54 11 4555-5566','service@ascensoressa.com','30-98765432-1','Contrato de mantenimiento mensual');

INSERT INTO public.contractor_buildings (contractor_id, building_id) VALUES
  ('33333333-3333-3333-3333-333333333331','11111111-1111-1111-1111-111111111111'),
  ('33333333-3333-3333-3333-333333333332','11111111-1111-1111-1111-111111111111'),
  ('33333333-3333-3333-3333-333333333333','11111111-1111-1111-1111-111111111111'),
  ('33333333-3333-3333-3333-333333333331','22222222-2222-2222-2222-222222222222');