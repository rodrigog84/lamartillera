import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Edit2, Trash2, X, Save, LogOut, Search,
  LayoutGrid, Upload, Loader2, AlertCircle, RefreshCw,
  Users, ShieldCheck, ShieldOff, Calendar, Clock, Mail, Phone, Heart, Handshake, Scale, CreditCard,
} from 'lucide-react';
import AdminSaleRequestsTab from '../components/AdminSaleRequestsTab';
import AdminLiquidatorsTab from '../components/AdminLiquidatorsTab';
import AdminPaymentsTab from '../components/AdminPaymentsTab';
import { fetchLiquidators, SystemUser } from '../lib/liquidatorsApi';
import { useAuctions } from '../hooks/useAuctions';
import { createAuction, updateAuction, deleteAuction } from '../lib/auctionsApi';
import { uploadFile } from '../lib/storageApi';
import { supabase } from '../lib/supabase';
import { Auction, AuctionCategory, AuctionOrigin, AuctionStatus, AuctionVisit, Currency, PropertyType, VisitModality } from '../types';
import { REGIONS, AUCTION_CATEGORIES, CATEGORY_PROPERTY_TYPES, formatDate } from '../utils/format';
import {
  fetchAllVisitRequests,
  updateVisitRequestStatus,
  VisitRequest,
  VisitRequestStatus,
} from '../lib/visitRequestsApi';
import {
  countByAuction,
  FavoriteInterest,
  fetchFavoriteInterests,
} from '../lib/favoritesAdminApi';

const AUCTION_ORIGINS: AuctionOrigin[] = ['Privado', 'Judicial', 'Liquidación Concursal'];
import clsx from 'clsx';

type FormData = Omit<Auction, 'id' | 'createdAt'>;

const VISIT_STATUS_LABEL: Record<VisitRequestStatus, string> = {
  pendiente: 'Pendiente',
  contactado: 'Contactado',
  confirmada: 'Confirmada',
  cancelada: 'Cancelada',
};

const VISIT_STATUS_STYLE: Record<VisitRequestStatus, string> = {
  pendiente: 'bg-amber-100 text-amber-700',
  contactado: 'bg-blue-100 text-blue-700',
  confirmada: 'bg-green-100 text-green-700',
  cancelada: 'bg-gray-100 text-gray-600',
};

const EMPTY_FORM: FormData = {
  title: '',
  lotNumber: '',
  address: '',
  commune: '',
  region: '',
  category: 'Inmuebles',
  propertyType: 'Casa',
  status: 'Disponible',
  minPrice: 0,
  currency: 'UF',
  guarantee: 0,
  auctionDate: '',
  images: [],
  description: '',
  surface: 0,
  bedrooms: undefined,
  bathrooms: undefined,
  parkingSpaces: undefined,
  occupation: 'Desocupada',
  origin: 'Privado',
  featured: false,
  externalRegistrationUrl: '',
  visits: [],
  documents: {},
  liquidatorId: undefined,
  liquidatorName: undefined,
};

type Tab = 'subastas' | 'interes' | 'visitas' | 'ventas' | 'pagos' | 'liquidadores' | 'administradores';

