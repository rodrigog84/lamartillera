import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

// Esta función se despliega con "Verify JWT" desactivado: Payku llama al webhook
// sin token. Las acciones de usuario validan el JWT manualmente.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const BREVO_API_KEY = Deno.env.get('BREVO_API_KEY') ?? '';
const PAYKU_PUBLIC_TOKEN = Deno.env.get('PAYKU_PUBLIC_TOKEN') ?? '';
const PAYKU_API_URL = (Deno.env.get('PAYKU_API_URL') ?? 'https://des.payku.cl/api').replace(/\/$/, '');
const PAYKU_TEST_AMOUNT = Number(Deno.env.get('PAYKU_TEST_AMOUNT') ?? '10') || 10;
const SITE_URL = (Deno.env.get('SITE_URL') ?? 'https://lamartillera.vercel.app').replace(/\/$/, '');

const ADMIN_EMAILS = ['rodrigo.gonzalez@arnou.cl', 'jlira@lamartillera.cl'];
const SENDER_NAME = 'La Martillera';
const SENDER_EMAIL = 'contacto@lamartillera.cl';

const ALLOWED_ORIGINS = [
  /^https:\/\/lamartillera\.vercel\.app$/,
  /^https:\/\/([a-z0-9-]+\.)?lamartillera\.cl$/,
  /^http:\/\/localhost:\d+$/,
  /^http:\/\/206\.81\.12\.137$/,
];

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

function escapeHtml(str: string) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const clp = (n: number) => `$${Number(n).toLocaleString('es-CL')}`;

/** Fecha en hora de Santiago con el formato que exige Payku (YYYY-MM-DD HH:MM:SS) */
function santiagoDateTime(d: Date) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Santiago',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).format(d);
}

async function sendEmail(to: string | string[], toName: string, subject: string, html: string) {
  if (!BREVO_API_KEY) return;
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': BREVO_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { name: SENDER_NAME, email: SENDER_EMAIL },
      to: (Array.isArray(to) ? to : [to]).map((email) => ({ email, name: toName })),
      subject,
      htmlContent: html,
    }),
  });
  if (!res.ok) console.error('Brevo error', await res.text());
}

function emailLayout(subtitle: string, body: string) {
  return `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f4f4f8;">
    <div style="background: linear-gradient(135deg, #1e3a5f 0%, #4a1a6b 100%); padding: 32px; text-align: center; border-radius: 8px 8px 0 0;">
      <h1 style="color: #f0c040; font-size: 22px; font-weight: 700; margin: 0; letter-spacing: 2px;">LA MARTILLERA</h1>
      <p style="color: #c8a8e0; font-size: 12px; margin: 4px 0 0;">${subtitle}</p>
    </div>
    <div style="background: #fff; padding: 40px;">${body}</div>
    <div style="background: #1e3a5f; padding: 16px; text-align: center; border-radius: 0 0 8px 8px;">
      <p style="color: #8aafd4; font-size: 11px; margin: 0;">La Martillera · Remates &amp; Subastas</p>
    </div>
  </div>`;
}

