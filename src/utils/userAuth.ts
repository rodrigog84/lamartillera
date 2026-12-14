// Sistema de usuarios regulares — Mock mode usa localStorage, Supabase mode usa Auth real.

import { supabase } from '../lib/supabase';
import { PRIVACY_PENDING_KEY, PRIVACY_VERSION } from './privacy';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  createdAt: string;
  isAdmin?: boolean;
  isLiquidator?: boolean;
  /** false = aún no autoriza el uso de datos (Ley 21.719). undefined = no aplica (mock/legacy). */
  privacyAccepted?: boolean;
}

const MOCK = import.meta.env.VITE_MOCK_MODE === 'true';

// Clave localStorage para cache de sesión (ambos modos)
const USER_KEY   = 'lm_user';
const USERS_KEY  = 'lm_users_db'; // solo mock

// ── Mock helpers ──
function getMockUsers(): UserProfile[] {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) ?? '[]'); } catch { return []; }
}
function saveMockUsers(users: UserProfile[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

/**
 * Determina si el usuario ya autorizó el uso de datos. Fuentes (en orden):
 * 1) perfil en BD, 2) user_metadata del registro por formulario,
 * 3) marca local dejada al registrarse con Google. Si encuentra 2 o 3, lo persiste en el perfil.
 */
async function resolvePrivacyAccepted(
  authUser: { id: string; user_metadata?: Record<string, unknown> },
  profile: { privacy_accepted_at?: string | null } | null,
): Promise<boolean> {
  if (profile?.privacy_accepted_at) return true;

  const metaAt = authUser.user_metadata?.privacy_accepted_at as string | undefined;
  const metaVersion = authUser.user_metadata?.privacy_version as string | undefined;
  const pendingVersion = localStorage.getItem(PRIVACY_PENDING_KEY);

  const acceptedAt = metaAt ?? (pendingVersion ? new Date().toISOString() : null);
  if (!acceptedAt) return false;

  const { error } = await supabase.from('profiles').upsert({
    id: authUser.id,
    privacy_accepted_at: acceptedAt,
    privacy_version: metaVersion ?? pendingVersion ?? PRIVACY_VERSION,
  }, { onConflict: 'id' });

  if (!error) localStorage.removeItem(PRIVACY_PENDING_KEY);
  return !error;
}

/** Registra la autorización del usuario autenticado actual. */
export async function acceptPrivacy(): Promise<{ ok: boolean; error?: string }> {
  const current = getCurrentUser();
  if (!current) return { ok: false, error: 'No hay sesión activa.' };

  if (!MOCK) {
    const { error } = await supabase.from('profiles').upsert({
      id: current.id,
      privacy_accepted_at: new Date().toISOString(),
      privacy_version: PRIVACY_VERSION,
    }, { onConflict: 'id' });
    if (error) return { ok: false, error: error.message };
  }

  localStorage.removeItem(PRIVACY_PENDING_KEY);
  localStorage.setItem(USER_KEY, JSON.stringify({ ...current, privacyAccepted: true }));
  return { ok: true };
}

// ── API pública ──

/**
 * Devuelve el usuario de la sesión cacheada en localStorage (síncrono).
 * Usar getCurrentUserAsync() cuando se necesite garantía de validez.
 */
export function getCurrentUser(): UserProfile | null {
  try { return JSON.parse(localStorage.getItem(USER_KEY) ?? 'null'); } catch { return null; }
}

/**
 * Valida la sesión con Supabase y actualiza el cache.
 * Llámalo en el arranque de la app (App.tsx).
 */
export async function initUserSession(): Promise<UserProfile | null> {
  if (MOCK) return getCurrentUser();

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    localStorage.removeItem(USER_KEY);
    return null;
  }

  // Verificar confirmación de email para usuarios de email/password
  // (los de Google OAuth están siempre confirmados)
  const isEmailProvider = session.user.app_metadata?.provider === 'email';
  const isEmailConfirmed = !!session.user.email_confirmed_at;
  if (isEmailProvider && !isEmailConfirmed) {
    await supabase.auth.signOut();
    localStorage.removeItem(USER_KEY);
    return null;
  }

  // Obtener perfil desde la tabla profiles (maybeSingle evita error PGRST116 si no existe fila)
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .maybeSingle();

  // Si no tiene fila en profiles, crearla con datos básicos del auth
  if (!profile) {
    const fallbackName = session.user.user_metadata?.full_name
      ?? session.user.user_metadata?.name
      ?? session.user.email?.split('@')[0]
      ?? 'Usuario';
    await supabase.from('profiles').upsert({
      id: session.user.id,
      name: fallbackName,
      is_admin: false,
    }, { onConflict: 'id' });
  }

  const privacyAccepted = await resolvePrivacyAccepted(session.user, profile);

  const user: UserProfile = {
    id: session.user.id,
    name: profile?.name
      ?? session.user.user_metadata?.full_name
      ?? session.user.user_metadata?.name
      ?? session.user.email?.split('@')[0]
      ?? 'Usuario',
    email: session.user.email ?? '',
    phone: profile?.phone ?? undefined,
    createdAt: profile?.created_at ?? session.user.created_at,
    isAdmin: profile?.is_admin === true,
    isLiquidator: profile?.is_liquidator === true,
    privacyAccepted,
  };
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

export async function registerUser(
  name: string,
  email: string,
  password: string,
  phone?: string,
): Promise<{ ok: boolean; error?: string }> {
  if (MOCK) {
    const users = getMockUsers();
    if (users.find(u => u.email.toLowerCase() === email.toLowerCase())) {
      return { ok: false, error: 'Ya existe una cuenta con este email.' };
    }
    const newUser: UserProfile = {
      id: Date.now().toString(),
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    saveMockUsers([...users, newUser]);
    localStorage.setItem(USER_KEY, JSON.stringify(newUser));
    return { ok: true };
  }

  // Supabase real
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: {
        name: name.trim(),
        privacy_accepted_at: new Date().toISOString(),
        privacy_version: PRIVACY_VERSION,
      },
    },
  });

  if (error) return { ok: false, error: error.message };
  if (!data.user) return { ok: false, error: 'No se pudo crear la cuenta.' };

  // Actualizar perfil con nombre y teléfono
  await supabase.from('profiles').upsert({
    id: data.user.id,
    name: name.trim(),
    phone: phone?.trim() || null,
  });

  // NO guardar sesión en localStorage: el usuario debe confirmar su email primero
  // (si Supabase devuelve sesión antes de confirmar, la ignoramos)
  return { ok: true };
}