export default function AdminPage() {
  const navigate = useNavigate();
  const [liquidators, setLiquidators] = useState<SystemUser[]>([]);
  const { auctions, loading, error, reload } = useAuctions();
  const [activeTab, setActiveTab] = useState<Tab>('subastas');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [favoriteInterests, setFavoriteInterests] = useState<FavoriteInterest[]>([]);
  const [interestAuctionId, setInterestAuctionId] = useState<string | null>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchFavoriteInterests()
      .then(setFavoriteInterests)
      .catch(() => setFavoriteInterests([]));
  }, [auctions]);

  useEffect(() => {
    fetchLiquidators()
      .then(setLiquidators)
      .catch(() => setLiquidators([]));
  }, [showForm, activeTab]);

  const filtered = auctions.filter(a =>
    a.title.toLowerCase().includes(search.toLowerCase()) ||
    a.commune.toLowerCase().includes(search.toLowerCase()) ||
    (a.lotNumber ?? '').toLowerCase().includes(search.toLowerCase())
  );
  const favoriteInterestCounts = countByAuction(favoriteInterests);

  const openNew = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setSaveError('');
    setShowForm(true);
  };

  const openEdit = (a: Auction) => {
    setForm({
      title: a.title,
      lotNumber: a.lotNumber ?? '',
      address: a.address,
      commune: a.commune,
      region: a.region,
      category: a.category ?? 'Inmuebles',
      propertyType: a.propertyType,
      status: a.status,
      minPrice: a.minPrice,
      currency: a.currency,
      guarantee: a.guarantee,
      auctionDate: a.auctionDate,
      images: [...a.images],
      description: a.description,
      surface: a.surface,
      bedrooms: a.bedrooms,
      bathrooms: a.bathrooms,
      parkingSpaces: a.parkingSpaces,
      occupation: a.occupation,
      origin: a.origin ?? 'Privado',
      featured: a.featured,
      externalRegistrationUrl: a.externalRegistrationUrl,
      visits: (a.visits ?? []).map(v => ({ ...v })),
      documents: { ...a.documents },
      liquidatorId: a.liquidatorId,
      liquidatorName: a.liquidatorName,
    });
    setEditingId(a.id);
    setSaveError('');
    setShowForm(true);
  };

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`¿Eliminar "${title}"? Esta acción no se puede deshacer.`)) return;
    try {
      await deleteAuction(id);
      reload();
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    if (form.origin === 'Liquidación Concursal' && !form.liquidatorId) {
      setSaveError('Los remates de Liquidación Concursal deben tener un liquidador asociado.');
      return;
    }
    setSaving(true);
    try {
      const payload: FormData = {
        ...form,
        liquidatorId: form.origin === 'Liquidación Concursal' ? form.liquidatorId : undefined,
        liquidatorName: form.origin === 'Liquidación Concursal' ? form.liquidatorName : undefined,
      };
      if (editingId) {
        await updateAuction(editingId, payload);
      } else {
        await createAuction(payload);
      }
      reload();
      setShowForm(false);
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  const setField = <K extends keyof FormData>(key: K, value: FormData[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const handleCategoryChange = (cat: AuctionCategory) => {
    const types = CATEGORY_PROPERTY_TYPES[cat];
    setForm(prev => ({ ...prev, category: cat, propertyType: types[0] as PropertyType }));
  };

  // ── File uploads ──
  const uploadImg = async (file: File) => {
    const tempId = editingId ?? 'new-' + Date.now();
    setUploading(p => ({ ...p, img: true }));
    try {
      const url = await uploadFile(file, 'images', tempId);
      setField('images', [...form.images, url]);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setUploading(p => ({ ...p, img: false }));
    }
  };

  const uploadDoc = async (docKey: keyof NonNullable<FormData['documents']>, file: File) => {
    const tempId = editingId ?? 'new-' + Date.now();
    setUploading(p => ({ ...p, [docKey]: true }));
    try {
      const url = await uploadFile(file, 'docs', tempId);
      setForm(prev => ({ ...prev, documents: { ...prev.documents, [docKey]: url } }));
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setUploading(p => ({ ...p, [docKey]: false }));
    }
  };

  const removeImage = (idx: number) =>
    setField('images', form.images.filter((_, i) => i !== idx));

  const availableTypes = CATEGORY_PROPERTY_TYPES[form.category ?? 'Inmuebles'];

  const addVisit = () => {
    const visit: AuctionVisit = { date: '', time: '10:00', modality: 'Presencial' };
    setField('visits', [...form.visits, visit]);
  };

  const updateVisit = (index: number, patch: Partial<AuctionVisit>) => {
    setField('visits', form.visits.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  };

  const removeVisit = (index: number) => {
    setField('visits', form.visits.filter((_, i) => i !== index));
  };

  const DOC_FIELDS: { key: keyof NonNullable<FormData['documents']>; label: string }[] = [
    { key: 'basesGenerales',   label: 'Bases Generales' },
    { key: 'basesEspecificas', label: 'Bases Específicas' },
    { key: 'cdv',              label: 'CDV' },
    { key: 'cav',              label: 'CAV' },
    { key: 'gravamenes',       label: 'Gravámenes' },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Topbar */}
      <div className="hero-gradient px-4 sm:px-6 lg:px-8 pt-6 pb-0">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h1 className="text-3xl font-black text-white">Panel de Administración</h1>
              <p className="text-blue-200 text-sm mt-0.5">{auctions.length} subasta{auctions.length !== 1 ? 's' : ''} en total</p>
            </div>
            <div className="flex items-center gap-3">
              {activeTab === 'subastas' && (
                <>
                  <button onClick={reload} title="Actualizar" className="p-2.5 bg-white/20 hover:bg-white/30 text-white rounded-xl transition-colors">
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button onClick={openNew} className="flex items-center gap-2 px-5 py-2.5 bg-white text-brand-purple-600 font-bold rounded-xl hover:bg-blue-50 transition-colors shadow-lg">
                    <Plus className="w-5 h-5" /> Nueva subasta
                  </button>
                </>
              )}
              <button onClick={handleLogout} className="flex items-center gap-2 px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white font-medium rounded-xl transition-colors text-sm">
                <LogOut className="w-4 h-4" /> Salir
              </button>
            </div>
          </div>
          {/* Tabs */}
          <div className="flex gap-1 overflow-x-auto">
            {([
              { id: 'subastas', label: 'Subastas', icon: LayoutGrid },
              { id: 'interes', label: 'Interés', icon: Heart },
              { id: 'visitas', label: 'Visitas', icon: Calendar },
              { id: 'ventas', label: 'Quiero vender', icon: Handshake },
              { id: 'pagos', label: 'Pagos', icon: CreditCard },
              { id: 'liquidadores', label: 'Liquidadores', icon: Scale },
              { id: 'administradores', label: 'Administradores', icon: Users },
            ] as { id: Tab; label: string; icon: React.ElementType }[]).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={clsx(
                  'flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-t-xl transition-colors whitespace-nowrap',
                  activeTab === id
                    ? 'bg-gray-50 text-brand-purple-700'
                    : 'text-blue-200 hover:text-white hover:bg-white/10'
                )}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* ── Tab: Subastas ── */}
        {activeTab === 'subastas' && (<>
          <div className="relative max-w-md mb-6">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            <input type="text" placeholder="Buscar subasta…" value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-purple-400" />
          </div>

          {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl px-5 py-4 mb-6 text-sm flex items-center gap-2"><AlertCircle className="w-4 h-4 flex-shrink-0" />{error}</div>}

          {loading ? (
            <div className="flex items-center justify-center py-24">
              <Loader2 className="w-8 h-8 animate-spin text-brand-purple-400" />
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
              {filtered.length === 0 ? (
                <div className="text-center py-16">
                  <LayoutGrid className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-400">No hay subastas. ¡Crea la primera!</p>
                </div>
              ) : (
                <table className="w-full text-sm table-fixed">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        <th className="w-14 px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Lote</th>
                        <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Subasta</th>
                        <th className="w-[7.5rem] px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Estado</th>
                        <th className="w-20 px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Interés</th>
                        <th className="w-28 px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Precio</th>
                        <th className="w-28 px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Fecha</th>
                        <th className="w-24 px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {filtered.map(a => {
                        const interestCount = favoriteInterestCounts[a.id] ?? 0;
                        const origin = a.origin ?? 'Privado';
                        return (
                        <tr key={a.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-3 py-3 align-top">
                            <span className="font-mono text-sm font-semibold text-brand-purple-700">{a.lotNumber || '—'}</span>
                          </td>
                          <td className="px-3 py-3 align-top min-w-0">
                            <p className="font-semibold text-gray-900 truncate" title={a.title}>{a.title}</p>
                            <p className="text-xs text-gray-400 mt-0.5 truncate">{a.commune}, {a.region.split(' - ')[1] ?? a.region}</p>
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              <span className="px-2 py-0.5 bg-brand-blue-50 text-brand-blue-700 text-[11px] font-medium rounded-full">
                                {a.category ?? 'Inmuebles'}
                              </span>
                              <span
                                title={origin}
                                className={clsx(
                                  'px-2 py-0.5 rounded-full text-[11px] font-medium',
                                  origin === 'Judicial' ? 'bg-amber-100 text-amber-800' :
                                  origin === 'Liquidación Concursal' ? 'bg-red-100 text-red-700' :
                                  'bg-gray-100 text-gray-600'
                                )}
                              >
                                {origin === 'Liquidación Concursal' ? 'Liq. Concursal' : origin}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top">
                            <span className={clsx('px-2 py-1 rounded-full text-xs font-medium', a.status === 'Disponible' ? 'bg-green-100 text-green-700' : a.status === 'Adjudicada' ? 'bg-gray-100 text-gray-600' : 'bg-amber-100 text-amber-700')}>
                              {a.status}
                            </span>
                          </td>
                          <td className="px-3 py-3 align-top">
                            <button
                              type="button"
                              onClick={() => interestCount > 0 && setInterestAuctionId(a.id)}
                              disabled={interestCount === 0}
                              className={clsx(
                                'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors',
                                interestCount > 0
                                  ? 'bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer'
                                  : 'bg-gray-50 text-gray-400 cursor-default'
                              )}
                              title={interestCount > 0 ? 'Ver interesados' : 'Sin interesados'}
                            >
                              <Heart className={clsx('w-3.5 h-3.5', interestCount > 0 && 'fill-current')} />
                              {interestCount}
                            </button>
                          </td>
                          <td className="px-3 py-3 align-top font-semibold text-brand-purple-600 whitespace-nowrap text-xs sm:text-sm">
                            {a.minPrice.toLocaleString('es-CL')} {a.currency}
                          </td>
                          <td className="px-3 py-3 align-top text-gray-500 text-xs sm:text-sm whitespace-nowrap">{a.auctionDate}</td>
                          <td className="px-3 py-3 align-top">
                            <div className="flex items-center gap-1">
                              <button onClick={() => openEdit(a)} className="p-2 text-gray-500 hover:text-brand-blue-600 hover:bg-brand-blue-50 rounded-lg transition-colors"><Edit2 className="w-4 h-4" /></button>
                              <button onClick={() => handleDelete(a.id, a.title)} className="p-2 text-gray-500 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"><Trash2 className="w-4 h-4" /></button>
                            </div>
                          </td>
                        </tr>
                      );})}
                    </tbody>
                  </table>
              )}
            </div>
          )}
        </>)}

        {/* ── Tab: Interés (favoritos) ── */}
        {activeTab === 'interes' && (
          <AdminInterestTab
            interests={favoriteInterests}
            onRefresh={() => fetchFavoriteInterests().then(setFavoriteInterests).catch(() => setFavoriteInterests([]))}
            onOpenAuction={id => setInterestAuctionId(id)}
          />
        )}

        {/* ── Tab: Visitas ── */}
        {activeTab === 'visitas' && <AdminVisitsTab />}
        {activeTab === 'ventas' && <AdminSaleRequestsTab />}
        {activeTab === 'pagos' && <AdminPaymentsTab />}
        {activeTab === 'liquidadores' && <AdminLiquidatorsTab />}

        {/* ── Tab: Administradores ── */}
        {activeTab === 'administradores' && <AdminUsersTab />}

      </div>

      {interestAuctionId && (
        <InterestDetailModal
          auctionId={interestAuctionId}
          interests={favoriteInterests.filter(i => i.auctionId === interestAuctionId)}
          onClose={() => setInterestAuctionId(null)}
        />
      )}

      {/* ── Form modal ── */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-start justify-center z-50 overflow-y-auto p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl my-8">
            <div className="flex items-center justify-between px-8 py-6 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900">{editingId ? 'Editar subasta' : 'Nueva subasta'}</h2>
              <button onClick={() => setShowForm(false)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors"><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleSubmit} className="px-8 py-6 space-y-6">
              {saveError && <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm"><AlertCircle className="w-4 h-4" />{saveError}</div>}

              {/* Basic */}
              <div>
                <h3 className="section-title">Información básica</h3>
                <div className="grid gap-4">
                  <div className="grid sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="label">Título *</label>
                      <input className="input" value={form.title} onChange={e => setField('title', e.target.value)} required />
                    </div>
                    <div>
                      <label className="label">Número de Lote *</label>
                      <input className="input" value={form.lotNumber} onChange={e => setField('lotNumber', e.target.value)} required placeholder="Ej: 001" />
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="label">Categoría *</label>
                      <select className="input" value={form.category} onChange={e => handleCategoryChange(e.target.value as AuctionCategory)}>
                        {AUCTION_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="label">Tipo de bien *</label>
                      <select className="input" value={form.propertyType} onChange={e => setField('propertyType', e.target.value as PropertyType)}>
                        {availableTypes.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="label">Descripción</label>
                    <textarea className="input min-h-[100px] resize-y" value={form.description} onChange={e => setField('description', e.target.value)} />
                  </div>
                </div>
              </div>

              {/* Location */}
              <div>
                <h3 className="section-title">Ubicación</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="label">Dirección *</label>
                    <input className="input" value={form.address} onChange={e => setField('address', e.target.value)} required />
                  </div>
                  <div>
                    <label className="label">Comuna *</label>
                    <input className="input" value={form.commune} onChange={e => setField('commune', e.target.value)} required />
                  </div>
                  <div>
                    <label className="label">Región *</label>
                    <select className="input" value={form.region} onChange={e => setField('region', e.target.value)} required>
                      <option value="">Seleccionar…</option>
                      {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* Auction details */}
              <div>
                <h3 className="section-title">Detalles del remate</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="label">Precio mínimo *</label>
                    <input type="number" className="input" value={form.minPrice || ''} onChange={e => setField('minPrice', +e.target.value)} required min={0} />
                  </div>
                  <div>
                    <label className="label">Moneda *</label>
                    <select className="input" value={form.currency} onChange={e => setField('currency', e.target.value as Currency)}>
                      <option value="UF">UF</option>
                      <option value="CLP">CLP</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Garantía</label>
                    <input type="number" className="input" value={form.guarantee || ''} onChange={e => setField('guarantee', +e.target.value)} min={0} />
                  </div>
                  <div>
                    <label className="label">Fecha remate *</label>
                    <input type="date" className="input" value={form.auctionDate} onChange={e => setField('auctionDate', e.target.value)} required />
                  </div>
                  <div>
                    <label className="label">Estado *</label>
                    <select className="input" value={form.status} onChange={e => setField('status', e.target.value as AuctionStatus)}>
                      {(['Disponible', 'Próximamente', 'Adjudicada'] as AuctionStatus[]).map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Ocupación</label>
                    <select className="input" value={form.occupation} onChange={e => setField('occupation', e.target.value as FormData['occupation'])}>
                      {['Desocupada', 'Ocupada', 'Arrendada'].map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Origen del remate</label>
                    <select
                      className="input"
                      value={form.origin}
                      onChange={e => {
                        const origin = e.target.value as AuctionOrigin;
                        setForm(prev => ({
                          ...prev,
                          origin,
                          ...(origin !== 'Liquidación Concursal'
                            ? { liquidatorId: undefined, liquidatorName: undefined }
                            : {}),
                        }));
                      }}
                    >
                      {AUCTION_ORIGINS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  {form.origin === 'Liquidación Concursal' && (
                    <div className="sm:col-span-2">
                      <label className="label">Liquidador *</label>
                      {liquidators.length === 0 ? (
                        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                          No hay liquidadores registrados. Agrégalos en la pestaña <strong>Liquidadores</strong> antes de publicar este remate.
                        </p>
                      ) : (
                        <select
                          className="input"
                          required
                          value={form.liquidatorId ?? ''}
                          onChange={e => {
                            const id = e.target.value;
                            const liq = liquidators.find(l => l.id === id);
                            setForm(prev => ({
                              ...prev,
                              liquidatorId: id || undefined,
                              liquidatorName: liq?.name,
                            }));
                          }}
                        >
                          <option value="">Seleccionar liquidador…</option>
                          {liquidators.map(l => (
                            <option key={l.id} value={l.id}>{l.name} — {l.email}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Visits */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="section-title mb-0">Visitas al bien</h3>
                  <button type="button" onClick={addVisit}
                    className="flex items-center gap-1.5 text-sm font-medium text-brand-purple-600 hover:text-brand-purple-700 px-3 py-1.5 rounded-lg hover:bg-brand-purple-50 transition-colors">
                    <Plus className="w-4 h-4" /> Agregar visita
                  </button>
                </div>
                {form.visits.length === 0 ? (
                  <p className="text-sm text-gray-400 bg-gray-50 rounded-xl px-4 py-3">
                    Sin visitas programadas. Puedes agregar una o varias con fecha, hora y modalidad.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {form.visits.map((visit, idx) => (
                      <div key={idx} className="grid sm:grid-cols-[1fr_1fr_1fr_auto] gap-3 items-end p-3 border border-gray-200 rounded-xl bg-gray-50/50">
                        <div>
                          <label className="label">Fecha *</label>
                          <input type="date" className="input" required value={visit.date}
                            onChange={e => updateVisit(idx, { date: e.target.value })} />
                        </div>
                        <div>
                          <label className="label">Hora *</label>
                          <input type="time" className="input" required value={visit.time}
                            onChange={e => updateVisit(idx, { time: e.target.value })} />
                        </div>
                        <div>
                          <label className="label">Modalidad *</label>
                          <select className="input" value={visit.modality}
                            onChange={e => updateVisit(idx, { modality: e.target.value as VisitModality })}>
                            <option value="Presencial">Presencial</option>
                            <option value="Virtual">Virtual</option>
                          </select>
                        </div>
                        <button type="button" onClick={() => removeVisit(idx)}
                          className="p-2.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors mb-0.5"
                          title="Quitar visita">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Characteristics */}
              <div>
                <h3 className="section-title">Características</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="label">Superficie m²</label>
                    <input type="number" className="input" value={form.surface || ''} onChange={e => setField('surface', +e.target.value)} min={0} />
                  </div>
                  <div>
                    <label className="label">Dormitorios</label>
                    <input type="number" className="input" value={form.bedrooms ?? ''} onChange={e => setField('bedrooms', e.target.value ? +e.target.value : undefined)} min={0} />
                  </div>
                  <div>
                    <label className="label">Baños</label>
                    <input type="number" className="input" value={form.bathrooms ?? ''} onChange={e => setField('bathrooms', e.target.value ? +e.target.value : undefined)} min={0} />
                  </div>
                  <div>
                    <label className="label">Estac.</label>
                    <input type="number" className="input" value={form.parkingSpaces ?? ''} onChange={e => setField('parkingSpaces', e.target.value ? +e.target.value : undefined)} min={0} />
                  </div>
                </div>
              </div>

              {/* Images */}
              <div>
                <h3 className="section-title">Imágenes</h3>
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input ref={imgInputRef} type="file" accept="image/*" className="hidden"
                      onChange={e => { const f = e.target.files?.[0]; if (f) uploadImg(f); e.target.value = ''; }} />
                    <button type="button" onClick={() => imgInputRef.current?.click()}
                      disabled={uploading.img}
                      className="flex items-center gap-2 px-4 py-2.5 border border-dashed border-brand-purple-300 text-brand-purple-600 rounded-xl hover:bg-brand-purple-50 transition-colors text-sm font-medium disabled:opacity-50">
                      {uploading.img ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      {uploading.img ? 'Subiendo…' : 'Subir imagen'}
                    </button>
                    <input type="text" className="input flex-1 text-sm" placeholder="… o pegar URL de imagen"
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const v = (e.target as HTMLInputElement).value.trim(); if (v) { setField('images', [...form.images, v]); (e.target as HTMLInputElement).value = ''; } } }} />
                  </div>
                  {form.images.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {form.images.map((img, i) => (
                        <div key={i} className="relative group">
                          <img src={img} alt="" className="w-20 h-16 object-cover rounded-xl border border-gray-200" />
                          <button type="button" onClick={() => removeImage(i)} className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Docs */}
              <div>
                <h3 className="section-title">Documentación legal (PDF)</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {DOC_FIELDS.map(({ key, label }) => (
                    <div key={key}>
                      <label className="label">{label}</label>
                      <div className="flex gap-2">
                        <input type="text" className="input flex-1 text-sm" placeholder="URL del PDF…"
                          value={form.documents?.[key] ?? ''}
                          onChange={e => setForm(prev => ({ ...prev, documents: { ...prev.documents, [key]: e.target.value } }))} />
                        <DocUploadButton
                          uploading={!!uploading[key]}
                          onChange={f => uploadDoc(key, f)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Registration URL */}
              <div>
                <h3 className="section-title">Enlace externo</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="label">URL de inscripción</label>
                    <input type="url" className="input" value={form.externalRegistrationUrl} onChange={e => setField('externalRegistrationUrl', e.target.value)} placeholder="https://…" />
                  </div>
                  <div className="flex items-center gap-3">
                    <input type="checkbox" id="featured" checked={form.featured} onChange={e => setField('featured', e.target.checked)} className="w-4 h-4 accent-brand-purple-500" />
                    <label htmlFor="featured" className="text-sm font-medium text-gray-700 cursor-pointer">Marcar como destacada en el home</label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button type="button" onClick={() => setShowForm(false)} className="btn-outline">Cancelar</button>
                <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {saving ? 'Guardando…' : (editingId ? 'Guardar cambios' : 'Crear subasta')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Admin Interest Tab (favoritos) ───────────────────────────────────────────
function AdminInterestTab({
  interests,
  onRefresh,
  onOpenAuction,
}: {
  interests: FavoriteInterest[];
  onRefresh: () => void;
  onOpenAuction: (auctionId: string) => void;
}) {
  const [search, setSearch] = useState('');
  const counts = countByAuction(interests);

  const filtered = interests.filter(i => {
    const q = search.toLowerCase();
    return (
      i.auctionTitle.toLowerCase().includes(q) ||
      i.name.toLowerCase().includes(q) ||
      i.email.toLowerCase().includes(q) ||
      (i.phone ?? '').toLowerCase().includes(q) ||
      i.lotNumber.toLowerCase().includes(q)
    );
  });

  const grouped = filtered.reduce<Record<string, FavoriteInterest[]>>((acc, item) => {
    (acc[item.auctionId] ??= []).push(item);
    return acc;
  }, {});

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Interés en remates</h2>
          <p className="text-sm text-gray-500">
            {Object.keys(counts).length} remate{Object.keys(counts).length !== 1 ? 's' : ''} con favoritos · {interests.length} interesado{interests.length !== 1 ? 's' : ''}
          </p>
        </div>
        <button onClick={onRefresh} className="p-2.5 border border-gray-200 rounded-xl text-gray-500 hover:bg-gray-50 transition-colors" title="Actualizar">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="relative max-w-md mb-6">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <input
          type="text"
          placeholder="Buscar por remate, nombre o email…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-purple-400"
        />
      </div>

      {Object.keys(grouped).length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm text-center py-16">
          <Heart className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-400">Nadie ha marcado favoritos todavía{search ? ' con ese filtro' : ''}.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {Object.entries(grouped).map(([auctionId, people]) => {
            const first = people[0];
            return (
              <div key={auctionId} className="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100">
                <div className="px-5 py-4 border-b border-gray-100 bg-gray-50 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    {first.lotNumber && (
                      <p className="text-xs font-semibold text-brand-purple-600">Lote {first.lotNumber}</p>
                    )}
                    <h3 className="font-bold text-gray-900">{first.auctionTitle}</h3>
                    <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
                      <Heart className="w-3.5 h-3.5 text-red-500 fill-red-500" />
                      {people.length} interesado{people.length !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenAuction(auctionId)}
                    className="text-sm font-medium text-brand-purple-600 hover:underline"
                  >
                    Ver detalle
                  </button>
                </div>
                <div className="divide-y divide-gray-50">
                  {people.map(p => (
                    <div key={`${p.auctionId}-${p.userId}`} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-gray-900 text-sm">{p.name}</p>
                        <p className="text-xs text-gray-500">{p.email}{p.phone ? ` · ${p.phone}` : ''}</p>
                      </div>
                      <p className="text-xs text-gray-400">
                        {new Date(p.favoritedAt).toLocaleString('es-CL')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function InterestDetailModal({
  auctionId,
  interests,
  onClose,
}: {
  auctionId: string;
  interests: FavoriteInterest[];
  onClose: () => void;
}) {
  const title = interests[0]?.auctionTitle ?? 'Remate';
  const lot = interests[0]?.lotNumber;

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden max-h-[85vh] flex flex-col">
        <div className="px-6 py-5 border-b border-gray-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-red-500 mb-1">
              <Heart className="w-4 h-4 fill-current" />
              <span className="text-xs font-semibold uppercase tracking-wide">
                {interests.length} interesado{interests.length !== 1 ? 's' : ''}
              </span>
            </div>
            {lot && <p className="text-xs font-semibold text-brand-purple-600">Lote {lot}</p>}
            <h2 className="text-lg font-bold text-gray-900 truncate">{title}</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>
        <div className="overflow-y-auto p-4 space-y-2">
          {interests.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">Sin interesados en este remate.</p>
          ) : (
            interests.map(p => (
              <div key={`${auctionId}-${p.userId}`} className="border border-gray-100 rounded-xl px-4 py-3">
                <p className="font-semibold text-gray-900 text-sm">{p.name}</p>
                <div className="mt-1.5 space-y-1 text-sm text-gray-600">
                  <p className="flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-gray-400" />
                    <a href={`mailto:${p.email}`} className="hover:text-brand-purple-600">{p.email}</a>
                  </p>
                  {p.phone && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-gray-400" />
                      <a
                        href={`https://wa.me/${p.phone.replace(/[^\d]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-green-600"
                      >
                        {p.phone}
                      </a>
                    </p>
                  )}
                </div>
                <p className="text-xs text-gray-400 mt-2">
                  Marcó favorito el {new Date(p.favoritedAt).toLocaleString('es-CL')}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ── Admin Visits Tab ─────────────────────────────────────────────────────────
function AdminVisitsTab() {
  const [items, setItems] = useState<VisitRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await fetchAllVisitRequests());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = items.filter(i => {
    const q = search.toLowerCase();
    return (
      i.auctionTitle.toLowerCase().includes(q) ||
      i.name.toLowerCase().includes(q) ||
      i.email.toLowerCase().includes(q) ||
      i.phone.toLowerCase().includes(q) ||
      (i.lotNumber ?? '').toLowerCase().includes(q)
    );
  });

  const grouped = filtered.reduce<Record<string, VisitRequest[]>>((acc, item) => {
    const key = item.auctionId ?? `title:${item.auctionTitle}`;
    (acc[key] ??= []).push(item);
    return acc;
  }, {});

  const handleStatus = async (id: string, status: VisitRequestStatus) => {
    setUpdatingId(id);
    try {
      await updateVisitRequestStatus(id, status);
      setItems(prev => prev.map(i => (i.id === id ? { ...i, status } : i)));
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

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Interesados en visitas</h2>
          <p className="text-sm text-gray-500">{items.length} solicitud{items.length !== 1 ? 'es' : ''} en total</p>
        </div>
        <button onClick={load} className="p-2.5 border border-gray-200 rounded-xl text-gray-500 hover:bg-gray-50 transition-colors" title="Actualizar">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="relative max-w-md mb-6">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <input
          type="text"
          placeholder="Buscar por remate, nombre, email o teléfono…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-purple-400"
        />
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl px-5 py-4 mb-6 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />{error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm text-center py-16">
          <Calendar className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-400">No hay solicitudes de visita{search ? ' con ese filtro' : ' todavía'}.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {Object.entries(grouped).map(([key, requests]) => {
            const first = requests[0];
            return (
              <div key={key} className="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100">
                <div className="px-5 py-4 border-b border-gray-100 bg-gray-50 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    {first.lotNumber && (
                      <p className="text-xs font-semibold text-brand-purple-600">Lote {first.lotNumber}</p>
                    )}
                    <h3 className="font-bold text-gray-900">{first.auctionTitle}</h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {requests.length} interesado{requests.length !== 1 ? 's' : ''}
                    </p>
                  </div>
                  {first.auctionId && (
                    <a
                      href={`/subastas/${first.auctionId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium text-brand-purple-600 hover:underline"
                    >
                      Ver remate
                    </a>
                  )}
                </div>
                <div className="divide-y divide-gray-50">
                  {requests.map(r => (
                    <div key={r.id} className="px-5 py-4 grid lg:grid-cols-[1.2fr_1fr_auto] gap-4 items-start">
                      <div>
                        <p className="font-semibold text-gray-900">{r.name}</p>
                        <div className="mt-1.5 space-y-1 text-sm text-gray-600">
                          <p className="flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 text-gray-400" />
                            <a href={`mailto:${r.email}`} className="hover:text-brand-purple-600">{r.email}</a>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-gray-400" />
                            <a
                              href={`https://wa.me/${r.phone.replace(/[^\d]/g, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-green-600"
                            >
                              {r.phone}
                            </a>
                          </p>
                        </div>
                        {r.message && (
                          <p className="mt-2 text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">{r.message}</p>
                        )}
                      </div>
                      <div className="text-sm text-gray-700 space-y-1.5">
                        <p className="flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-brand-purple-500" />
                          {formatDate(r.visitDate)}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-brand-blue-500" />
                          {r.visitTime} hrs
                        </p>
                        <span className={clsx(
                          'inline-block badge text-[11px]',
                          r.visitModality === 'Virtual' ? 'bg-brand-blue-50 text-brand-blue-700' : 'bg-brand-purple-50 text-brand-purple-700'
                        )}>
                          {r.visitModality}
                        </span>
                        <p className="text-xs text-gray-400 pt-1">
                          Solicitada: {new Date(r.createdAt).toLocaleString('es-CL')}
                        </p>
                      </div>
                      <div className="flex flex-col items-stretch gap-2 min-w-[140px]">
                        <span className={clsx('badge text-xs justify-center', VISIT_STATUS_STYLE[r.status])}>
                          {VISIT_STATUS_LABEL[r.status]}
                        </span>
                        <select
                          className="input text-xs py-2"
                          value={r.status}
                          disabled={updatingId === r.id}
                          onChange={e => handleStatus(r.id, e.target.value as VisitRequestStatus)}
                        >
                          {(Object.keys(VISIT_STATUS_LABEL) as VisitRequestStatus[]).map(s => (
                            <option key={s} value={s}>{VISIT_STATUS_LABEL[s]}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Admin Users Tab ──────────────────────────────────────────────────────────

interface AdminUser {
  id: string;
  name: string;
  email: string;
  is_admin: boolean;
  is_liquidator?: boolean;
  created_at: string;
}

function AdminUsersTab() {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);

  // Agregar nuevo admin
  const [searchEmail, setSearchEmail] = useState('');
  const [searchResult, setSearchResult] = useState<AdminUser | null | 'not-found'>(null);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(false);

  const loadAdmins = async () => {
    setLoading(true);
    setError('');
    const { data, error: rpcError } = await supabase.rpc('get_all_users_admin');
    if (rpcError) setError(rpcError.message);
    else setAdmins(((data as AdminUser[]) ?? []).filter(u => u.is_admin));
    setLoading(false);
  };

  useEffect(() => { loadAdmins(); }, []);

  // Buscar usuario por email para promover a admin
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchEmail.trim()) return;
    setSearching(true);
    setSearchResult(null);
    const { data } = await supabase.rpc('get_all_users_admin');
    const found = ((data as AdminUser[]) ?? []).find(
      u => u.email.toLowerCase() === searchEmail.trim().toLowerCase()
    );
    setSearchResult(found ?? 'not-found');
    setSearching(false);
  };

  const handleAddAdmin = async () => {
    if (!searchResult || searchResult === 'not-found') return;
    if (!confirm(`¿Dar acceso de administrador a ${searchResult.name} (${searchResult.email})?`)) return;
    setAdding(true);
    // Upsert: crea la fila en profiles si no existe, o actualiza si ya existe
    const { error } = await supabase
      .from('profiles')
      .upsert({ id: searchResult.id, is_admin: true }, { onConflict: 'id' });
    if (error) {
      alert(error.message);
    } else {
      setSearchEmail('');
      setSearchResult(null);
      await loadAdmins();
    }
    setAdding(false);
  };

  const handleRemove = async (user: AdminUser) => {
    if (admins.length <= 1) {
      alert('No puedes quitar el acceso al único administrador existente.');
      return;
    }
    if (!confirm(`¿Quitar acceso de administrador a ${user.name} (${user.email})?`)) return;
    setRemoving(user.id);
    const { error } = await supabase
      .from('profiles')
      .upsert({ id: user.id, is_admin: false }, { onConflict: 'id' });
    if (error) alert(error.message);
    else setAdmins(prev => prev.filter(u => u.id !== user.id));
    setRemoving(null);
  };

  if (loading) return (
    <div className="flex items-center justify-center py-24">
      <Loader2 className="w-8 h-8 animate-spin text-brand-purple-400" />
    </div>
  );

  return (
    <div className="space-y-6 max-w-3xl">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl px-5 py-4 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
        </div>
      )}

      {/* Lista de admins activos */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-green-500" /> Administradores activos ({admins.length})
        </h2>
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          {admins.length === 0 ? (
            <p className="text-center py-8 text-gray-400 text-sm">Sin administradores</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {['Usuario', 'Email', 'Desde', ''].map((h, i) => (
                    <th key={i} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {admins.map(u => (
                  <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-blue-500 to-brand-purple-500 flex items-center justify-center text-white text-xs font-bold">
                          {u.name?.charAt(0)?.toUpperCase() ?? '?'}
                        </div>
                        <span className="font-medium text-gray-900">{u.name || '—'}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-gray-500">{u.email}</td>
                    <td className="px-5 py-4 text-gray-400 text-xs">{new Date(u.created_at).toLocaleDateString('es-CL')}</td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => handleRemove(u)}
                        disabled={removing === u.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 ml-auto"
                      >
                        {removing === u.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldOff className="w-3.5 h-3.5" />}
                        Quitar acceso
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Agregar nuevo admin por email */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
          <Plus className="w-4 h-4" /> Agregar administrador
        </h2>
        <div className="bg-white rounded-2xl shadow-sm p-6">
          <p className="text-sm text-gray-500 mb-4">
            Ingresa el email de la persona. Debe tener una cuenta en el sistema con email y contraseña (no Google).
          </p>
          <form onSubmit={handleSearch} className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="email"
                value={searchEmail}
                onChange={e => { setSearchEmail(e.target.value); setSearchResult(null); }}
                placeholder="correo@ejemplo.cl"
                className="input pl-9 w-full"
                required
              />
            </div>
            <button type="submit" disabled={searching || !searchEmail.trim()}
              className="btn-primary flex items-center gap-2 whitespace-nowrap">
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Buscar
            </button>
          </form>

          {/* Resultado de búsqueda */}
          {searchResult === 'not-found' && (
            <div className="mt-4 flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              No hay ningún usuario registrado con ese email.
            </div>
          )}
          {searchResult && searchResult !== 'not-found' && (
            <div className="mt-4 flex items-center justify-between bg-brand-purple-50 border border-brand-purple-200 px-4 py-3 rounded-xl">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-blue-500 to-brand-purple-500 flex items-center justify-center text-white text-sm font-bold">
                  {searchResult.name?.charAt(0)?.toUpperCase() ?? '?'}
                </div>
                <div>
                  <p className="font-semibold text-gray-900 text-sm">{searchResult.name}</p>
                  <p className="text-xs text-gray-500">{searchResult.email}</p>
                </div>
              </div>
              {searchResult.is_admin ? (
                <span className="flex items-center gap-1.5 px-3 py-1.5 bg-green-100 text-green-700 rounded-lg text-xs font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" /> Ya es administrador
                </span>
              ) : (
                <button onClick={handleAddAdmin} disabled={adding}
                  className="flex items-center gap-1.5 px-4 py-2 bg-brand-purple-600 text-white rounded-lg text-sm font-semibold hover:bg-brand-purple-700 transition-colors disabled:opacity-50">
                  {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  Dar acceso admin
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function DocUploadButton({ uploading, onChange }: { uploading: boolean; onChange: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept="application/pdf" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) onChange(f); e.target.value = ''; }} />
      <button type="button" onClick={() => ref.current?.click()} disabled={uploading}
        className="p-2.5 border border-dashed border-gray-300 rounded-xl hover:border-brand-purple-300 hover:bg-brand-purple-50 transition-colors disabled:opacity-50">
        {uploading ? <Loader2 className="w-4 h-4 animate-spin text-brand-purple-500" /> : <Upload className="w-4 h-4 text-gray-500" />}
      </button>
    </>
  );
}
