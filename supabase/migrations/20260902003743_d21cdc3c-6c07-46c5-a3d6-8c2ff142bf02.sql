REVOKE EXECUTE ON FUNCTION public.can_view_claim(uuid, uuid) FROM authenticated, anon;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM authenticated, anon;
REVOKE EXECUTE ON FUNCTION public.is_building_member(uuid, uuid) FROM authenticated, anon;
REVOKE EXECUTE ON FUNCTION public.is_unit_member(uuid, uuid) FROM authenticated, anon;
REVOKE EXECUTE ON FUNCTION public.claims_after_insert() FROM authenticated, anon;
REVOKE EXECUTE ON FUNCTION public.claims_after_update() FROM authenticated, anon;