import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2, Car, CheckCircle, Loader2, Send, Handshake, PhoneCall, Gavel, ShieldCheck,
  Paperclip, X, FileText,
} from 'lucide-react';
import clsx from 'clsx';
import PrivacyConsentCheckbox from '../components/PrivacyConsentCheckbox';
import { REGIONS, CATEGORY_PROPERTY_TYPES } from '../utils/format';
import { getCurrentUser } from '../utils/userAuth';
import { PRIVACY_VERSION } from '../utils/privacy';
import {
  submitSaleRequest, uploadSaleAttachments, SaleCategory,
  SALE_MAX_FILES, SALE_MAX_FILE_MB, SALE_ACCEPTED_TYPES,
} from '../lib/saleRequestsApi';

const CATEGORIES: { id: SaleCategory; label: string; icon: React.ElementType }[] = [
  { id: 'Inmuebles', label: 'Inmueble', icon: Building2 },
  { id: 'Vehículos', label: 'Vehículo', icon: Car },
];

const STEPS = [
  { icon: Send, title: 'Cuéntanos qué vendes', text: 'Completa el formulario con los datos de tu inmueble o vehículo.' },
  { icon: PhoneCall, title: 'Te contactamos', text: 'Un ejecutivo revisa tu caso y se comunica contigo.' },
  { icon: Gavel, title: 'Publicamos tu subasta', text: 'Si corresponde, coordinamos y publicamos tu bien en La Martillera.' },
];

