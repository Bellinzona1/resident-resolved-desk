-- Authorized local migration: unit-specific, expiring, single-use invitations.
-- Existing admins manage one administration, as in the current application.
BEGIN;

-- Restore execution needed by the RLS policies after the previous revocation.
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_unit_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_building_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_claim(uuid, uuid) TO authenticated;

-- Residents can no longer enroll themselves or browse the building directory.
DROP POLICY IF EXISTS "residente se une a unidad" ON public.unit_members;
DROP POLICY IF EXISTS "anon puede ver edificios" ON public.buildings;
DROP POLICY IF EXISTS "anon puede ver unidades" ON public.units;
DROP POLICY IF EXISTS "ver edificios" ON public.buildings;
DROP POLICY IF EXISTS "ver unidades" ON public.units;
CREATE POLICY "ver edificios por membresia" ON public.buildings FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.is_building_member(auth.uid(), id));
CREATE POLICY "ver unidades por membresia" ON public.units FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.is_unit_member(auth.uid(), id));

CREATE TABLE public.unit_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  tenancy public.tenancy NOT NULL,
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-F0-9]{12}$'),
  expires_at timestamptz NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  redeemed_by uuid,
  redeemed_at timestamptz,
  revoked_at timestamptz,
  CHECK ((redeemed_by IS NULL) = (redeemed_at IS NULL))
);
CREATE INDEX unit_invitations_unit_idx ON public.unit_invitations(unit_id);
ALTER TABLE public.unit_invitations ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.unit_invitations TO authenticated;
GRANT ALL ON public.unit_invitations TO service_role;
CREATE POLICY "admin ve invitaciones" ON public.unit_invitations FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE FUNCTION public.create_building_with_units(_name text, _address text, _units text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE bid uuid; labels text[];
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo la administración puede crear edificios.'; END IF;
  IF _name IS NULL OR length(btrim(_name)) NOT BETWEEN 1 AND 120
     OR _address IS NULL OR length(btrim(_address)) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Completá un nombre y una dirección válidos.'; END IF;
  IF _units IS NULL OR cardinality(_units) NOT BETWEEN 1 AND 500
     OR EXISTS (SELECT 1 FROM unnest(_units) x WHERE x IS NULL OR length(btrim(x)) NOT BETWEEN 1 AND 30) THEN
    RAISE EXCEPTION 'Ingresá entre 1 y 500 unidades, de hasta 30 caracteres cada una.';
  END IF;
  SELECT array_agg(DISTINCT upper(btrim(x)) ORDER BY upper(btrim(x))) INTO labels FROM unnest(_units) x;
  INSERT INTO public.buildings(name, address, units_count) VALUES (btrim(_name), btrim(_address), cardinality(labels)) RETURNING id INTO bid;
  INSERT INTO public.units(building_id, label) SELECT bid, unnest(labels);
  RETURN jsonb_build_object('building_id', bid);
END;
$$;

CREATE FUNCTION public.create_unit_invitation(_unit_id uuid, _tenancy public.tenancy)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb; invitation public.unit_invitations;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo la administración puede invitar residentes.'; END IF;
  IF _tenancy IS NULL OR NOT EXISTS (SELECT 1 FROM public.units WHERE id = _unit_id) THEN RAISE EXCEPTION 'Elegí una unidad y un tipo de residente válidos.'; END IF;
  INSERT INTO public.unit_invitations(unit_id, tenancy, code, expires_at, created_by)
  VALUES (_unit_id, _tenancy, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)), now() + interval '7 days', auth.uid()) RETURNING * INTO invitation;
  RETURN jsonb_build_object('id', invitation.id, 'code', invitation.code, 'expires_at', invitation.expires_at);
END;
$$;

