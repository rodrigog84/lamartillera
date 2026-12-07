import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const BREVO_API_KEY = Deno.env.get('BREVO_API_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
/** Destino temporal de pruebas para notificaciones a La Martillera */
const ADMIN_EMAILS = ['rodrigo.gonzalez@arnou.cl', 'jlira@lamartillera.cl'];
const SENDER_NAME  = 'La Martillera';
const SENDER_EMAIL = 'contacto@lamartillera.cl';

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

async function sendEmail(to: string | string[], toName: string, subject: string, html: string) {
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
  if (!res.ok) throw new Error(`Brevo error: ${await res.text()}`);
}

const CATEGORIES = ['Inmuebles', 'Vehículos'];

serve(async (req) => {
  const year = new Date().getFullYear();

  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const b = await req.json();

    // Honeypot anti-bots: si viene lleno, responder OK sin hacer nada
    if (b.website) return json({ ok: true });

    const name = String(b.name ?? '').trim();
    const email = String(b.email ?? '').trim().toLowerCase();
    const phone = String(b.phone ?? '').trim();
    const category = String(b.category ?? '');
    const assetType = String(b.assetType ?? '').trim();
    const description = String(b.description ?? '').trim();
    const region = b.region ? String(b.region).trim() : '';
    const commune = b.commune ? String(b.commune).trim() : '';
    const currency = b.currency === 'UF' || b.currency === 'CLP' ? b.currency : null;
    const expectedPrice = Number(b.expectedPrice) > 0 ? Number(b.expectedPrice) : null;

    if (!name || !email || !phone || !assetType || !description) {
      return json({ error: 'Faltan campos requeridos.' }, 400);
    }
    if (!CATEGORIES.includes(category)) return json({ error: 'Categoría inválida.' }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Email inválido.' }, 400);
    if (b.privacyAccepted !== true) {
      return json({ error: 'Debes autorizar el tratamiento de tus datos personales.' }, 400);
    }
    if (description.length > 3000 || name.length > 200) return json({ error: 'Texto demasiado largo.' }, 400);

    const privacyVersion = b.privacyVersion ? String(b.privacyVersion).slice(0, 50) : null;

    // Adjuntos: rutas "<uuid>/<archivo>" ya subidas al bucket privado (máx. 6)
    const attachments: string[] = Array.isArray(b.attachments)
      ? b.attachments
          .map((p: unknown) => String(p))
          .filter((p: string) => /^[0-9a-f-]{36}\/[^/]{1,200}$/i.test(p))
          .slice(0, 6)
      : [];

    const admin = SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
      ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
      : null;

    // Persistir
    if (admin) {
      const { error: dbError } = await admin.from('sale_requests').insert({
        user_id: b.userId || null,
        name,
        email,
        phone,
        category,
        asset_type: assetType,
        region: region || null,
        commune: commune || null,
        description,
        expected_price: expectedPrice,
        currency: expectedPrice ? currency : null,
        status: 'nuevo',
        attachments,
        privacy_accepted_at: new Date().toISOString(),
        privacy_version: privacyVersion,
      });
      if (dbError) {
        console.error('sale_requests insert error', dbError);
        throw new Error(`No se pudo guardar la solicitud: ${dbError.message}`);
      }
    }

    const s = {
      name: escapeHtml(name),
      email: escapeHtml(email),
      phone: escapeHtml(phone),
      category: escapeHtml(category),
      assetType: escapeHtml(assetType),
      description: escapeHtml(description),
      location: escapeHtml([commune, region].filter(Boolean).join(', ')),
      price: expectedPrice ? `${expectedPrice.toLocaleString('es-CL')} ${currency ?? ''}`.trim() : '',
    };

    // Enlaces temporales (7 días) a los adjuntos para el correo de administración
    let attachmentLinks: { name: string; url: string }[] = [];
    if (admin && attachments.length) {
      const { data: signed } = await admin.storage
        .from('sale-attachments')
        .createSignedUrls(attachments, 60 * 60 * 24 * 7);
      attachmentLinks = (signed ?? [])
        .filter((s) => s.signedUrl)
        .map((s) => ({
          name: (s.path ?? '').split('/').pop()?.replace(/^\d+-/, '') ?? 'archivo',
          url: s.signedUrl as string,
        }));
    }
    const attachmentsHtml = attachmentLinks.length
      ? `
          <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
          <p style="font-weight: 700; color: #1e3a5f; margin: 0 0 8px;">Archivos adjuntos (${attachmentLinks.length})</p>
          <ul style="margin: 0; padding-left: 18px; font-size: 14px; line-height: 1.8;">
            ${attachmentLinks.map((a) => `<li><a href="${escapeHtml(a.url)}" style="color: #4a1a6b;">${escapeHtml(a.name)}</a></li>`).join('')}
          </ul>
          <p style="color: #999; font-size: 11px; margin: 8px 0 0;">Los enlaces expiran en 7 días; también están disponibles en el panel de administración.</p>`
      : '';

    // 1. Notificación a La Martillera
    await sendEmail(
      ADMIN_EMAILS,
      'La Martillera',
      `[Quiero vender] ${s.category} — ${s.assetType} — ${s.name}`,
      `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f4f4f8;">
        <div style="background: linear-gradient(135deg, #1e3a5f 0%, #4a1a6b 100%); padding: 32px; text-align: center; border-radius: 8px 8px 0 0;">
          <h1 style="color: #f0c040; font-size: 22px; font-weight: 700; margin: 0; letter-spacing: 2px;">LA MARTILLERA</h1>
          <p style="color: #c8a8e0; font-size: 12px; margin: 4px 0 0;">Nueva solicitud de venta</p>
        </div>
        <div style="background: #fff; padding: 40px;">
          <p style="color: #555; font-size: 14px; margin: 0 0 20px;">Una persona quiere vender un bien a través de La Martillera:</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #444;">
            <tr><td style="padding: 8px 0; font-weight: 700; color: #1e3a5f; width: 150px;">Categoría</td><td style="padding: 8px 0;">${s.category}</td></tr>
            <tr><td style="padding: 8px 0; font-weight: 700; color: #1e3a5f;">Tipo</td><td style="padding: 8px 0;">${s.assetType}</td></tr>
            ${s.location ? `<tr><td style="padding: 8px 0; font-weight: 700; color: #1e3a5f;">Ubicación</td><td style="padding: 8px 0;">${s.location}</td></tr>` : ''}
            ${s.price ? `<tr><td style="padding: 8px 0; font-weight: 700; color: #1e3a5f;">Valor esperado</td><td style="padding: 8px 0;">${escapeHtml(s.price)}</td></tr>` : ''}
          </table>
          <p style="font-weight: 700; color: #1e3a5f; margin: 20px 0 8px;">Descripción</p>
          <p style="color: #555; line-height: 1.7; margin: 0; white-space: pre-wrap;">${s.description}</p>
          ${attachmentsHtml}
          <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
          <p style="font-weight: 700; color: #1e3a5f; margin: 0 0 12px;">Datos de contacto</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #444;">
            <tr><td style="padding: 8px 0; font-weight: 700; color: #1e3a5f; width: 150px;">Nombre</td><td style="padding: 8px 0;">${s.name}</td></tr>
            <tr><td style="padding: 8px 0; font-weight: 700; color: #1e3a5f;">Email</td><td style="padding: 8px 0;"><a href="mailto:${s.email}" style="color: #4a1a6b;">${s.email}</a></td></tr>
            <tr><td style="padding: 8px 0; font-weight: 700; color: #1e3a5f;">Teléfono / WhatsApp</td><td style="padding: 8px 0;">${s.phone}</td></tr>
          </table>
          <div style="margin-top: 24px;">
            <a href="mailto:${s.email}" style="display: inline-block; background: linear-gradient(135deg, #1e3a5f 0%, #4a1a6b 100%); color: #fff; padding: 10px 24px; border-radius: 6px; font-weight: 700; text-decoration: none; font-size: 14px; margin-right: 8px;">Email a ${s.name}</a>
            <a href="https://wa.me/${phone.replace(/[^\d]/g, '')}" style="display: inline-block; background: #25D366; color: #fff; padding: 10px 24px; border-radius: 6px; font-weight: 700; text-decoration: none; font-size: 14px;">WhatsApp</a>
          </div>
        </div>
        <div style="background: #1e3a5f; padding: 16px; text-align: center; border-radius: 0 0 8px 8px;">
          <p style="color: #8aafd4; font-size: 11px; margin: 0;">La Martillera · Remates &amp; Subastas</p>
        </div>
      </div>
      `
    );

    // 2. Confirmación a la persona
    await sendEmail(
      email,
      name,
      'Recibimos tu solicitud de venta — La Martillera',
      `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f4f4f8;">
        <div style="background: linear-gradient(135deg, #1e3a5f 0%, #4a1a6b 100%); padding: 40px 32px; text-align: center; border-radius: 8px 8px 0 0;">
          <img src="https://lamartillera.vercel.app/logo.png" alt="La Martillera" style="height: 60px; margin-bottom: 12px;" onerror="this.style.display='none'" />
          <h1 style="color: #f0c040; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: 3px;">LA MARTILLERA</h1>
          <p style="color: #c8a8e0; font-size: 13px; margin: 6px 0 0; letter-spacing: 2px;">REMATES &amp; SUBASTAS</p>
        </div>
        <div style="background: #fff; padding: 48px 40px;">
          <h2 style="color: #1e3a5f; font-size: 20px; font-weight: 700; margin: 0 0 16px;">¡Gracias, ${s.name}!</h2>
          <p style="color: #555; font-size: 15px; line-height: 1.6; margin: 0 0 20px;">
            Recibimos tu solicitud para vender: <strong>${s.assetType}</strong> (${s.category}).
            Un ejecutivo de nuestro equipo se pondrá en contacto contigo a la brevedad para evaluar tu caso y, si corresponde, publicar tu bien en una subasta.
          </p>
          <div style="background: #f8f6ff; border-left: 4px solid #4a1a6b; padding: 16px 20px; border-radius: 0 8px 8px 0; margin: 24px 0;">
            <p style="color: #1e3a5f; font-size: 13px; font-weight: 700; margin: 0 0 8px;">Resumen de tu solicitud</p>
            <p style="color: #555; font-size: 14px; margin: 0; line-height: 1.7; white-space: pre-wrap;">${s.description}</p>
          </div>
          <p style="color: #888; font-size: 13px; line-height: 1.6; margin: 20px 0 0;">
            Si tienes alguna duda, escríbenos a
            <a href="mailto:contacto@lamartillera.cl" style="color: #4a1a6b;">contacto@lamartillera.cl</a>
          </p>
        </div>
        <div style="background: #1e3a5f; padding: 24px 32px; text-align: center; border-radius: 0 0 8px 8px;">
          <p style="color: #8aafd4; font-size: 12px; margin: 0; line-height: 1.6;">
            © ${year} La Martillera · Remates &amp; Subastas<br/>
            <a href="https://lamartillera.vercel.app" style="color: #c8a8e0; text-decoration: none;">lamartillera.vercel.app</a>
          </p>
        </div>
      </div>
      `
    );

    return json({ ok: true });
  } catch (err) {
    console.error(err);
    return json({ error: 'Error al enviar la solicitud de venta.' }, 500);
  }
});
