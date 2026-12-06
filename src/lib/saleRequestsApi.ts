import { supabase } from './supabase';

export type SaleCategory = 'Inmuebles' | 'Vehículos';
export type SaleRequestStatus = 'nuevo' | 'contactado' | 'en_gestion' | 'subasta_creada' | 'descartado';

export const SALE_STATUS_LABEL: Record<SaleRequestStatus, string> = {
  nuevo: 'Nuevo',
  contactado: 'Contactado',
  en_gestion: 'En gestión',
  subasta_creada: 'Subasta creada',
  descartado: 'Descartado',
};

export const SALE_STATUS_STYLE: Record<SaleRequestStatus, string> = {
  nuevo: 'bg-amber-100 text-amber-700',
  contactado: 'bg-blue-100 text-blue-700',
  en_gestion: 'bg-purple-100 text-purple-700',
  subasta_creada: 'bg-green-100 text-green-700',
  descartado: 'bg-gray-100 text-gray-600',
};

export interface SaleRequest {
  id: string;
  userId?: string;
  name: string;
  email: string;
  phone: string;
  category: SaleCategory;
  assetType: string;
  region?: string;
  commune?: string;
  description: string;
  expectedPrice?: number;
  currency?: 'CLP' | 'UF';
  status: SaleRequestStatus;
  adminNotes?: string;
  attachments: string[];
  createdAt: string;
}

export const SALE_BUCKET = 'sale-attachments';
export const SALE_MAX_FILES = 6;
export const SALE_MAX_FILE_MB = 10;
export const SALE_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

type Row = {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  phone: string;
  category: SaleCategory;
  asset_type: string;
  region: string | null;
  commune: string | null;
  description: string;
  expected_price: number | null;
  currency: 'CLP' | 'UF' | null;
  status: SaleRequestStatus;
  admin_notes: string | null;
  attachments: string[] | null;
  created_at: string;
};

function rowToRequest(r: Row): SaleRequest {
  return {
    id: r.id,
    userId: r.user_id ?? undefined,
    name: r.name,
    email: r.email,
    phone: r.phone,
    category: r.category,
    assetType: r.asset_type,
    region: r.region ?? undefined,
    commune: r.commune ?? undefined,
    description: r.description,
    expectedPrice: r.expected_price ?? undefined,
    currency: r.currency ?? undefined,
    status: r.status,
    adminNotes: r.admin_notes ?? undefined,
    attachments: r.attachments ?? [],
    createdAt: r.created_at,
  };
}

export interface SaleRequestInput {
  name: string;
  email: string;
  phone: string;
  category: SaleCategory;
  assetType: string;
  region?: string;
  commune?: string;
  description: string;
  expectedPrice?: number;
  currency?: 'CLP' | 'UF';
  userId?: string;
  /** Rutas devueltas por uploadSaleAttachments */
  attachments?: string[];
  privacyAccepted: boolean;
  privacyVersion: string;
  /** Honeypot anti-spam: debe ir vacío */
  website?: string;
}

/** Sube los archivos al bucket privado y devuelve sus rutas. */
export async function uploadSaleAttachments(files: File[]): Promise<string[]> {
  if (!files.length) return [];
  const folder = crypto.randomUUID();
  const paths: string[] = [];
  for (const file of files) {
    const safeName = file.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
    const path = `${folder}/${Date.now()}-${safeName}`;
    const { error } = await supabase.storage.from(SALE_BUCKET).upload(path, file, { contentType: file.type });
    if (error) throw new Error(`No se pudo subir "${file.name}": ${error.message}`);
    paths.push(path);
  }
  return paths;
}

/** URLs temporales (1 h) para ver adjuntos desde el panel admin */
export async function getSaleAttachmentUrls(paths: string[]): Promise<{ name: string; url: string }[]> {
  const { data, error } = await supabase.storage.from(SALE_BUCKET).createSignedUrls(paths, 3600);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .filter(d => d.signedUrl)
    .map(d => ({
      name: (d.path ?? '').split('/').pop()?.replace(/^\d+-/, '') ?? 'archivo',
      url: d.signedUrl as string,
    }));
}

/** Envía la solicitud (Edge Function: guarda y notifica por correo). */
export async function submitSaleRequest(input: SaleRequestInput): Promise<void> {
  const { error } = await supabase.functions.invoke('request-sale', { body: input });
  if (error) throw new Error(error.message);
}

/** Todas las solicitudes (panel admin) */
export async function fetchAllSaleRequests(): Promise<SaleRequest[]> {
  const { data, error } = await supabase
    .from('sale_requests')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map(rowToRequest);
}

export async function updateSaleRequest(
  id: string,
  updates: { status?: SaleRequestStatus; adminNotes?: string },
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.adminNotes !== undefined) payload.admin_notes = updates.adminNotes;
  const { error } = await supabase.from('sale_requests').update(payload).eq('id', id);
  if (error) throw new Error(error.message);
}