export async function loginUser(
  email: string,
  password: string,
): Promise<{ ok: boolean; error?: string }> {
  if (MOCK) {
    const users = getMockUsers();
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!user) return { ok: false, error: 'No existe una cuenta con este email.' };
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return { ok: true };
  }

  // Supabase real
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) return { ok: false, error: 'Email o contraseña incorrectos.' };
  if (!data.user) return { ok: false, error: 'Error de autenticación.' };

  // Obtener perfil (maybeSingle evita error PGRST116 si no existe fila)
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .maybeSingle();

  const privacyAccepted = await resolvePrivacyAccepted(data.user, profile);

  const user: UserProfile = {
    id: data.user.id,
    name: profile?.name ?? data.user.email?.split('@')[0] ?? '',
    email: data.user.email ?? '',
    phone: profile?.phone ?? undefined,
    createdAt: profile?.created_at ?? new Date().toISOString(),
    isAdmin: profile?.is_admin === true,
    isLiquidator: profile?.is_liquidator === true,
    privacyAccepted,
  };
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return { ok: true };
}

export async function logoutUser(): Promise<void> {
  localStorage.removeItem(USER_KEY);
  if (!MOCK) {
    await supabase.auth.signOut();
  }
}

export async function updateUserProfile(
  updates: Partial<Pick<UserProfile, 'name' | 'phone'>>,
): Promise<{ ok: boolean; error?: string }> {
  if (MOCK) {
    const current = getCurrentUser();
    if (!current) return { ok: false, error: 'No hay sesión activa.' };
    const updated = { ...current, ...updates };
    const users = getMockUsers().map(u => u.id === current.id ? updated : u);
    saveMockUsers(users);
    localStorage.setItem(USER_KEY, JSON.stringify(updated));
    return { ok: true };
  }

  const current = getCurrentUser();
  if (!current) return { ok: false, error: 'No hay sesión activa.' };

  const { error } = await supabase
    .from('profiles')
    .update({ name: updates.name, phone: updates.phone ?? null })
    .eq('id', current.id);

  if (error) return { ok: false, error: error.message };

  const updated = { ...current, ...updates };
  localStorage.setItem(USER_KEY, JSON.stringify(updated));
  return { ok: true };
}