async function paykuFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${PAYKU_API_URL}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${PAYKU_PUBLIC_TOKEN}`,
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  return { ok: res.ok, status: res.status, data };
}

type Adjudication = {
  id: string;
  auction_id: string;
  user_id: string;
  winner_name: string;
  winner_email: string;
  adjudicated_amount: number;
  guarantee_amount: number;
  balance_amount: number;
  due_date: string;
  status: 'pendiente' | 'pagado' | 'anulado';
  test_mode: boolean;
};

type PaymentRow = {
  id: string;
  adjudication_id: string;
  payku_order: string;
  payku_transaction_id: string | null;
  amount: number;
  status: string;
};

async function getUser(admin: SupabaseClient, req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  if (!data.user) return null;
  const { data: profile } = await admin
    .from('profiles')
    .select('is_admin')
    .eq('id', data.user.id)
    .maybeSingle();
  return { id: data.user.id, email: data.user.email ?? '', isAdmin: profile?.is_admin === true };
}

/** Consulta el estado real en Payku y, si está pagado, cierra la adjudicación. */
async function syncPayment(admin: SupabaseClient, payment: PaymentRow): Promise<string> {
  if (!payment.payku_transaction_id) return payment.status;

  const { ok, data } = await paykuFetch(`/transaction/${encodeURIComponent(payment.payku_transaction_id)}`);
  if (!ok) {
    console.error('Payku GET error', data);
    return payment.status;
  }

  const status = String(data.status ?? payment.status).trim();
  const paymentInfo = (data.payment ?? {}) as Record<string, unknown>;
  const media = paymentInfo.media ? String(paymentInfo.media) : null;
  const paidAmount = Number(data.amount ?? 0);

  await admin
    .from('adjudication_payments')
    .update({ status, media, raw: data, updated_at: new Date().toISOString() })
    .eq('id', payment.id);

  if (status !== 'success') return status;

  if (paidAmount && paidAmount !== Number(payment.amount)) {
    console.error('Monto pagado no coincide', { paidAmount, expected: payment.amount });
    return 'amount_mismatch';
  }

  // Solo la primera confirmación cambia el estado (y envía correos)
  const { data: updated } = await admin
    .from('adjudications')
    .update({
      status: 'pagado',
      paid_at: new Date().toISOString(),
      paid_amount: payment.amount,
      payment_media: media,
      updated_at: new Date().toISOString(),
    })
    .eq('id', payment.adjudication_id)
    .eq('status', 'pendiente')
    .select('*')
    .maybeSingle();

  if (updated) await notifyPaid(admin, updated as Adjudication, payment, media);
  return status;
}

async function notifyPaid(admin: SupabaseClient, adj: Adjudication, payment: PaymentRow, media: string | null) {
  const { data: auction } = await admin
    .from('auctions')
    .select('title, lot_number')
    .eq('id', adj.auction_id)
    .maybeSingle();
  const title = escapeHtml(auction?.title ?? 'Remate');
  const lot = auction?.lot_number ? ` (Lote ${escapeHtml(auction.lot_number)})` : '';
  const testNote = adj.test_mode
    ? `<p style="background:#fff7e6;border:1px solid #f0c040;color:#8a6d00;padding:10px 14px;border-radius:6px;font-size:13px;">Pago de prueba: se cobraron ${clp(payment.amount)} en vez del saldo real.</p>`
    : '';

  const rows = `
    <table style="width:100%;border-collapse:collapse;font-size:14px;color:#444;">
      <tr><td style="padding:6px 0;font-weight:700;color:#1e3a5f;width:170px;">Remate</td><td>${title}${lot}</td></tr>
      <tr><td style="padding:6px 0;font-weight:700;color:#1e3a5f;">Monto adjudicado</td><td>${clp(adj.adjudicated_amount)}</td></tr>
      <tr><td style="padding:6px 0;font-weight:700;color:#1e3a5f;">Garantía retenida</td><td>${clp(adj.guarantee_amount)}</td></tr>
      <tr><td style="padding:6px 0;font-weight:700;color:#1e3a5f;">Diferencia pagada</td><td><strong>${clp(payment.amount)}</strong></td></tr>
      ${media ? `<tr><td style="padding:6px 0;font-weight:700;color:#1e3a5f;">Medio de pago</td><td>${escapeHtml(media)}</td></tr>` : ''}
      <tr><td style="padding:6px 0;font-weight:700;color:#1e3a5f;">Orden Payku</td><td>${escapeHtml(payment.payku_order)}</td></tr>
    </table>`;

  await sendEmail(
    ADMIN_EMAILS,
    'La Martillera',
    `[Pago recibido] ${auction?.title ?? 'Remate'} — ${adj.winner_name}`,
    emailLayout('Pago de saldo recibido', `
      <p style="color:#555;font-size:14px;margin:0 0 16px;"><strong>${escapeHtml(adj.winner_name)}</strong> (${escapeHtml(adj.winner_email)}) pagó la diferencia de su adjudicación.</p>
      ${testNote}${rows}`),
  );

  await sendEmail(
    adj.winner_email,
    adj.winner_name,
    'Confirmamos tu pago — La Martillera',
    emailLayout('Pago confirmado', `
      <h2 style="color:#1e3a5f;font-size:20px;margin:0 0 16px;">¡Gracias, ${escapeHtml(adj.winner_name)}!</h2>
      <p style="color:#555;font-size:15px;line-height:1.6;margin:0 0 20px;">Recibimos el pago de la diferencia de tu adjudicación. Nuestro equipo te contactará para los siguientes pasos.</p>
      ${testNote}${rows}`),
  );
}

async function handleCreate(admin: SupabaseClient, req: Request, body: Record<string, unknown>) {
  const user = await getUser(admin, req);
  if (!user) return json({ error: 'Debes iniciar sesión.' }, 401);
  if (!PAYKU_PUBLIC_TOKEN) return json({ error: 'Pagos no configurados (falta PAYKU_PUBLIC_TOKEN).' }, 500);

  const adjudicationId = String(body.adjudicationId ?? '');
  const { data: adj } = await admin
    .from('adjudications')
    .select('*')
    .eq('id', adjudicationId)
    .maybeSingle();

  if (!adj || adj.user_id !== user.id) return json({ error: 'Adjudicación no encontrada.' }, 404);
  const a = adj as Adjudication;
  if (a.status === 'pagado') return json({ error: 'Esta adjudicación ya está pagada.' }, 409);
  if (a.status === 'anulado') return json({ error: 'Esta adjudicación fue anulada.' }, 409);
  if (new Date(a.due_date).getTime() < Date.now()) {
    return json({ error: 'El plazo para pagar venció. Contacta a La Martillera.' }, 409);
  }

  const { data: auction } = await admin
    .from('auctions')
    .select('title, lot_number')
    .eq('id', a.auction_id)
    .maybeSingle();

  const amount = a.test_mode ? PAYKU_TEST_AMOUNT : Number(a.balance_amount);
  const order = `${Date.now()}${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
  const origin = String(body.origin ?? '');
  const siteUrl = ALLOWED_ORIGINS.some((re) => re.test(origin)) ? origin : SITE_URL;

  const payload: Record<string, unknown> = {
    email: a.winner_email || user.email,
    order,
    subject: `Saldo adjudicación${auction?.lot_number ? ` Lote ${auction.lot_number}` : ''} — ${auction?.title ?? 'Remate'}`.slice(0, 2000),
    amount,
    currency: 'CLP',
    payment: 99,
    urlreturn: `${siteUrl}/pago/resultado?adj=${a.id}`,
    urlnotify: `${SUPABASE_URL}/functions/v1/payku`,
    additional_parameters: { order_ext: a.id },
  };

  // Payku exige que expire entre 5 min y 1 día desde ahora, y no debe sobrevivir al plazo de pago
  const expiresAt = Math.min(new Date(a.due_date).getTime(), Date.now() + 23 * 3_600_000);
  if (expiresAt - Date.now() > 10 * 60 * 1000) payload.expired = santiagoDateTime(new Date(expiresAt));

  const { ok, data } = await paykuFetch('/transaction', { method: 'POST', body: JSON.stringify(payload) });
  if (!ok || !data.url || !data.id) {
    console.error('Payku POST error', data);
    const detail = typeof data.message_error === 'string'
      ? data.message_error
      : JSON.stringify(data.message_error ?? data);
    return json({ error: `Payku rechazó la solicitud: ${detail}` }, 502);
  }

  await admin.from('adjudication_payments').insert({
    adjudication_id: a.id,
    payku_order: order,
    payku_transaction_id: String(data.id),
    amount,
    status: String(data.status ?? 'register'),
    raw: data,
  });

  return json({ url: data.url });
}

