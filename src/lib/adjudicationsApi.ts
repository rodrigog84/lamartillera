import { supabase } from './supabase';

export type AdjudicationStatus = 'pendiente' | 'pagado' | 'anulado';
/** Estado mostrado: una adjudicación pendiente con plazo cumplido se ve como vencida */
export type AdjudicationDisplayStatus = AdjudicationStatus | 'vencido';

export const ADJ_STATUS_LABEL: Record<AdjudicationDisplayStatus, string> = {
  pendiente: 'Pendiente de pago',
  pagado: 'Pagado',
  vencido: 'Plazo vencido',
  anulado: 'Anulado',
};

export const ADJ_STATUS_STYLE: Record<AdjudicationDisplayStatus, string> = {
  pendiente: 'bg-amber-100 text-amber-700',
  pagado: 'bg-green-100 text-green-700',
  vencido: 'bg-red-100 text-red-700',
  anulado: 'bg-gray-100 text-gray-600',
};

export const PAYMENT_TEST_AMOUNT = 10;

export interface Adjudication {
  id: string;
  auctionId: string;
  auctionTitle: string;
  lotNumber: string;
  userId: string;
  winnerName: string;
  winnerEmail: string;
  adjudicatedAmount: number;
  guaranteeAmount: number;
  balanceAmount: number;
  dueDate: string;
  status: AdjudicationStatus;
  testMode: boolean;
  paidAt?: string;
  paidAmount?: number;
  paymentMedia?: string;
  adminNotes?: string;
  createdAt: string;
}

type Row = {
  id: string;
  auction_id: string;
  user_id: string;
  winner_name: string;
  winner_email: string;
  adjudicated_amount: number;
  guarantee_amount: number;
  balance_amount: number;
  due_date: string;
  status: AdjudicationStatus;
  test_mode: boolean;
  paid_at: string | null;
  paid_amount: number | null;
  payment_media: string | null;
  admin_notes: string | null;
  created_at: string;
  auctions: { title: string; lot_number: string | null } | null;
};

const SELECT = '*, auctions(title, lot_number)';

function rowToAdjudication(r: Row): Adjudication {
  return {
    id: r.id,
    auctionId: r.auction_id,
    auctionTitle: r.auctions?.title ?? 'Remate eliminado',
    lotNumber: r.auctions?.lot_number ?? '',
    userId: r.user_id,
    winnerName: r.winner_name,
    winnerEmail: r.winner_email,
    adjudicatedAmount: Number(r.adjudicated_amount),
    guaranteeAmount: Number(r.guarantee_amount),
    balanceAmount: Number(r.balance_amount),
    dueDate: r.due_date,
    status: r.status,
    testMode: r.test_mode,
    paidAt: r.paid_at ?? undefined,
    paidAmount: r.paid_amount ?? undefined,
    paymentMedia: r.payment_media ?? undefined,
    adminNotes: r.admin_notes ?? undefined,
    createdAt: r.created_at,
  };
}

export function displayStatus(a: Adjudication): AdjudicationDisplayStatus {
  if (a.status === 'pendiente' && new Date(a.dueDate).getTime() < Date.now()) return 'vencido';
  return a.status;
}

export function formatCLP(n: number): string {
  return `$${Math.round(n).toLocaleString('es-CL')}`;
}

/** Tiempo restante legible ("2 días y 5 h", "3 h", "45 min") */
export function timeLeft(dueDate: string): string {
  const ms = new Date(dueDate).getTime() - Date.now();
  if (ms <= 0) return 'vencido';
  const h = Math.floor(ms / 3_600_000);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d} día${d !== 1 ? 's' : ''}${h % 24 ? ` y ${h % 24} h` : ''}`;
  if (h > 0) return `${h} h`;
  return `${Math.max(1, Math.floor(ms / 60_000))} min`;
}

export async function fetchMyAdjudications(userId: string): Promise<Adjudication[]> {
  const { data, error } = await supabase
    .from('adjudications')
    .select(SELECT)
    .eq('user_id', userId)
    .neq('status', 'anulado')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map(rowToAdjudication);
}

export async function fetchAllAdjudications(): Promise<Adjudication[]> {
  const { data, error } = await supabase
    .from('adjudications')
    .select(SELECT)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map(rowToAdjudication);
}

export interface AdjudicationInput {
  auctionId: string;
  userId: string;
  winnerName: string;
  winnerEmail: string;
  adjudicatedAmount: number;
  guaranteeAmount: number;
  paymentDays: number;
  testMode: boolean;
  adminNotes?: string;
}

export async function createAdjudication(input: AdjudicationInput): Promise<void> {
  const due = new Date(Date.now() + input.paymentDays * 24 * 3_600_000);
  const { error } = await supabase.from('adjudications').insert({
    auction_id: input.auctionId,
    user_id: input.userId,
    winner_name: input.winnerName,
    winner_email: input.winnerEmail,
    adjudicated_amount: Math.round(input.adjudicatedAmount),
    guarantee_amount: Math.round(input.guaranteeAmount),
    balance_amount: Math.round(input.adjudicatedAmount - input.guaranteeAmount),
    due_date: due.toISOString(),
    test_mode: input.testMode,
    admin_notes: input.adminNotes || null,
  });
  if (error) {
    if (error.code === '23505') throw new Error('Este remate ya tiene una adjudicación activa. Anúlala antes de crear otra.');
    throw new Error(error.message);
  }
}

export async function updateAdjudication(
  id: string,
  updates: { status?: AdjudicationStatus; dueDate?: string; testMode?: boolean },
): Promise<void> {
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.dueDate !== undefined) payload.due_date = updates.dueDate;
  if (updates.testMode !== undefined) payload.test_mode = updates.testMode;
  const { error } = await supabase.from('adjudications').update(payload).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteAdjudication(id: string): Promise<void> {
  const { error } = await supabase.from('adjudications').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

async function invokePayku<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('payku', { body });
  if (error) {
    let detail = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const j = await ctx.json();
        if (j?.error) detail = j.error;
      } catch { /* cuerpo no JSON */ }
    }
    throw new Error(detail);
  }
  return data as T;
}

/** Crea la orden en Payku y devuelve la URL a la que hay que redirigir al usuario. */
export async function startPayment(adjudicationId: string): Promise<string> {
  const { url } = await invokePayku<{ url: string }>({
    action: 'create',
    adjudicationId,
    origin: window.location.origin,
  });
  return url;
}

/** Reconsulta el estado del pago en Payku (útil al volver de la pasarela). */
export async function verifyPayment(adjudicationId: string): Promise<{ status: AdjudicationStatus; lastPaymentStatus: string | null }> {
  return invokePayku({ action: 'verify', adjudicationId });
}
