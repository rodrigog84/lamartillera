import { useState, useEffect } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { Heart, User, Phone, Mail, Save, Loader2, LogOut, CheckCircle, Edit2, ArrowLeft, LayoutGrid, Calendar, Clock, Scale, ExternalLink, Gavel, CreditCard, AlertCircle } from 'lucide-react';
import {
  Adjudication,
  ADJ_STATUS_LABEL,
  ADJ_STATUS_STYLE,
  displayStatus,
  fetchMyAdjudications,
  formatCLP,
  PAYMENT_TEST_AMOUNT,
  startPayment,
  timeLeft,
} from '../lib/adjudicationsApi';
import { getCurrentUser, logoutUser, updateUserProfile, UserProfile } from '../utils/userAuth';
import { useFavorites } from '../hooks/useFavorites';
import { useAuctions } from '../hooks/useAuctions';
import AuctionCard from '../components/AuctionCard';
import {
  fetchMyVisitRequests,
  fetchLiquidatorVisitRequests,
  VisitRequest,
  VisitRequestStatus,
} from '../lib/visitRequestsApi';
import { fetchAuctionsByLiquidator } from '../lib/auctionsApi';
import { countByAuction, FavoriteInterest, fetchFavoriteInterests } from '../lib/favoritesAdminApi';
import { Auction } from '../types';
import { formatDate, formatPrice } from '../utils/format';
import clsx from 'clsx';

type Tab = 'adjudicaciones' | 'remates' | 'favoritos' | 'visitas' | 'datos';

const STATUS_LABEL: Record<VisitRequestStatus, string> = {
  pendiente: 'Pendiente',
  contactado: 'Contactado',
  confirmada: 'Confirmada',
  cancelada: 'Cancelada',
};

const STATUS_STYLE: Record<VisitRequestStatus, string> = {
  pendiente: 'bg-amber-100 text-amber-700',
  contactado: 'bg-blue-100 text-blue-700',
  confirmada: 'bg-green-100 text-green-700',
  cancelada: 'bg-gray-100 text-gray-600',
};

export default function UserDashboardPage() {
  const user = getCurrentUser();
  if (!user) return <Navigate to="/ingresar" replace />;

  return <Dashboard user={user} />;
}

