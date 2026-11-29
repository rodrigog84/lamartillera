import { supabase } from './supabase';

export interface FavoriteInterest {
  auctionId: string;
  auctionTitle: string;
  lotNumber: string;
  userId: string;
  name: string;
  email: string;
  phone?: string;
  favoritedAt: string;
}

type FavoriteInterestRow = {
  auction_id: string;
  auction_title: string;
  lot_number: string | null;
  user_id: string;
  name: string;
  email: string;
  phone: string | null;
  favorited_at: string;
};

function rowToInterest(row: FavoriteInterestRow): FavoriteInterest {
  return {
    auctionId: row.auction_id,
    auctionTitle: row.auction_title,
    lotNumber: row.lot_number ?? '',
    userId: row.user_id,
    name: row.name,
    email: row.email,
    phone: row.phone ?? undefined,
    favoritedAt: row.favorited_at,
  };
}

/** Lista todos los favoritos con datos del interesado (solo admins). */
export async function fetchFavoriteInterests(): Promise<FavoriteInterest[]> {
  const { data, error } = await supabase.rpc('get_favorite_interests_admin');
  if (error) throw new Error(error.message);
  return ((data ?? []) as FavoriteInterestRow[]).map(rowToInterest);
}

/** Conteo de interesados por auction_id */
export function countByAuction(interests: FavoriteInterest[]): Record<string, number> {
  return interests.reduce<Record<string, number>>((acc, item) => {
    acc[item.auctionId] = (acc[item.auctionId] ?? 0) + 1;
    return acc;
  }, {});
}
