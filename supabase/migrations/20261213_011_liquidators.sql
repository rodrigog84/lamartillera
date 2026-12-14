-- ── Rol Liquidador + asociación a remates de Liquidación Concursal ──────────

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_liquidator BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.is_liquidator IS 'Usuario con rol liquidador (solo lectura de remates asociados)';

ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS liquidator_id   UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS liquidator_name TEXT;

CREATE INDEX IF NOT EXISTS auctions_liquidator_id_idx ON public.auctions (liquidator_id);

COMMENT ON COLUMN public.auctions.liquidator_id   IS 'Liquidador asociado (obligatorio si origin = Liquidación Concursal)';
COMMENT ON COLUMN public.auctions.liquidator_name IS 'Nombre denormalizado del liquidador para ficha pública';

-- Admin puede actualizar flags de otros perfiles (is_admin / is_liquidator)
DROP POLICY IF EXISTS "profiles_admin_update" ON public.profiles;
CREATE POLICY "profiles_admin_update"
  ON public.profiles FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles me
      WHERE me.id = auth.uid() AND me.is_admin = true
    )
  );

-- Hay que hacer DROP: CREATE OR REPLACE no puede cambiar el tipo de retorno
DROP FUNCTION IF EXISTS public.get_all_users_admin();

CREATE FUNCTION public.get_all_users_admin()
RETURNS TABLE (
  id            uuid,
  name          text,
  email         text,
  is_admin      boolean,
  is_liquidator boolean,
  created_at    timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    u.id,
    COALESCE(p.name, split_part(u.email, '@', 1)) AS name,
    u.email::text AS email,
    COALESCE(p.is_admin, false) AS is_admin,
    COALESCE(p.is_liquidator, false) AS is_liquidator,
    COALESCE(p.created_at, u.created_at) AS created_at
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE EXISTS (
    SELECT 1 FROM public.profiles ap
    WHERE ap.id = auth.uid() AND ap.is_admin = true
  )
  ORDER BY COALESCE(p.created_at, u.created_at) DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_all_users_admin() TO authenticated;

-- Misma firma de retorno: CREATE OR REPLACE alcanza; el DROP evita choques
DROP FUNCTION IF EXISTS public.get_favorite_interests_admin();

CREATE FUNCTION public.get_favorite_interests_admin()
RETURNS TABLE (
  auction_id    uuid,
  auction_title text,
  lot_number    text,
  user_id       uuid,
  name          text,
  email         text,
  phone         text,
  favorited_at  timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    f.auction_id,
    a.title AS auction_title,
    COALESCE(a.lot_number, '') AS lot_number,
    f.user_id,
    COALESCE(p.name, split_part(u.email, '@', 1)) AS name,
    u.email::text AS email,
    p.phone,
    f.created_at AS favorited_at
  FROM public.user_favorites f
  JOIN public.auctions a ON a.id = f.auction_id
  JOIN auth.users u ON u.id = f.user_id
  LEFT JOIN public.profiles p ON p.id = f.user_id
  WHERE EXISTS (
    SELECT 1 FROM public.profiles ap
    WHERE ap.id = auth.uid() AND ap.is_admin = true
  )
  OR a.liquidator_id = auth.uid()
  ORDER BY f.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_favorite_interests_admin() TO authenticated;

-- Asignar/quitar rol liquidador sin chocar con RLS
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

-- Liquidador puede leer solicitudes de visita de sus remates (sin modificar)
DROP POLICY IF EXISTS "visit_requests_select_liquidator" ON public.visit_requests;
CREATE POLICY "visit_requests_select_liquidator"
  ON public.visit_requests FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.auctions a
      WHERE a.id = visit_requests.auction_id
        AND a.liquidator_id = auth.uid()
    )
  );