async function handleVerify(admin: SupabaseClient, req: Request, body: Record<string, unknown>) {
  const user = await getUser(admin, req);
  if (!user) return json({ error: 'Debes iniciar sesión.' }, 401);

  const adjudicationId = String(body.adjudicationId ?? '');
  const { data: adj } = await admin
    .from('adjudications')
    .select('id, user_id, status')
    .eq('id', adjudicationId)
    .maybeSingle();
  if (!adj || (adj.user_id !== user.id && !user.isAdmin)) {
    return json({ error: 'Adjudicación no encontrada.' }, 404);
  }

  if (adj.status === 'pendiente' && PAYKU_PUBLIC_TOKEN) {
    const { data: payments } = await admin
      .from('adjudication_payments')
      .select('*')
      .eq('adjudication_id', adj.id)
      .not('status', 'in', '(success,rejected)')
      .order('created_at', { ascending: false })
      .limit(3);
    for (const p of (payments ?? []) as PaymentRow[]) {
      const s = await syncPayment(admin, p);
      if (s === 'success') break;
    }
  }

  const { data: fresh } = await admin
    .from('adjudications')
    .select('status')
    .eq('id', adj.id)
    .maybeSingle();
  const { data: last } = await admin
    .from('adjudication_payments')
    .select('status')
    .eq('adjudication_id', adj.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return json({ status: fresh?.status ?? adj.status, lastPaymentStatus: last?.status ?? null });
}

/** Notificación de Payku (urlnotify). No se confía en el cuerpo: se reconsulta a Payku. */
async function handleWebhook(admin: SupabaseClient, body: Record<string, unknown>) {
  const order = body.order ? String(body.order) : '';
  const trx = body.payment_key ? String(body.payment_key) : '';

  let query = admin.from('adjudication_payments').select('*');
  query = order ? query.eq('payku_order', order) : query.eq('payku_transaction_id', trx);
  const { data: payment } = await query.maybeSingle();

  if (!payment) {
    console.error('Webhook sin pago asociado', body);
    return json({ ok: true });
  }

  await syncPayment(admin, payment as PaymentRow);
  return json({ ok: true });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    let body: Record<string, unknown> = {};
    const contentType = req.headers.get('content-type') ?? '';
    if (contentType.includes('application/x-www-form-urlencoded')) {
      body = Object.fromEntries(new URLSearchParams(await req.text()));
    } else {
      body = await req.json().catch(() => ({}));
    }

    if (body.action === 'create') return await handleCreate(admin, req, body);
    if (body.action === 'verify') return await handleVerify(admin, req, body);
    return await handleWebhook(admin, body);
  } catch (err) {
    console.error(err);
    return json({ error: 'Error procesando el pago.' }, 500);
  }
});
