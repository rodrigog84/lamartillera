import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Ban, CreditCard, Loader2, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import clsx from 'clsx';
import { useAuctions } from '../hooks/useAuctions';
import { fetchAllUsersAdmin, SystemUser } from '../lib/liquidatorsApi';
import {
  Adjudication,
  ADJ_STATUS_LABEL,
  ADJ_STATUS_STYLE,
  createAdjudication,
  deleteAdjudication,
  displayStatus,
  fetchAllAdjudications,
  formatCLP,
  PAYMENT_TEST_AMOUNT,
  timeLeft,
  updateAdjudication,
  verifyPayment,
} from '../lib/adjudicationsApi';

const PAYMENT_DAYS = [2, 3, 4, 5];

const emptyForm = {
  auctionId: '',
  adjudicatedAmount: '',
  guaranteeAmount: '',
  paymentDays: 3,
  testMode: true,
  adminNotes: '',
};

const parseAmount = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;

export default function AdminPaymentsTab() {
  const { auctions } = useAuctions();
  const [items, setItems] = useState<Adjudication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [searchEmail, setSearchEmail] = useState('');
  const [winner, setWinner] = useState<SystemUser | null | 'not-found'>(null);
  const [searching, setSearching] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await fetchAllAdjudications());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const activeAuctionIds = useMemo(
    () => new Set(items.filter(i => i.status !== 'anulado').map(i => i.auctionId)),
    [items],
  );
  const adjudicatedAuctions = auctions.filter(a => a.status === 'Adjudicada' && !activeAuctionIds.has(a.id));

  const adjudicated = parseAmount(form.adjudicatedAmount);
  const guarantee = parseAmount(form.guaranteeAmount);
  const balance = adjudicated - guarantee;

  const resetForm = () => {
    setForm(emptyForm);
    setWinner(null);
    setSearchEmail('');
    setFormError('');
    setShowForm(false);
  };

  const handleSearch = async () => {
    if (!searchEmail.trim()) return;
    setSearching(true);
    try {
      const users = await fetchAllUsersAdmin();
      setWinner(users.find(u => u.email.toLowerCase() === searchEmail.trim().toLowerCase()) ?? 'not-found');
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSearching(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.auctionId) return setFormError('Selecciona el remate adjudicado.');
    if (!winner || winner === 'not-found') return setFormError('Busca y selecciona al usuario adjudicatario.');
    if (adjudicated <= 0) return setFormError('Ingresa el monto adjudicado.');
    if (balance <= 0) return setFormError('La garantía no puede ser mayor o igual al monto adjudicado.');

    setSaving(true);
    try {
      await createAdjudication({
        auctionId: form.auctionId,
        userId: winner.id,
        winnerName: winner.name,
        winnerEmail: winner.email,
        adjudicatedAmount: adjudicated,
        guaranteeAmount: guarantee,
        paymentDays: form.paymentDays,
        testMode: form.testMode,
        adminNotes: form.adminNotes.trim(),
      });
      resetForm();
      await load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleVerify = async (a: Adjudication) => {
    setBusy(a.id);
    try {
      const r = await verifyPayment(a.id);
      if (r.status !== 'pagado') {
        alert(r.lastPaymentStatus ? `Sin pago confirmado. Último estado en Payku: ${r.lastPaymentStatus}` : 'El usuario aún no ha iniciado el pago.');
      }
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleCancel = async (a: Adjudication) => {
    if (!confirm(`¿Anular la adjudicación de ${a.winnerName}? Ya no podrá pagar.`)) return;
    setBusy(a.id);
    try {
      await updateAdjudication(a.id, { status: 'anulado' });
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleExtend = async (a: Adjudication) => {
    const days = Number(prompt('¿Cuántos días de plazo dar desde hoy? (2 a 5)', '2'));
    if (!days || days < 1 || days > 10) return;
    setBusy(a.id);
    try {
      await updateAdjudication(a.id, { dueDate: new Date(Date.now() + days * 24 * 3_600_000).toISOString() });
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (a: Adjudication) => {
    if (!confirm(`¿Eliminar definitivamente la adjudicación de ${a.winnerName}? Se borra también el historial de intentos de pago.`)) return;
    setBusy(a.id);
    try {
      await deleteAdjudication(a.id);
      setItems(prev => prev.filter(i => i.id !== a.id));
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(null);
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
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl px-5 py-4 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-brand-purple-500" /> Pagos de adjudicaciones ({items.length})
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            La garantía queda en la plataforma externa; aquí el adjudicatario paga la diferencia vía Payku.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="flex items-center gap-2 px-3 py-2 text-sm text-gray-500 border border-gray-200 rounded-xl hover:bg-gray-50">
            <RefreshCw className="w-4 h-4" /> Actualizar
          </button>
          {!showForm && (
            <button onClick={() => setShowForm(true)} className="btn-primary flex items-center gap-2">
              <Plus className="w-4 h-4" /> Registrar adjudicación
            </button>
          )}
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white rounded-2xl shadow-sm p-6 space-y-5 max-w-3xl">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-gray-900">Nueva adjudicación</h3>
            <button type="button" onClick={resetForm} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Remate adjudicado</label>
            <select
              value={form.auctionId}
              onChange={e => setForm(f => ({ ...f, auctionId: e.target.value }))}
              className="input w-full"
            >
              <option value="">Selecciona un remate…</option>
              {adjudicatedAuctions.map(a => (
                <option key={a.id} value={a.id}>
                  {a.lotNumber ? `Lote ${a.lotNumber} · ` : ''}{a.title}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-400 mt-1">
              Solo aparecen remates con estado <strong>Adjudicada</strong> sin adjudicación activa. Cambia el estado en la pestaña Subastas si no aparece.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Adjudicatario (usuario registrado)</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="email"
                  value={searchEmail}
                  onChange={e => { setSearchEmail(e.target.value); setWinner(null); }}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSearch(); } }}
                  placeholder="correo@ejemplo.cl"
                  className="input pl-9 w-full"
                />
              </div>
              <button type="button" onClick={handleSearch} disabled={searching || !searchEmail.trim()}
                className="px-4 py-2 text-sm font-semibold text-brand-purple-600 border border-brand-purple-200 rounded-xl hover:bg-brand-purple-50 disabled:opacity-50 flex items-center gap-2">
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Buscar
              </button>
            </div>
            {winner === 'not-found' && (
              <p className="mt-2 text-sm text-red-600">No hay usuario con ese email. Debe crear una cuenta en el sitio.</p>
            )}
            {winner && winner !== 'not-found' && (
              <p className="mt-2 text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">
                ✓ {winner.name} · {winner.email}
              </p>
            )}
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Monto adjudicado (CLP)</label>
              <input
                inputMode="numeric"
                value={form.adjudicatedAmount ? parseAmount(form.adjudicatedAmount).toLocaleString('es-CL') : ''}
                onChange={e => setForm(f => ({ ...f, adjudicatedAmount: e.target.value }))}
                placeholder="50.000.000"
                className="input w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Garantía retenida (CLP)</label>
              <input
                inputMode="numeric"
                value={form.guaranteeAmount ? parseAmount(form.guaranteeAmount).toLocaleString('es-CL') : ''}
                onChange={e => setForm(f => ({ ...f, guaranteeAmount: e.target.value }))}
                placeholder="5.000.000"
                className="input w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Plazo para pagar</label>
              <select
                value={form.paymentDays}
                onChange={e => setForm(f => ({ ...f, paymentDays: Number(e.target.value) }))}
                className="input w-full"
              >
                {PAYMENT_DAYS.map(d => <option key={d} value={d}>{d} días</option>)}
              </select>
            </div>
          </div>

          <div className={clsx('rounded-xl px-4 py-3 text-sm', balance > 0 ? 'bg-brand-purple-50 text-brand-purple-800' : 'bg-gray-50 text-gray-500')}>
            Diferencia a pagar: <strong>{balance > 0 ? formatCLP(balance) : '—'}</strong>
          </div>

          <label className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.testMode}
              onChange={e => setForm(f => ({ ...f, testMode: e.target.checked }))}
              className="mt-0.5"
            />
            <span className="text-sm text-amber-800">
              <strong>Modo prueba:</strong> Payku cobrará solo {formatCLP(PAYMENT_TEST_AMOUNT)} en lugar de la diferencia real.
            </span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Notas internas (opcional)</label>
            <textarea
              value={form.adminNotes}
              onChange={e => setForm(f => ({ ...f, adminNotes: e.target.value }))}
              rows={2}
              className="input w-full"
            />
          </div>

          {formError && (
            <p className="text-sm text-red-600 bg-red-50 rounded-xl px-4 py-3 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" /> {formError}
            </p>
          )}

          <div className="flex gap-3">
            <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
              Crear y habilitar pago
            </button>
            <button type="button" onClick={resetForm} className="px-4 py-2 text-sm text-gray-500 border border-gray-200 rounded-xl hover:bg-gray-50">
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        {items.length === 0 ? (
          <p className="text-center py-10 text-gray-400 text-sm">
            Aún no hay adjudicaciones registradas.
          </p>
        ) : (
          <table className="w-full text-sm table-fixed">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-[28%]">Remate</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-[22%]">Adjudicatario</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Diferencia</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Estado</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider w-[20%]">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {items.map(a => {
                const st = displayStatus(a);
                return (
                  <tr key={a.id} className="hover:bg-gray-50 align-top">
                    <td className="px-4 py-3">
                      {a.lotNumber && <p className="text-xs font-semibold text-brand-purple-600">Lote {a.lotNumber}</p>}
                      <p className="font-medium text-gray-900 truncate" title={a.auctionTitle}>{a.auctionTitle}</p>
                      <p className="text-xs text-gray-400">Creada {new Date(a.createdAt).toLocaleDateString('es-CL')}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900 truncate">{a.winnerName}</p>
                      <p className="text-xs text-gray-500 truncate">{a.winnerEmail}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-900">{formatCLP(a.balanceAmount)}</p>
                      <p className="text-xs text-gray-400">
                        {formatCLP(a.adjudicatedAmount)} − {formatCLP(a.guaranteeAmount)}
                      </p>
                      {a.testMode && (
                        <span className="badge text-[10px] bg-amber-100 text-amber-700 mt-1">Prueba · cobra {formatCLP(PAYMENT_TEST_AMOUNT)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={clsx('badge text-xs', ADJ_STATUS_STYLE[st])}>{ADJ_STATUS_LABEL[st]}</span>
                      {st === 'pendiente' && (
                        <p className="text-xs text-gray-500 mt-1">Quedan {timeLeft(a.dueDate)}</p>
                      )}
                      {st === 'pagado' && a.paidAt && (
                        <p className="text-xs text-gray-500 mt-1">
                          {new Date(a.paidAt).toLocaleString('es-CL')}{a.paymentMedia ? ` · ${a.paymentMedia}` : ''}
                        </p>
                      )}
                      {st !== 'pagado' && st !== 'anulado' && (
                        <p className="text-xs text-gray-400 mt-0.5">Vence {new Date(a.dueDate).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1">
                        {busy === a.id ? (
                          <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                        ) : (
                          <>
                            {(st === 'pendiente' || st === 'vencido') && (
                              <button onClick={() => handleVerify(a)} title="Consultar estado en Payku"
                                className="px-2 py-1 text-xs font-medium text-brand-purple-600 hover:bg-brand-purple-50 rounded-lg">
                                Verificar
                              </button>
                            )}
                            {st === 'vencido' && (
                              <button onClick={() => handleExtend(a)}
                                className="px-2 py-1 text-xs font-medium text-brand-blue-600 hover:bg-brand-blue-50 rounded-lg">
                                Ampliar plazo
                              </button>
                            )}
                            {(st === 'pendiente' || st === 'vencido') && (
                              <button onClick={() => handleCancel(a)} title="Anular"
                                className="p-1.5 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg">
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {st !== 'pagado' && (
                              <button onClick={() => handleDelete(a)} title="Eliminar"
                                className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