export default function SellPage() {
  const current = getCurrentUser();
  const [category, setCategory] = useState<SaleCategory>('Inmuebles');
  const [form, setForm] = useState({
    assetType: CATEGORY_PROPERTY_TYPES['Inmuebles'][0],
    region: '',
    commune: '',
    description: '',
    expectedPrice: '',
    currency: 'CLP' as 'CLP' | 'UF',
    name: current?.name ?? '',
    email: current?.email ?? '',
    phone: current?.phone ?? '',
    website: '', // honeypot
  });
  const [files, setFiles] = useState<File[]>([]);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const set = (f: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm(v => ({ ...v, [f]: e.target.value }));

  const pickCategory = (c: SaleCategory) => {
    setCategory(c);
    setForm(v => ({ ...v, assetType: CATEGORY_PROPERTY_TYPES[c][0] }));
  };

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    setError('');

    const invalidType = picked.find(f => !SALE_ACCEPTED_TYPES.includes(f.type));
    if (invalidType) { setError(`"${invalidType.name}" no es un formato permitido (JPG, PNG, WEBP o PDF).`); return; }
    const tooBig = picked.find(f => f.size > SALE_MAX_FILE_MB * 1024 * 1024);
    if (tooBig) { setError(`"${tooBig.name}" supera los ${SALE_MAX_FILE_MB} MB.`); return; }
    if (files.length + picked.length > SALE_MAX_FILES) { setError(`Puedes adjuntar hasta ${SALE_MAX_FILES} archivos.`); return; }

    setFiles(prev => [...prev, ...picked]);
  };

  const removeFile = (i: number) => setFiles(prev => prev.filter((_, idx) => idx !== i));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.phone.trim()) { setError('Ingresa un teléfono / WhatsApp para que podamos contactarte.'); return; }
    if (!consent) { setError('Debes autorizar el uso de tus datos personales para enviar la solicitud.'); return; }

    setLoading(true);
    try {
      const price = Number(form.expectedPrice.replace(/[^\d.]/g, ''));
      const attachments = await uploadSaleAttachments(files);
      await submitSaleRequest({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        category,
        assetType: form.assetType,
        region: form.region || undefined,
        commune: form.commune.trim() || undefined,
        description: form.description.trim(),
        expectedPrice: price > 0 ? price : undefined,
        currency: price > 0 ? form.currency : undefined,
        userId: current?.id,
        attachments,
        privacyAccepted: true,
        privacyVersion: PRIVACY_VERSION,
        website: form.website,
      });
      setSent(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Error al enviar solicitud de venta:', err);
      const detail = err instanceof Error ? err.message : '';
      setError(
        'No pudimos enviar tu solicitud. Intenta nuevamente o escríbenos a contacto@lamartillera.cl' +
        (detail ? ` (detalle: ${detail})` : ''),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero */}
      <div className="hero-gradient pt-28 pb-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 bg-white/10 text-white text-sm font-medium px-4 py-1.5 rounded-full mb-4">
            <Handshake className="w-4 h-4" /> Para vendedores
          </div>
          <h1 className="text-4xl lg:text-5xl font-black text-white mb-4">¿Quieres vender con nosotros?</h1>
          <p className="text-xl text-blue-100">
            Cuéntanos qué inmueble o vehículo quieres rematar y nuestro equipo se pondrá en contacto contigo.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        {/* Pasos */}
        <div className="grid sm:grid-cols-3 gap-5 mb-10">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="bg-white rounded-2xl p-6 shadow-sm">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-brand-purple-50 flex items-center justify-center">
                  <Icon className="w-5 h-5 text-brand-purple-500" />
                </div>
                <span className="text-xs font-bold text-brand-purple-500">PASO {i + 1}</span>
              </div>
              <h3 className="font-bold text-gray-900 mb-1">{title}</h3>
              <p className="text-sm text-gray-500">{text}</p>
            </div>
          ))}
        </div>

        <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
          {sent ? (
            <div className="text-center py-8">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-8 h-8 text-green-500" />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">¡Solicitud enviada!</h2>
              <p className="text-gray-500 text-sm mb-6">
                Te enviamos una confirmación a <strong>{form.email}</strong>. Un ejecutivo se pondrá en contacto contigo a la brevedad.
              </p>
              <Link to="/" className="btn-primary">Volver al inicio</Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Honeypot: invisible para personas */}
              <input
                type="text" tabIndex={-1} autoComplete="off" aria-hidden="true"
                value={form.website} onChange={set('website')}
                className="absolute -left-[9999px] w-0 h-0 opacity-0"
              />

              <div>
                <p className="label">¿Qué quieres vender? *</p>
                <div className="grid grid-cols-2 gap-3">
                  {CATEGORIES.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => pickCategory(id)}
                      className={clsx(
                        'flex items-center justify-center gap-2 py-4 rounded-xl border-2 font-semibold transition-colors',
                        category === id
                          ? 'border-brand-purple-500 bg-brand-purple-50 text-brand-purple-700'
                          : 'border-gray-200 text-gray-600 hover:border-gray-300'
                      )}
                    >
                      <Icon className="w-5 h-5" /> {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">Tipo *</label>
                  <select required value={form.assetType} onChange={set('assetType')} className="input-field">
                    {CATEGORY_PROPERTY_TYPES[category].map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Valor esperado <span className="text-gray-400 font-normal">(opcional)</span></label>
                  <div className="flex gap-2">
                    <input
                      type="number" min="0" value={form.expectedPrice} onChange={set('expectedPrice')}
                      placeholder="Ej: 85000000" className="input-field"
                    />
                    <select value={form.currency} onChange={set('currency')} className="input-field !w-24">
                      <option value="CLP">CLP</option>
                      <option value="UF">UF</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label">Región <span className="text-gray-400 font-normal">(opcional)</span></label>
                  <select value={form.region} onChange={set('region')} className="input-field">
                    <option value="">Seleccionar…</option>
                    {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Comuna <span className="text-gray-400 font-normal">(opcional)</span></label>
                  <input type="text" value={form.commune} onChange={set('commune')} placeholder="Ej: Providencia" className="input-field" />
                </div>
              </div>

              <div>
                <label className="label">Descripción *</label>
                <textarea
                  required rows={4} maxLength={3000} value={form.description} onChange={set('description')}
                  placeholder={category === 'Inmuebles'
                    ? 'Ej: Casa de 3 dormitorios, 120 m², con hipoteca vigente, desocupada…'
                    : 'Ej: Toyota Hilux 2019, 60.000 km, papeles al día, con prenda…'}
                  className="input-field resize-none"
                />
              </div>

              {/* Adjuntos */}
              <div>
                <label className="label">
                  Fotos o documentos <span className="text-gray-400 font-normal">(opcional)</span>
                </label>
                <label className="flex items-center justify-center gap-2 border-2 border-dashed border-gray-200 rounded-xl py-5 px-4 cursor-pointer text-sm text-gray-500 hover:border-brand-purple-300 hover:bg-brand-purple-50/40 transition-colors">
                  <Paperclip className="w-4 h-4" />
                  <span>Adjuntar archivos (JPG, PNG, WEBP o PDF · máx. {SALE_MAX_FILE_MB} MB c/u · hasta {SALE_MAX_FILES})</span>
                  <input
                    type="file" multiple className="hidden"
                    accept={SALE_ACCEPTED_TYPES.join(',')}
                    onChange={handleFiles}
                  />
                </label>
                {files.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {files.map((f, i) => (
                      <li key={`${f.name}-${i}`} className="flex items-center gap-3 bg-gray-50 rounded-lg px-3 py-2 text-sm">
                        {f.type.startsWith('image/') ? (
                          <img src={URL.createObjectURL(f)} alt="" className="w-9 h-9 rounded object-cover flex-shrink-0" />
                        ) : (
                          <FileText className="w-5 h-5 text-red-400 flex-shrink-0" />
                        )}
                        <span className="flex-1 truncate text-gray-700">{f.name}</span>
                        <span className="text-xs text-gray-400">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                        <button type="button" onClick={() => removeFile(i)} className="text-gray-400 hover:text-red-500" title="Quitar">
                          <X className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-gray-400 mt-2">
                  Sugerencias: fotos del bien, certificado de dominio, permiso de circulación, documentos de gravámenes.
                </p>
              </div>

              <hr className="border-gray-100" />

              <div>
                <h3 className="font-bold text-gray-900 mb-1">Tus datos de contacto</h3>
                {current && <p className="text-xs text-gray-400">Completados desde tu cuenta; puedes modificarlos.</p>}
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="label">Nombre completo *</label>
                  <input type="text" required value={form.name} onChange={set('name')} className="input-field" />
                </div>
                <div>
                  <label className="label">Email *</label>
                  <input type="email" required value={form.email} onChange={set('email')} placeholder="tu@email.com" className="input-field" />
                </div>
                <div>
                  <label className="label">Teléfono / WhatsApp *</label>
                  <input type="tel" required value={form.phone} onChange={set('phone')} placeholder="+56 9 1234 5678" className="input-field" />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
                <PrivacyConsentCheckbox checked={consent} onChange={setConsent} id="privacy-sell" />
              </div>

              {error && <p className="text-red-500 text-sm bg-red-50 rounded-xl px-4 py-2.5">{error}</p>}

              <button
                type="submit" disabled={loading}
                className="w-full py-3.5 bg-gradient-to-r from-brand-blue-500 to-brand-purple-500 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-70 flex items-center justify-center gap-2"
              >
                {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> {files.length ? 'Subiendo archivos y enviando...' : 'Enviando...'}</> : <><Send className="w-4 h-4" /> Enviar solicitud</>}
              </button>

              <p className="flex items-center justify-center gap-1.5 text-xs text-gray-400">
                <ShieldCheck className="w-3.5 h-3.5" /> No necesitas crear una cuenta para enviar tu solicitud.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
