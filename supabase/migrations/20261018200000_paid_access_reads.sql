-- With billing enabled, residents must pay to use Nexa, not only to create
-- claims: without an authorized subscription they cannot read claims, their
-- history, photos or notifications. has_paid_access() is true when billing is
-- off and for administrators, so neither case changes. Buildings, units and
-- memberships stay readable for the subscription page and for joining a unit.
BEGIN;

DROP POLICY IF EXISTS "ver reclamos" ON public.claims;
CREATE POLICY "ver reclamos" ON public.claims FOR SELECT TO authenticated
USING (
  (SELECT public.has_paid_access(auth.uid()))
  AND (
    created_by = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR (unit_id IS NOT NULL AND public.is_unit_member(auth.uid(), unit_id))
    OR (unit_id IS NULL AND public.is_building_member(auth.uid(), building_id))
  )
);

DROP POLICY IF EXISTS "ver historial" ON public.claim_events;
CREATE POLICY "ver historial" ON public.claim_events FOR SELECT TO authenticated
USING ((SELECT public.has_paid_access(auth.uid())) AND public.can_view_claim(auth.uid(), claim_id));
DROP POLICY IF EXISTS "crear historial" ON public.claim_events;
CREATE POLICY "crear historial" ON public.claim_events FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_paid_access(auth.uid())) AND public.can_view_claim(auth.uid(), claim_id));

DROP POLICY IF EXISTS "ver fotos" ON public.claim_photos;
CREATE POLICY "ver fotos" ON public.claim_photos FOR SELECT TO authenticated
USING ((SELECT public.has_paid_access(auth.uid())) AND public.can_view_claim(auth.uid(), claim_id));
DROP POLICY IF EXISTS "subir fotos" ON public.claim_photos;
CREATE POLICY "subir fotos" ON public.claim_photos FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_paid_access(auth.uid())) AND public.can_view_claim(auth.uid(), claim_id));

DROP POLICY IF EXISTS "ver notificaciones propias" ON public.notifications;
CREATE POLICY "ver notificaciones propias" ON public.notifications FOR SELECT TO authenticated
USING (user_id = auth.uid() AND (SELECT public.has_paid_access(auth.uid())));
DROP POLICY IF EXISTS "marcar notificaciones propias" ON public.notifications;
CREATE POLICY "marcar notificaciones propias" ON public.notifications FOR UPDATE TO authenticated
USING (user_id = auth.uid() AND (SELECT public.has_paid_access(auth.uid())))
WITH CHECK (user_id = auth.uid());

COMMIT;
