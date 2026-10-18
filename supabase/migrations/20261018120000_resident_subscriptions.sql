-- Monthly resident subscription in ARS, charged through Mercado Pago.
-- An administrator links the Mercado Pago account that receives the payments
-- (OAuth). Its tokens and the rows in resident_subscriptions, which mirror
-- Mercado Pago preapprovals, are written only by the server (service_role).
BEGIN;

CREATE TABLE public.mercadopago_connection (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  mp_user_id text NOT NULL,
  nickname text,
  email text,
  access_token text NOT NULL,
  refresh_token text,
  expires_at timestamptz NOT NULL,
  live_mode boolean NOT NULL DEFAULT true,
  connected_by uuid NOT NULL,
  connected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mercadopago_connection ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mercadopago_connection FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.mercadopago_connection TO service_role;

CREATE TABLE public.billing_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  enabled boolean NOT NULL DEFAULT false,
  amount_ars numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount_ars >= 0),
  reason text NOT NULL DEFAULT 'Suscripción mensual a Nexa' CHECK (length(btrim(reason)) BETWEEN 1 AND 120),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CHECK (NOT enabled OR amount_ars > 0)
);
INSERT INTO public.billing_settings DEFAULT VALUES;
ALTER TABLE public.billing_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.billing_settings TO authenticated;
GRANT ALL ON public.billing_settings TO service_role;
CREATE POLICY "ver configuracion de cobro" ON public.billing_settings FOR SELECT TO authenticated USING (true);

CREATE TYPE public.subscription_status AS ENUM ('pending', 'authorized', 'paused', 'cancelled');

CREATE TABLE public.resident_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  mp_preapproval_id text NOT NULL UNIQUE,
  status public.subscription_status NOT NULL DEFAULT 'pending',
  amount_ars numeric(12,2) NOT NULL CHECK (amount_ars > 0),
  payer_email text NOT NULL,
  next_payment_date timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX resident_subscriptions_user_idx ON public.resident_subscriptions(user_id);
ALTER TABLE public.resident_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.resident_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.resident_subscriptions TO authenticated;
GRANT ALL ON public.resident_subscriptions TO service_role;
CREATE POLICY "ver suscripcion propia o admin" ON public.resident_subscriptions FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- True when the user may use paid resident features: billing is off, the user is
-- an administrator, or one of their Mercado Pago subscriptions is authorized.
CREATE FUNCTION public.has_paid_access(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT NOT COALESCE((SELECT enabled FROM public.billing_settings), false)
    OR public.has_role(_user_id, 'admin')
    OR EXISTS (SELECT 1 FROM public.resident_subscriptions WHERE user_id = _user_id AND status = 'authorized');
$$;

DROP POLICY "crear reclamo propio" ON public.claims;
CREATE POLICY "crear reclamo propio" ON public.claims FOR INSERT TO authenticated
WITH CHECK (
  created_by = auth.uid()
  AND (
    public.has_role(auth.uid(), 'admin')
    OR (public.is_building_member(auth.uid(), building_id) AND public.has_paid_access(auth.uid()))
  )
);

CREATE FUNCTION public.set_billing_settings(_enabled boolean, _amount_ars numeric, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo la administración puede configurar el cobro.'; END IF;
  IF _enabled IS NULL OR _amount_ars IS NULL OR _amount_ars < 0 OR _amount_ars > 9999999999.99 OR (_enabled AND _amount_ars <= 0) THEN
    RAISE EXCEPTION 'Ingresá un monto mensual mayor a cero.';
  END IF;
  IF _reason IS NULL OR length(btrim(_reason)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Ingresá una descripción de hasta 120 caracteres.'; END IF;
  -- Residents could not pay without an account to receive the payments.
  IF _enabled AND NOT EXISTS (SELECT 1 FROM public.mercadopago_connection) THEN
    RAISE EXCEPTION 'Vinculá una cuenta de Mercado Pago antes de activar el cobro.';
  END IF;
  UPDATE public.billing_settings
  SET enabled = _enabled, amount_ars = round(_amount_ars, 2), reason = btrim(_reason), updated_at = now(), updated_by = auth.uid()
  WHERE id;
END;
$$;

-- Linked account for the administration screen, without the tokens.
CREATE FUNCTION public.admin_mercadopago_status()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Acceso no autorizado.'; END IF;
  RETURN (SELECT jsonb_build_object('mp_user_id', mp_user_id, 'nickname', nickname, 'email', email,
    'live_mode', live_mode, 'expires_at', expires_at, 'connected_at', connected_at)
    FROM public.mercadopago_connection);
END;
$$;

-- One row per resident (users with a unit and without the admin role), with
-- their current subscription: the authorized one if any, else the latest.
CREATE FUNCTION public.admin_resident_subscriptions()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Acceso no autorizado.'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('user_id', r.user_id, 'full_name', r.full_name, 'email', r.email, 'units', r.units,
      'status', s.status, 'amount_ars', s.amount_ars, 'next_payment_date', s.next_payment_date) ORDER BY lower(COALESCE(r.full_name, r.email, '')))
    FROM (
      SELECT m.user_id, p.full_name, p.email, array_agg(b.name || ' · ' || u.label ORDER BY b.name, u.label) AS units
      FROM public.unit_members m
      JOIN public.units u ON u.id = m.unit_id
      JOIN public.buildings b ON b.id = u.building_id
      LEFT JOIN public.profiles p ON p.id = m.user_id
      WHERE NOT public.has_role(m.user_id, 'admin')
      GROUP BY m.user_id, p.full_name, p.email
    ) r
    LEFT JOIN LATERAL (
      SELECT rs.status, rs.amount_ars, rs.next_payment_date FROM public.resident_subscriptions rs
      WHERE rs.user_id = r.user_id ORDER BY rs.status = 'authorized' DESC, rs.updated_at DESC LIMIT 1
    ) s ON true
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.has_paid_access(uuid), public.set_billing_settings(boolean,numeric,text), public.admin_mercadopago_status(), public.admin_resident_subscriptions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_paid_access(uuid), public.set_billing_settings(boolean,numeric,text), public.admin_mercadopago_status(), public.admin_resident_subscriptions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_paid_access(uuid) TO service_role;
COMMIT;
