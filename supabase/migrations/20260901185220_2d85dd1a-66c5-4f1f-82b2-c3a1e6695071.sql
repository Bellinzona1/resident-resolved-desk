DROP POLICY "ver edificios propios o admin" ON public.buildings;
DROP POLICY "ver unidades" ON public.units;
CREATE POLICY "ver edificios" ON public.buildings FOR SELECT TO authenticated USING (true);
CREATE POLICY "ver unidades" ON public.units FOR SELECT TO authenticated USING (true);