function Dashboard({ user }: { user: UserProfile }) {
  const [tab, setTab] = useState<Tab>(user.isLiquidator ? 'remates' : 'favoritos');
  const [adjudications, setAdjudications] = useState<Adjudication[]>([]);

  useEffect(() => {
    fetchMyAdjudications(user.id)
      .then(list => {
        setAdjudications(list);
        if (list.some(a => displayStatus(a) === 'pendiente')) setTab('adjudicaciones');
      })
      .catch(() => { /* sin adjudicaciones o tabla aún no creada */ });
  }, [user.id]);

  const handleLogout = async () => {
    await logoutUser();
    window.location.href = '/';
  };

  const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
    ...(adjudications.length ? [{ id: 'adjudicaciones' as const, label: 'Mis adjudicaciones', icon: Gavel }] : []),
    ...(user.isLiquidator ? [{ id: 'remates' as const, label: 'Mis remates', icon: Scale }] : []),
    { id: 'favoritos', label: 'Mis favoritos', icon: Heart },
    { id: 'visitas',   label: 'Mis visitas',   icon: Calendar },
    { id: 'datos',     label: 'Mis datos',     icon: User  },
  ];

  return (
    <div className="min-h-screen bg-gray-50 pt-20">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">

        {/* Header */}
        <div className="mb-8">
          <Link to="/"
            className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-brand-purple-600 transition-colors mb-4">
            <ArrowLeft className="w-4 h-4" /> Volver al inicio
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-brand-blue-500 to-brand-purple-500 flex items-center justify-center text-white text-xl font-bold">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">{user.name}</h1>
                <p className="text-gray-500 text-sm">
                  {user.email}
                  {user.isLiquidator && (
                    <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-purple-600 bg-brand-purple-50 px-2 py-0.5 rounded-full">
                      <Scale className="w-3 h-3" /> Liquidador
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link to="/subastas"
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-brand-purple-600 border border-brand-purple-200 rounded-xl hover:bg-brand-purple-50 transition-colors">
                <LayoutGrid className="w-4 h-4" /> Ver remates
              </Link>
              <button onClick={handleLogout}
                className="flex items-center gap-2 px-4 py-2 text-sm text-gray-500 hover:text-gray-800 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors">
                <LogOut className="w-4 h-4" /> Cerrar sesión
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit mb-8 flex-wrap">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                tab === id ? 'bg-white text-brand-purple-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}>
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>

        {/* Content */}
        {tab === 'adjudicaciones' && <AdjudicationsTab items={adjudications} />}
        {tab === 'remates'   && user.isLiquidator && <LiquidatorRematesTab userId={user.id} />}
        {tab === 'favoritos' && <FavoritesTab userId={user.id} />}
        {tab === 'visitas'   && <MyVisitsTab />}
        {tab === 'datos'     && <ProfileTab user={user} />}
      </div>
    </div>
  );
}

// ── Tab Mis adjudicaciones (pago de la diferencia vía Payku) ──
function AdjudicationsTab({ items }: { items: Adjudication[] }) {
  const [paying, setPaying] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handlePay = async (a: Adjudication) => {
    setError('');
    setPaying(a.id);
    try {
      window.location.href = await startPayment(a.id);
    } catch (e) {
      setError((e as Error).message);
      setPaying(null);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-500">
        Felicitaciones por tu adjudicación. Tu garantía ya fue abonada; aquí pagas la diferencia dentro del plazo indicado.
      </p>
      {error && (
        <p className="text-sm text-red-600 bg-red-50 rounded-xl px-4 py-3 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
        </p>
      )}
      {items.map(a => {
        const st = displayStatus(a);
        const amountToCharge = a.testMode ? PAYMENT_TEST_AMOUNT : a.balanceAmount;
        return (
          <div key={a.id} className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-5 flex flex-wrap items-start justify-between gap-3 border-b border-gray-50">
              <div className="min-w-0">
                {a.lotNumber && <p className="text-xs font-semibold text-brand-purple-600 mb-0.5">Lote {a.lotNumber}</p>}
                <Link to={`/subastas/${a.auctionId}`} className="font-bold text-gray-900 hover:text-brand-purple-600 transition-colors">
                  {a.auctionTitle}
                </Link>
              </div>
              <span className={clsx('badge text-xs', ADJ_STATUS_STYLE[st])}>{ADJ_STATUS_LABEL[st]}</span>
            </div>

            <div className="p-5 grid sm:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Monto adjudicado</p>
                <p className="font-semibold text-gray-900 mt-1">{formatCLP(a.adjudicatedAmount)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Garantía abonada</p>
                <p className="font-semibold text-gray-900 mt-1">− {formatCLP(a.guaranteeAmount)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Diferencia a pagar</p>
                <p className="font-black text-lg text-brand-purple-700 mt-0.5">{formatCLP(a.balanceAmount)}</p>
              </div>
            </div>

            <div className="px-5 pb-5">
              {st === 'pendiente' && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-brand-purple-50 rounded-xl px-4 py-3">
                  <div className="text-sm">
                    <p className="text-brand-purple-800 font-semibold flex items-center gap-1.5">
                      <Clock className="w-4 h-4" /> Te quedan {timeLeft(a.dueDate)} para pagar
                    </p>
                    <p className="text-xs text-brand-purple-600 mt-0.5">
                      Vence el {new Date(a.dueDate).toLocaleString('es-CL', { dateStyle: 'long', timeStyle: 'short' })}
                    </p>
                    {a.testMode && (
                      <p className="text-xs text-amber-700 mt-1 font-medium">
                        Pago de prueba: se cobrarán solo {formatCLP(PAYMENT_TEST_AMOUNT)}.
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => handlePay(a)}
                    disabled={paying !== null}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-brand-blue-500 to-brand-purple-500 text-white font-bold rounded-xl hover:opacity-90 transition-opacity shadow-md disabled:opacity-60"
                  >
                    {paying === a.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                    {paying === a.id ? 'Redirigiendo a Payku…' : `Pagar ${formatCLP(amountToCharge)}`}
                  </button>
                </div>
              )}
              {st === 'pagado' && (
                <p className="flex items-center gap-2 text-sm text-green-700 bg-green-50 rounded-xl px-4 py-3">
                  <CheckCircle className="w-4 h-4" />
                  Pago recibido{a.paidAt ? ` el ${new Date(a.paidAt).toLocaleString('es-CL', { dateStyle: 'long', timeStyle: 'short' })}` : ''}
                  {a.paymentMedia ? ` vía ${a.paymentMedia}` : ''}. Te contactaremos para los siguientes pasos.
                </p>
              )}
              {st === 'vencido' && (
                <p className="flex items-center gap-2 text-sm text-red-700 bg-red-50 rounded-xl px-4 py-3">
                  <AlertCircle className="w-4 h-4" />
                  El plazo para pagar venció. Escríbenos a contacto@lamartillera.cl.
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Tab Mis remates (liquidador, solo lectura) ──
function LiquidatorRematesTab({ userId }: { userId: string }) {
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [interests, setInterests] = useState<FavoriteInterest[]>([]);
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filter, setFilter] = useState<'activos' | 'adjudicados' | 'todos'>('activos');

  useEffect(() => {
    Promise.all([
      fetchAuctionsByLiquidator(userId),
      fetchFavoriteInterests(),
      fetchLiquidatorVisitRequests(),
    ])
      .then(([a, i, v]) => {
        setAuctions(a);
        setInterests(i.filter(x => a.some(auc => auc.id === x.auctionId)));
        setVisits(v);
      })
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [userId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand-purple-400" />
      </div>
    );
  }

  if (error) {
    return <p className="text-sm text-red-600 bg-red-50 rounded-xl px-4 py-3">{error}</p>;
  }

  if (auctions.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="w-20 h-20 bg-brand-purple-50 rounded-full flex items-center justify-center mx-auto mb-4">
          <Scale className="w-9 h-9 text-brand-purple-300" />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Sin remates asociados</h2>
        <p className="text-gray-500 max-w-md mx-auto">
          Cuando La Martillera te asocie a un remate de Liquidación Concursal, aparecerá aquí.
        </p>
      </div>
    );
  }

  const interestCounts = countByAuction(interests);
  const filtered = auctions.filter(a => {
    if (filter === 'activos') return a.status !== 'Adjudicada';
    if (filter === 'adjudicados') return a.status === 'Adjudicada';
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-500">
          {auctions.length} remate{auctions.length !== 1 ? 's' : ''} asociado{auctions.length !== 1 ? 's' : ''} · solo lectura
        </p>
        <div className="flex gap-1 bg-gray-100 rounded-lg p-0.5">
          {([
            { id: 'activos' as const, label: 'Activos' },
            { id: 'adjudicados' as const, label: 'Adjudicados' },
            { id: 'todos' as const, label: 'Todos' },
          ]).map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={clsx(
                'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors',
                filter === f.id ? 'bg-white text-brand-purple-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-gray-400 bg-white rounded-2xl border border-gray-100 px-5 py-10 text-center">
          No hay remates en este filtro.
        </p>
      ) : filtered.map(a => {
        const auctionInterests = interests.filter(i => i.auctionId === a.id);
        const auctionVisits = visits.filter(v => v.auctionId === a.id);
        const open = expanded === a.id;
        return (
          <div key={a.id} className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-5 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                {a.lotNumber && <p className="text-xs font-semibold text-brand-purple-600 mb-0.5">Lote {a.lotNumber}</p>}
                <h3 className="font-bold text-gray-900">{a.title}</h3>
                <p className="text-sm text-gray-500 mt-0.5">{a.commune}, {a.region}</p>
                <div className="flex flex-wrap gap-2 mt-2">
                  <span className={clsx('badge text-xs',
                    a.status === 'Disponible' ? 'bg-green-100 text-green-700' :
                    a.status === 'Adjudicada' ? 'bg-gray-100 text-gray-600' : 'bg-amber-100 text-amber-700'
                  )}>{a.status}</span>
                  <span className="badge text-xs bg-red-50 text-red-700">Liquidación Concursal</span>
                </div>
                <p className="text-xs text-gray-500 mt-3">
                  Subasta: {formatDate(a.auctionDate)} · {formatPrice(a)} · {interestCounts[a.id] ?? 0} interesado{(interestCounts[a.id] ?? 0) !== 1 ? 's' : ''} · {auctionVisits.length} visita{auctionVisits.length !== 1 ? 's' : ''}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setExpanded(open ? null : a.id)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-brand-purple-600 border border-brand-purple-200 rounded-xl hover:bg-brand-purple-50 transition-colors"
                >
                  {open ? 'Ocultar detalle' : 'Ver interés y visitas'}
                </button>
                <Link
                  to={`/subastas/${a.id}`}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-brand-blue-500 to-brand-purple-500 rounded-xl hover:opacity-90 transition-opacity shadow-sm"
                >
                  Ver ficha <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {open && (
              <div className="border-t border-gray-100 bg-gray-50 px-5 py-4 grid md:grid-cols-2 gap-5">
                <div>
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-red-400" /> Interesados ({auctionInterests.length})
                  </h4>
                  {auctionInterests.length === 0 ? (
                    <p className="text-sm text-gray-400">Nadie ha marcado este remate como favorito.</p>
                  ) : (
                    <ul className="space-y-2">
                      {auctionInterests.map(i => (
                        <li key={`${i.userId}-${i.favoritedAt}`} className="bg-white rounded-xl px-3 py-2.5 text-sm border border-gray-100">
                          <p className="font-medium text-gray-900">{i.name}</p>
                          <p className="text-xs text-gray-500">{i.email}{i.phone ? ` · ${i.phone}` : ''}</p>
                          <p className="text-[11px] text-gray-400 mt-0.5">{new Date(i.favoritedAt).toLocaleString('es-CL')}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand-purple-500" /> Visitas solicitadas ({auctionVisits.length})
                  </h4>
                  {auctionVisits.length === 0 ? (
                    <p className="text-sm text-gray-400">Sin solicitudes de visita.</p>
                  ) : (
                    <ul className="space-y-2">
                      {auctionVisits.map(v => (
                        <li key={v.id} className="bg-white rounded-xl px-3 py-2.5 text-sm border border-gray-100">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-medium text-gray-900">{v.name}</p>
                              <p className="text-xs text-gray-500">{v.email} · {v.phone}</p>
                              <p className="text-xs text-gray-600 mt-1">
                                {formatDate(v.visitDate)} · {v.visitTime} hrs · {v.visitModality}
                              </p>
                            </div>
                            <span className={clsx('badge text-[11px]', STATUS_STYLE[v.status])}>
                              {STATUS_LABEL[v.status]}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Tab Mis visitas ──
function MyVisitsTab() {
  const [items, setItems] = useState<VisitRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchMyVisitRequests()
      .then(setItems)
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand-purple-400" />
      </div>
    );
  }

  if (error) {
    return <p className="text-sm text-red-600 bg-red-50 rounded-xl px-4 py-3">{error}</p>;
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="w-20 h-20 bg-brand-purple-50 rounded-full flex items-center justify-center mx-auto mb-4">
          <Calendar className="w-9 h-9 text-brand-purple-300" />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Aún no has solicitado visitas</h2>
        <p className="text-gray-500 mb-6">Cuando solicites una visita a un remate, aparecerá aquí.</p>
        <Link to="/subastas" className="px-6 py-3 bg-gradient-to-r from-brand-blue-500 to-brand-purple-500 text-white rounded-xl font-semibold text-sm hover:opacity-90 transition-opacity">
          Ver remates disponibles
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500 mb-2">
        {items.length} solicitud{items.length !== 1 ? 'es' : ''} de visita
      </p>
      {items.map(item => (
        <div key={item.id} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div className="min-w-0">
              {item.lotNumber && (
                <p className="text-xs font-semibold text-brand-purple-600 mb-0.5">Lote {item.lotNumber}</p>
              )}
              {item.auctionId ? (
                <Link to={`/subastas/${item.auctionId}`} className="font-semibold text-gray-900 hover:text-brand-purple-600 transition-colors">
                  {item.auctionTitle}
                </Link>
              ) : (
                <p className="font-semibold text-gray-900">{item.auctionTitle}</p>
              )}
            </div>
            <span className={clsx('badge text-xs', STATUS_STYLE[item.status])}>
              {STATUS_LABEL[item.status]}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-gray-600">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-brand-purple-500" />
              {formatDate(item.visitDate)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-brand-blue-500" />
              {item.visitTime} hrs
            </span>
            <span className={clsx(
              'badge text-[11px]',
              item.visitModality === 'Virtual' ? 'bg-brand-blue-50 text-brand-blue-700' : 'bg-brand-purple-50 text-brand-purple-700'
            )}>
              {item.visitModality}
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-3">
            Solicitada el {new Date(item.createdAt).toLocaleString('es-CL')}
          </p>
        </div>
      ))}
    </div>
  );
}

// ── Tab Favoritos ──
function FavoritesTab({ userId: _userId }: { userId: string }) {
  const { favs } = useFavorites();
  const { auctions, loading } = useAuctions();
  const favAuctions = auctions.filter(a => favs.includes(a.id));

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="w-8 h-8 animate-spin text-brand-purple-400" />
    </div>
  );

  if (favAuctions.length === 0) return (
    <div className="text-center py-20">
      <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
        <Heart className="w-9 h-9 text-red-300" />
      </div>
      <h2 className="text-xl font-bold text-gray-900 mb-2">Aún no tienes favoritos</h2>
      <p className="text-gray-500 mb-6">Guarda las subastas que te interesen con el corazón ❤️</p>
      <Link to="/subastas" className="px-6 py-3 bg-gradient-to-r from-brand-blue-500 to-brand-purple-500 text-white rounded-xl font-semibold text-sm hover:opacity-90 transition-opacity">
        Ver subastas disponibles
      </Link>
    </div>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <p className="text-sm text-gray-500">
          {favAuctions.length} subasta{favAuctions.length !== 1 ? 's' : ''} guardada{favAuctions.length !== 1 ? 's' : ''}
        </p>
        <Link to="/subastas"
          className="inline-flex items-center gap-2 text-sm font-semibold text-brand-purple-600 hover:text-brand-purple-700 transition-colors">
          <LayoutGrid className="w-4 h-4" /> Explorar más remates
        </Link>
      </div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {favAuctions.map(a => <AuctionCard key={a.id} auction={a} />)}
      </div>
    </div>
  );
}

// ── Tab Mis datos ──
function ProfileTab({ user }: { user: UserProfile }) {
  const [form, setForm]       = useState({ name: user.name, phone: user.phone ?? '' });
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved]     = useState(false);

  const set = (f: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(v => ({ ...v, [f]: e.target.value }));

  const handleSave = async () => {
    setLoading(true);
    await updateUserProfile({ name: form.name, phone: form.phone || undefined });
    setLoading(false);
    setSaved(true);
    setEditing(false);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="max-w-lg">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-7 space-y-5">

        {saved && (
          <div className="flex items-center gap-2 text-green-600 bg-green-50 rounded-xl px-4 py-3 text-sm font-medium">
            <CheckCircle className="w-4 h-4" /> Datos actualizados correctamente
          </div>
        )}

        {/* Email (no editable) */}
        <div>
          <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Email</label>
          <div className="flex items-center gap-3 px-4 py-3 bg-gray-50 rounded-xl">
            <Mail className="w-4 h-4 text-gray-400" />
            <span className="text-gray-700 text-sm">{user.email}</span>
            <span className="ml-auto text-xs text-gray-400 bg-gray-200 px-2 py-0.5 rounded-full">No editable</span>
          </div>
        </div>

        {/* Nombre */}
        <div>
          <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Nombre completo</label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="text" value={form.name} onChange={set('name')} disabled={!editing}
              className={`input-field pl-9 ${!editing ? 'bg-gray-50 cursor-not-allowed' : ''}`} />
          </div>
        </div>

        {/* Teléfono */}
        <div>
          <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Teléfono</label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="tel" value={form.phone} onChange={set('phone')} disabled={!editing}
              placeholder="+56 9 1234 5678"
              className={`input-field pl-9 ${!editing ? 'bg-gray-50 cursor-not-allowed' : ''}`} />
          </div>
        </div>

        {/* Botones */}
        <div className="pt-2 flex gap-3">
          {editing ? (
            <>
              <button onClick={handleSave} disabled={loading}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-gradient-to-r from-brand-blue-500 to-brand-purple-500 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-70 text-sm">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {loading ? 'Guardando...' : 'Guardar cambios'}
              </button>
              <button onClick={() => { setEditing(false); setForm({ name: user.name, phone: user.phone ?? '' }); }}
                className="px-4 py-2.5 border border-gray-200 text-gray-500 rounded-xl hover:bg-gray-50 text-sm transition-colors">
                Cancelar
              </button>
            </>
          ) : (
            <button onClick={() => setEditing(true)}
              className="flex items-center gap-2 px-5 py-2.5 border border-brand-purple-300 text-brand-purple-500 rounded-xl hover:bg-brand-purple-50 text-sm font-medium transition-colors">
              <Edit2 className="w-4 h-4" /> Editar datos
            </button>
          )}
        </div>

        <div className="pt-2 border-t border-gray-100">
          <p className="text-xs text-gray-400">
            Cuenta creada el {new Date(user.createdAt).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
      </div>
    </div>
  );
}
