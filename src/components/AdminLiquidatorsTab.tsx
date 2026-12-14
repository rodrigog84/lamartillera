import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Plus, Scale, Search, UserMinus } from 'lucide-react';
import {
  fetchAllUsersAdmin,
  setLiquidatorFlag,
  SystemUser,
} from '../lib/liquidatorsApi';

export default function AdminLiquidatorsTab() {
  const [liquidators, setLiquidators] = useState<SystemUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);

  const [searchEmail, setSearchEmail] = useState('');
  const [searchResult, setSearchResult] = useState<SystemUser | null | 'not-found'>(null);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const users = await fetchAllUsersAdmin();
      setLiquidators(users.filter(u => u.isLiquidator));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchEmail.trim()) return;
    setSearching(true);
    setSearchResult(null);
    try {
      const users = await fetchAllUsersAdmin();
      const found = users.find(u => u.email.toLowerCase() === searchEmail.trim().toLowerCase());
      setSearchResult(found ?? 'not-found');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSearching(false);
    }
  };

  const handleAdd = async () => {
    if (!searchResult || searchResult === 'not-found') return;
    if (!confirm(`¿Marcar a ${searchResult.name} (${searchResult.email}) como liquidador?`)) return;
    setAdding(true);
    try {
      await setLiquidatorFlag(searchResult.id, true);
      setSearchEmail('');
      setSearchResult(null);
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (user: SystemUser) => {
    if (!confirm(
      `¿Quitar el rol de liquidador a ${user.name}?\n\nLos remates ya asociados a esta persona mantendrán el vínculo hasta que los edites.`,
    )) return;
    setRemoving(user.id);
    try {
      await setLiquidatorFlag(user.id, false);
      setLiquidators(prev => prev.filter(u => u.id !== user.id));
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setRemoving(null);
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
    <div className="space-y-6 max-w-3xl">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl px-5 py-4 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
        </div>
      )}

      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
          <Scale className="w-4 h-4 text-brand-purple-500" /> Liquidadores activos ({liquidators.length})
        </h2>
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          {liquidators.length === 0 ? (
            <p className="text-center py-8 text-gray-400 text-sm">
              Aún no hay liquidadores. Agrégalos con el buscador de abajo.
            </p>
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
                {liquidators.map(u => (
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
                    <td className="px-5 py-4 text-gray-400 text-xs">{new Date(u.createdAt).toLocaleDateString('es-CL')}</td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => handleRemove(u)}
                        disabled={removing === u.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 ml-auto"
                      >
                        {removing === u.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserMinus className="w-3.5 h-3.5" />}
                        Quitar rol
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
          <Plus className="w-4 h-4" /> Agregar liquidador
        </h2>
        <div className="bg-white rounded-2xl shadow-sm p-6">
          <p className="text-sm text-gray-500 mb-4">
            La persona debe tener una cuenta creada en el sitio. Búscala por email y asígnale el rol.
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

          {searchResult === 'not-found' && (
            <div className="mt-4 flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              No hay ningún usuario registrado con ese email. Pídele que cree una cuenta en /registro.
            </div>
          )}
          {searchResult && searchResult !== 'not-found' && (
            <div className="mt-4 flex items-center justify-between bg-brand-purple-50 border border-brand-purple-200 px-4 py-3 rounded-xl gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-blue-500 to-brand-purple-500 flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                  {searchResult.name?.charAt(0)?.toUpperCase() ?? '?'}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 text-sm truncate">{searchResult.name}</p>
                  <p className="text-xs text-gray-500 truncate">{searchResult.email}</p>
                </div>
              </div>
              {searchResult.isLiquidator ? (
                <span className="flex items-center gap-1.5 px-3 py-1.5 bg-green-100 text-green-700 rounded-lg text-xs font-medium flex-shrink-0">
                  <Scale className="w-3.5 h-3.5" /> Ya es liquidador
                </span>
              ) : (
                <button onClick={handleAdd} disabled={adding}
                  className="flex items-center gap-1.5 px-4 py-2 bg-brand-purple-600 text-white rounded-lg text-sm font-semibold hover:bg-brand-purple-700 transition-colors disabled:opacity-50 flex-shrink-0">
                  {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Scale className="w-4 h-4" />}
                  Dar rol liquidador
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
