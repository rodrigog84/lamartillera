import { useEffect, useState } from 'react';
import {
  AlertCircle, Building2, Car, Handshake, Loader2, Mail, MapPin, Paperclip, Phone, RefreshCw, Save, Search,
} from 'lucide-react';
import clsx from 'clsx';
import {
  fetchAllSaleRequests,
  getSaleAttachmentUrls,
  updateSaleRequest,
  SaleRequest,
  SaleRequestStatus,
  SALE_STATUS_LABEL,
  SALE_STATUS_STYLE,
} from '../lib/saleRequestsApi';

export default function AdminSaleRequestsTab() {
  const [items, setItems] = useState<SaleRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<SaleRequestStatus | 'todos'>('todos');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [links, setLinks] = useState<Record<string, { name: string; url: string }[]>>({});

  const handleShowFiles = async (r: SaleRequest) => {
    setUpdatingId(r.id);
    try {
      const urls = await getSaleAttachmentUrls(r.attachments);
      setLinks(prev => ({ ...prev, [r.id]: urls }));
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setUpdatingId(null);
    }
  };

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAllSaleRequests();
      setItems(data);
      setNotes(Object.fromEntries(data.map(d => [d.id, d.adminNotes ?? ''])));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = items.filter(i => {
    if (filter !== 'todos' && i.status !== filter) return false;
    const q = search.toLowerCase();
    return (
      i.name.toLowerCase().includes(q) ||
      i.email.toLowerCase().includes(q) ||
      i.phone.toLowerCase().includes(q) ||
      i.assetType.toLowerCase().includes(q) ||
      i.description.toLowerCase().includes(q) ||
      (i.commune ?? '').toLowerCase().includes(q)
    );
  });

  const handleStatus = async (id: string, status: SaleRequestStatus) => {
    setUpdatingId(id);
    try {
      await updateSaleRequest(id, { status });
      setItems(prev => prev.map(i => (i.id === id ? { ...i, status } : i)));
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveNotes = async (id: string) => {
    setUpdatingId(id);
    try {
      await updateSaleRequest(id, { adminNotes: notes[id] ?? '' });
      setItems(prev => prev.map(i => (i.id === id ? { ...i, adminNotes: notes[id] ?? '' } : i)));
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-brand-purple-400" />
      </div>
    );
  }

  const newCount = items.filter(i => i.status === 'nuevo').length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Solicitudes de venta</h2>
          <p className="text-sm text-gray-500">
            {items.length} solicitud{items.length !== 1 ? 'es' : ''} · {newCount} nueva{newCount !== 1 ? 's' : ''}
          </p>
        </div>
        <button onClick={load} className="p-2.5 border border-gray-200 rounded-xl text-gray-500 hover:bg-gray-50 transition-colors" title="Actualizar">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar por nombre, email, tipo, comuna…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-purple-400"
          />
        </div>
        <select
          value={filter}
          onChange={e => setFilter(e.target.value as SaleRequestStatus | 'todos')}
          className="px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm"
        >
          <option value="todos">Todos los estados</option>
          {(Object.keys(SALE_STATUS_LABEL) as SaleRequestStatus[]).map(s => (
            <option key={s} value={s}>{SALE_STATUS_LABEL[s]}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl px-5 py-4 mb-6 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />{error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm text-center py-16">
          <Handshake className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-400">No hay solicitudes de venta{search || filter !== 'todos' ? ' con ese filtro' : ' todavía'}.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map(r => {
            const Icon = r.category === 'Inmuebles' ? Building2 : Car;
            const location = [r.commune, r.region].filter(Boolean).join(', ');
            return (
              <div key={r.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 grid lg:grid-cols-[1.4fr_1fr_auto] gap-5 items-start">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Icon className="w-4 h-4 text-brand-purple-500" />
                    <span className="text-xs font-semibold text-brand-purple-600">{r.category} · {r.assetType}</span>
                  </div>
                  {location && (
                    <p className="flex items-center gap-1.5 text-sm text-gray-500 mb-1">
                      <MapPin className="w-3.5 h-3.5 text-gray-400" />{location}
                    </p>
                  )}
                  {r.expectedPrice && (
                    <p className="text-sm font-semibold text-gray-800 mb-2">
                      Valor esperado: {r.expectedPrice.toLocaleString('es-CL')} {r.currency}
                    </p>
                  )}
                  <p className="text-sm text-gray-600 bg-gray-50 rounded-lg px-3 py-2 whitespace-pre-wrap">{r.description}</p>
                  {r.attachments.length > 0 && (
                    <div className="mt-3">
                      {links[r.id] ? (
                        <div className="flex flex-wrap gap-2">
                          {links[r.id].map(l => (
                            <a
                              key={l.url} href={l.url} target="_blank" rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-purple-600 bg-brand-purple-50 hover:bg-brand-purple-100 rounded-lg px-2.5 py-1.5 transition-colors"
                            >
                              <Paperclip className="w-3 h-3" />{l.name}
                            </a>
                          ))}
                        </div>
                      ) : (
                        <button
                          onClick={() => handleShowFiles(r)}
                          disabled={updatingId === r.id}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-purple-600 hover:underline"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          {updatingId === r.id ? 'Cargando…' : `Ver archivos adjuntos (${r.attachments.length})`}
                        </button>
                      )}
                    </div>
                  )}
                  <p className="text-xs text-gray-400 mt-2">Recibida: {new Date(r.createdAt).toLocaleString('es-CL')}</p>
                </div>

                <div>
                  <p className="font-semibold text-gray-900">{r.name}</p>
                  <div className="mt-1.5 space-y-1 text-sm text-gray-600">
                    <p className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-gray-400" />
                      <a href={`mailto:${r.email}`} className="hover:text-brand-purple-600 break-all">{r.email}</a>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-gray-400" />
                      <a href={`https://wa.me/${r.phone.replace(/[^\d]/g, '')}`} target="_blank" rel="noopener noreferrer" className="hover:text-green-600">
                        {r.phone}
                      </a>
                    </p>
                  </div>
                  <div className="mt-3">
                    <textarea
                      rows={2}
                      value={notes[r.id] ?? ''}
                      onChange={e => setNotes(n => ({ ...n, [r.id]: e.target.value }))}
                      placeholder="Notas internas…"
                      className="w-full text-xs border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-brand-purple-300"
                    />
                    {(notes[r.id] ?? '') !== (r.adminNotes ?? '') && (
                      <button
                        onClick={() => handleSaveNotes(r.id)}
                        disabled={updatingId === r.id}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-purple-600 hover:underline"
                      >
                        <Save className="w-3 h-3" /> Guardar notas
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-stretch gap-2 min-w-[150px]">
                  <span className={clsx('badge text-xs justify-center', SALE_STATUS_STYLE[r.status])}>
                    {SALE_STATUS_LABEL[r.status]}
                  </span>
                  <select
                    className="input text-xs py-2"
                    value={r.status}
                    disabled={updatingId === r.id}
                    onChange={e => handleStatus(r.id, e.target.value as SaleRequestStatus)}
                  >
                    {(Object.keys(SALE_STATUS_LABEL) as SaleRequestStatus[]).map(s => (
                      <option key={s} value={s}>{SALE_STATUS_LABEL[s]}</option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
