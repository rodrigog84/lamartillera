import { supabase } from './supabase';

export interface SystemUser {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  isLiquidator: boolean;
  createdAt: string;
}

type UserRow = {
  id: string;
  name: string;
  email: string;
  is_admin: boolean;
  is_liquidator: boolean;
  created_at: string;
};

function rowToUser(r: UserRow): SystemUser {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    isAdmin: r.is_admin === true,
    isLiquidator: r.is_liquidator === true,
    createdAt: r.created_at,
  };
}

/** Todos los usuarios (solo admin). */
export async function fetchAllUsersAdmin(): Promise<SystemUser[]> {
  const { data, error } = await supabase.rpc('get_all_users_admin');
  if (error) throw new Error(error.message);
  return ((data ?? []) as UserRow[]).map(rowToUser);
}

/** Solo liquidadores activos (para el selector de remates). */
export async function fetchLiquidators(): Promise<SystemUser[]> {
  const users = await fetchAllUsersAdmin();
  return users.filter(u => u.isLiquidator);
}

export async function setLiquidatorFlag(userId: string, isLiquidator: boolean): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: userId, is_liquidator: isLiquidator }, { onConflict: 'id' });
  if (error) throw new Error(error.message);
}
