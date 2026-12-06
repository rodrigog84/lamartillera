import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, ShieldCheck } from 'lucide-react';
import PrivacyConsentCheckbox from '../components/PrivacyConsentCheckbox';
import { acceptPrivacy, getCurrentUser, logoutUser } from '../utils/userAuth';

/** Pantalla obligatoria para usuarios que aún no autorizan el uso de sus datos. */
export default function AcceptPrivacyPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') ?? '/';
  const user = getCurrentUser();

  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!user) return <Navigate to="/ingresar" replace />;
  if (user.privacyAccepted !== false) return <Navigate to={next} replace />;

  const handleContinue = async () => {
    if (!accepted) {
      setError('Debes autorizar el uso de tus datos para continuar.');
      return;
    }
    setLoading(true);
    setError('');
    const { ok, error: err } = await acceptPrivacy();
    setLoading(false);
    if (!ok) {
      setError(err ?? 'No pudimos registrar tu autorización. Intenta nuevamente.');
      return;
    }
    navigate(next, { replace: true });
  };

  const handleCancel = async () => {
    await logoutUser();
    window.location.href = '/';
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-20">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/">
            <img src="/logo.png" alt="LaMartillera.cl" className="h-14 w-auto mx-auto mb-4" />
          </Link>
          <div className="w-14 h-14 bg-brand-purple-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <ShieldCheck className="w-7 h-7 text-brand-purple-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Protección de datos personales</h1>
          <p className="text-gray-500 text-sm mt-1">
            Para continuar necesitamos tu autorización para el tratamiento de tus datos.
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 space-y-5">
          <PrivacyConsentCheckbox checked={accepted} onChange={setAccepted} id="privacy-accept-page" />

          {error && <p className="text-red-500 text-sm bg-red-50 rounded-xl px-4 py-2.5">{error}</p>}

          <button
            type="button"
            onClick={handleContinue}
            disabled={loading}
            className="w-full py-3 bg-gradient-to-r from-brand-blue-500 to-brand-purple-500 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-70 flex items-center justify-center gap-2"
          >
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Guardando...</> : 'Aceptar y continuar'}
          </button>

          <button
            type="button"
            onClick={handleCancel}
            className="w-full text-sm text-gray-500 hover:text-gray-800 transition-colors"
          >
            No acepto — cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}
