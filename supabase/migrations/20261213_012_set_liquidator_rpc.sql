-- Asignar/quitar rol liquidador sin chocar con RLS de profiles
CREATE OR REPLACE FUNCTION public.set_profile_liquidator(target_id uuid, flag boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles me
    WHERE me.id = auth.uid() AND me.is_admin = true
  ) THEN
    RAISE EXCEPTION 'Solo un administrador puede asignar el rol liquidador';
  END IF;

  INSERT INTO public.profiles (id, is_liquidator)
  VALUES (target_id, flag)
  ON CONFLICT (id) DO UPDATE
    SET is_liquidator = EXCLUDED.is_liquidator;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_profile_liquidator(uuid, boolean) TO authenticated;
