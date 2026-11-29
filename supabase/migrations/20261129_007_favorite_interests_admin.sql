-- Permite a administradores ver quién marcó favorito cada remate
CREATE OR REPLACE FUNCTION public.get_favorite_interests_admin()
RETURNS TABLE (
  auction_id   uuid,
  auction_title text,
  lot_number   text,
  user_id      uuid,
  name         text,
  email        text,
  phone        text,
  favorited_at timestamptz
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
    SELECT 1
    FROM public.profiles ap
    WHERE ap.id = auth.uid() AND ap.is_admin = true
  )
  ORDER BY f.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_favorite_interests_admin() TO authenticated;