CREATE FUNCTION public.revoke_unit_invitation(_invitation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Acceso no autorizado.'; END IF;
  -- Row locking also serializes revocation with acceptance.
  UPDATE public.unit_invitations SET revoked_at = now() WHERE id = _invitation_id AND redeemed_at IS NULL;
END;
$$;

CREATE FUNCTION public.inspect_unit_invitation(_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Ingresá a tu cuenta para usar la invitación.'; END IF;
  SELECT jsonb_build_object('building_id', b.id, 'name', b.name, 'address', b.address,
    'unit_id', u.id, 'unit_label', u.label, 'tenancy', i.tenancy,
    'already_joined', i.redeemed_by = auth.uid())
  INTO result FROM public.unit_invitations i JOIN public.units u ON u.id = i.unit_id JOIN public.buildings b ON b.id = u.building_id
  WHERE i.code = upper(regexp_replace(_code, '[[:space:]-]', '', 'g')) AND i.revoked_at IS NULL
    AND ((i.expires_at > now() AND i.redeemed_by IS NULL) OR (i.redeemed_by = auth.uid() AND public.is_unit_member(auth.uid(), i.unit_id)));
  IF result IS NULL THEN RAISE EXCEPTION 'La invitación no es válida, venció o ya fue utilizada. Pedile una nueva a la administración.'; END IF;
  RETURN result;
END;
$$;

CREATE FUNCTION public.accept_unit_invitation(_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE invitation public.unit_invitations; uid uuid := auth.uid(); result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Ingresá a tu cuenta para unirte al edificio.'; END IF;
  SELECT * INTO invitation FROM public.unit_invitations
  WHERE code = upper(regexp_replace(_code, '[[:space:]-]', '', 'g')) FOR UPDATE;
  IF invitation.id IS NULL OR invitation.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'La invitación no es válida.'; END IF;
  IF invitation.redeemed_by IS NOT NULL THEN
    IF invitation.redeemed_by <> uid OR NOT public.is_unit_member(uid, invitation.unit_id) THEN RAISE EXCEPTION 'Esta invitación ya fue utilizada.'; END IF;
  ELSE
    IF invitation.expires_at <= now() THEN RAISE EXCEPTION 'La invitación venció. Pedile una nueva a la administración.'; END IF;
    INSERT INTO public.profiles(id, full_name, email)
      SELECT id, COALESCE(NULLIF(btrim(raw_user_meta_data->>'full_name'), ''), email, 'Residente'), email FROM auth.users WHERE id = uid
      ON CONFLICT (id) DO NOTHING;
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = uid) THEN RAISE EXCEPTION 'No encontramos tu cuenta.'; END IF;
    INSERT INTO public.unit_members(unit_id, user_id, tenancy) VALUES (invitation.unit_id, uid, invitation.tenancy)
      ON CONFLICT (unit_id, user_id) DO UPDATE SET tenancy = EXCLUDED.tenancy;
    UPDATE public.unit_invitations SET redeemed_by = uid, redeemed_at = now() WHERE id = invitation.id;
    INSERT INTO public.notifications(user_id, title, body)
      SELECT uid, 'Ya sos parte de ' || b.name, 'Tu acceso a la unidad ' || u.label || ' está habilitado.' FROM public.units u JOIN public.buildings b ON b.id = u.building_id WHERE u.id = invitation.unit_id;
  END IF;
  SELECT jsonb_build_object('unit_id', u.id, 'unit_label', u.label, 'building_id', b.id, 'building_name', b.name, 'tenancy', m.tenancy)
  INTO result FROM public.units u JOIN public.buildings b ON b.id = u.building_id JOIN public.unit_members m ON m.unit_id = u.id AND m.user_id = uid WHERE u.id = invitation.unit_id;
  RETURN result;
END;
$$;

CREATE FUNCTION public.admin_unit_invitations()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Acceso no autorizado.'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'building_id', u.building_id, 'unit_id', u.id, 'unit_label', u.label, 'tenancy', i.tenancy, 'code', i.code, 'expires_at', i.expires_at, 'redeemed_at', i.redeemed_at, 'revoked_at', i.revoked_at) ORDER BY i.created_at DESC)
    FROM public.unit_invitations i JOIN public.units u ON u.id = i.unit_id), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.create_building_with_units(text,text,text[]), public.create_unit_invitation(uuid,public.tenancy), public.revoke_unit_invitation(uuid), public.inspect_unit_invitation(text), public.accept_unit_invitation(text), public.admin_unit_invitations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_building_with_units(text,text,text[]), public.create_unit_invitation(uuid,public.tenancy), public.revoke_unit_invitation(uuid), public.inspect_unit_invitation(text), public.accept_unit_invitation(text), public.admin_unit_invitations() TO authenticated;
COMMIT;
