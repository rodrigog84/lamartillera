import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

// Rutas donde no se exige aceptar la política (para poder leerla / aceptarla / entrar como admin)
const PRIVACY_EXEMPT = [PRIVACY_ACCEPT_PATH, PRIVACY_POLICY_PATH, '/login', '/admin'];

/**
 * Valida la sesión al arrancar y obliga a autorizar el uso de datos (Ley 21.719)
 * a cualquier usuario autenticado que aún no lo haya hecho (p. ej. alta con Google desde "Ingresar").
 */
function PrivacyGate() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const refresh = () => { initUserSession().finally(() => setVersion(v => v + 1)); };
    refresh();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      // setTimeout evita llamar a supabase dentro del callback de auth (riesgo de bloqueo)
      if (event === 'SIGNED_IN') setTimeout(refresh, 0);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const user = getCurrentUser();
    if (user && user.privacyAccepted === false && !user.isAdmin && !PRIVACY_EXEMPT.includes(pathname)) {
      navigate(`${PRIVACY_ACCEPT_PATH}?next=${encodeURIComponent(pathname + search)}`, { replace: true });
    }
  }, [pathname, search, version, navigate]);

  return null;
}
import Layout from './components/layout/Layout';
import HomePage from './pages/HomePage';
import AuctionsPage from './pages/AuctionsPage';
import AuctionDetailPage from './pages/AuctionDetailPage';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import AdminPage from './pages/AdminPage';
import LoginPage from './pages/LoginPage';
import HowItWorksPage from './pages/HowItWorksPage';
import AdjudicatedPage from './pages/AdjudicatedPage';
import NotFoundPage from './pages/NotFoundPage';
import UserRegisterPage from './pages/UserRegisterPage';
import UserLoginPage from './pages/UserLoginPage';
import UserDashboardPage from './pages/UserDashboardPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import SellPage from './pages/SellPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import AcceptPrivacyPage from './pages/AcceptPrivacyPage';
import PaymentResultPage from './pages/PaymentResultPage';
import { initUserSession, getCurrentUser } from './utils/userAuth';
import { PRIVACY_ACCEPT_PATH, PRIVACY_POLICY_PATH } from './utils/privacy';
import { supabase } from './lib/supabase';
import { Loader2 } from 'lucide-react';

function ProtectedAdmin() {
  const [checking, setChecking] = useState(true);
  const [authed, setAuthed]     = useState(false);

  useEffect(() => {
    // Admin siempre verifica contra Supabase directamente (no mock)
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) { setChecking(false); return; }
      const { data: profile } = await supabase
        .from('profiles').select('is_admin').eq('id', session.user.id).maybeSingle();
      setAuthed(profile?.is_admin === true);
      setChecking(false);
    });
  }, []);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-purple-400" />
      </div>
    );
  }
  return authed ? <AdminPage /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <PrivacyGate />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/"              element={<HomePage />} />
          <Route path="/subastas"      element={<AuctionsPage />} />
          <Route path="/subastas/:id"  element={<AuctionDetailPage />} />
          <Route path="/como-funciona" element={<HowItWorksPage />} />
          <Route path="/adjudicados"   element={<AdjudicatedPage />} />
          <Route path="/vender"        element={<SellPage />} />
          <Route path="/nosotros"      element={<AboutPage />} />
          <Route path="/contacto"      element={<ContactPage />} />
          <Route path="*"              element={<NotFoundPage />} />
        </Route>
        <Route path="/login"     element={<LoginPage />} />
        <Route path="/admin"     element={<ProtectedAdmin />} />
        <Route path="/registro"             element={<UserRegisterPage />} />
        <Route path="/ingresar"             element={<UserLoginPage />} />
        <Route path="/mi-cuenta"            element={<UserDashboardPage />} />
        <Route path="/recuperar-contrasena" element={<ForgotPasswordPage />} />
        <Route path="/nueva-contrasena"     element={<ResetPasswordPage />} />
        <Route path={PRIVACY_POLICY_PATH}   element={<PrivacyPolicyPage />} />
        <Route path={PRIVACY_ACCEPT_PATH}   element={<AcceptPrivacyPage />} />
        <Route path="/pago/resultado"       element={<PaymentResultPage />} />
      </Routes>
    </BrowserRouter>
  );
}
