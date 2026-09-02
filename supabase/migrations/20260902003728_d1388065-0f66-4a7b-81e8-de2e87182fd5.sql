-- Edificios y unidades deben poder leerse sin sesión para el registro
GRANT SELECT ON public.buildings TO anon;
GRANT SELECT ON public.units TO anon;

CREATE POLICY "anon puede ver edificios"
ON public.buildings FOR SELECT TO anon
USING (true);

CREATE POLICY "anon puede ver unidades"
ON public.units FOR SELECT TO anon
USING (true);
