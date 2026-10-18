-- Lovable Cloud does not expose the service_role key, so the Nexa server
-- identifies itself with its own key (NEXA_SERVER_KEY, server environment only).
-- The database stores only its SHA-256. These functions are the only way to
-- write the linked Mercado Pago account and the subscription mirror, and each
-- one rejects calls without the key.
BEGIN;

CREATE TABLE public.nexa_server_key (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  key_hash bytea NOT NULL CHECK (length(key_hash) = 32)
);
ALTER TABLE public.nexa_server_key ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nexa_server_key FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.nexa_server_key TO service_role;
-- To rotate: generate a new key and UPDATE key_hash with its SHA-256.
INSERT INTO public.nexa_server_key(key_hash)
VALUES (decode('4e32238b824be3a9d3e1fc78737c3c511decd599a7abec8cf99ef1bba3607db4', 'hex'));

CREATE FUNCTION public.nexa_server_check(_key text)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF _key IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.nexa_server_key WHERE key_hash = sha256(convert_to(_key, 'UTF8'))
  ) THEN
    RAISE EXCEPTION 'Acceso no autorizado.';
  END IF;
END;
$$;

CREATE FUNCTION public.server_mp_connection(_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.nexa_server_check(_key);
  RETURN (SELECT to_jsonb(c) FROM public.mercadopago_connection c);
END;
$$;

CREATE FUNCTION public.server_link_mp(_key text, _mp_user_id text, _nickname text, _email text,
  _access_token text, _refresh_token text, _expires_at timestamptz, _live_mode boolean, _connected_by uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.nexa_server_check(_key);
  -- Existing subscriptions live in the linked account; switching accounts
  -- would leave them untracked.
  IF EXISTS (SELECT 1 FROM public.mercadopago_connection WHERE mp_user_id <> _mp_user_id) THEN
    RAISE EXCEPTION 'Ya hay otra cuenta de Mercado Pago vinculada. Desvinculala antes de vincular una nueva.';
  END IF;
  INSERT INTO public.mercadopago_connection AS c
    (id, mp_user_id, nickname, email, access_token, refresh_token, expires_at, live_mode, connected_by)
  VALUES (true, _mp_user_id, _nickname, _email, _access_token, _refresh_token, _expires_at, _live_mode, _connected_by)
  ON CONFLICT (id) DO UPDATE SET nickname = EXCLUDED.nickname, email = EXCLUDED.email,
    access_token = EXCLUDED.access_token, refresh_token = COALESCE(EXCLUDED.refresh_token, c.refresh_token),
    expires_at = EXCLUDED.expires_at, live_mode = EXCLUDED.live_mode, connected_by = EXCLUDED.connected_by,
    updated_at = now();
END;
$$;

CREATE FUNCTION public.server_save_mp_tokens(_key text, _access_token text, _refresh_token text,
  _expires_at timestamptz, _live_mode boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.nexa_server_check(_key);
  UPDATE public.mercadopago_connection
  SET access_token = _access_token, refresh_token = COALESCE(_refresh_token, refresh_token),
    expires_at = _expires_at, live_mode = COALESCE(_live_mode, live_mode), updated_at = now()
  WHERE id;
END;
$$;

CREATE FUNCTION public.server_disable_billing(_key text, _user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.nexa_server_check(_key);
  UPDATE public.billing_settings SET enabled = false, updated_at = now(), updated_by = _user_id WHERE id;
END;
$$;

-- Turns billing off and forgets the linked account, in one transaction.
CREATE FUNCTION public.server_unlink_mp(_key text, _user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.nexa_server_check(_key);
  UPDATE public.billing_settings SET enabled = false, updated_at = now(), updated_by = _user_id WHERE id;
  DELETE FROM public.mercadopago_connection WHERE id;
END;
$$;

-- Subscriptions not cancelled yet, for one user or (null) for everyone.
CREATE FUNCTION public.server_open_subscriptions(_key text, _user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.nexa_server_check(_key);
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('mp_preapproval_id', mp_preapproval_id, 'status', status))
    FROM public.resident_subscriptions
    WHERE status <> 'cancelled' AND (_user_id IS NULL OR user_id = _user_id)
  ), '[]'::jsonb);
END;
$$;

-- Mirrors a Mercado Pago preapproval. An existing row keeps its user; a new one
-- needs an existing Nexa account. Returns false when the preapproval is ignored.
CREATE FUNCTION public.server_save_subscription(_key text, _preapproval_id text,
  _status public.subscription_status, _amount_ars numeric, _payer_email text,
  _next_payment_date timestamptz, _user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE existing public.resident_subscriptions; uid uuid; amount numeric;
BEGIN
  PERFORM public.nexa_server_check(_key);
  SELECT * INTO existing FROM public.resident_subscriptions WHERE mp_preapproval_id = _preapproval_id FOR UPDATE;
  uid := COALESCE(existing.user_id, _user_id);
  amount := COALESCE(_amount_ars, existing.amount_ars);
  IF uid IS NULL OR amount IS NULL OR amount <= 0
     OR (existing.id IS NULL AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id = uid)) THEN
    RETURN false;
  END IF;
  INSERT INTO public.resident_subscriptions(user_id, mp_preapproval_id, status, amount_ars, payer_email, next_payment_date)
  VALUES (uid, _preapproval_id, _status, amount, COALESCE(NULLIF(_payer_email, ''), existing.payer_email, ''), _next_payment_date)
  ON CONFLICT (mp_preapproval_id) DO UPDATE SET status = EXCLUDED.status, amount_ars = EXCLUDED.amount_ars,
    payer_email = EXCLUDED.payer_email, next_payment_date = EXCLUDED.next_payment_date, updated_at = now();
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.nexa_server_check(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION
  public.server_mp_connection(text),
  public.server_link_mp(text,text,text,text,text,text,timestamptz,boolean,uuid),
  public.server_save_mp_tokens(text,text,text,timestamptz,boolean),
  public.server_disable_billing(text,uuid),
  public.server_unlink_mp(text,uuid),
  public.server_open_subscriptions(text,uuid),
  public.server_save_subscription(text,text,public.subscription_status,numeric,text,timestamptz,uuid)
FROM PUBLIC;
-- The server calls these with the publishable key; NEXA_SERVER_KEY is the guard.
GRANT EXECUTE ON FUNCTION
  public.server_mp_connection(text),
  public.server_link_mp(text,text,text,text,text,text,timestamptz,boolean,uuid),
  public.server_save_mp_tokens(text,text,text,timestamptz,boolean),
  public.server_disable_billing(text,uuid),
  public.server_unlink_mp(text,uuid),
  public.server_open_subscriptions(text,uuid),
  public.server_save_subscription(text,text,public.subscription_status,numeric,text,timestamptz,uuid)
TO anon, authenticated, service_role;
COMMIT;
