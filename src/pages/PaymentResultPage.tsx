import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle, Clock, Loader2 } from 'lucide-react';
import { verifyPayment } from '../lib/adjudicationsApi';

type Result = 'checking' | 'paid' | 'rejected' | 'pending' | 'expired' | 'error';

const MAX_ATTEMPTS = 6;
const RETRY_MS = 4000;

/** Página a la que Payku devuelve al pagador (urlreturn). */
export default function PaymentResultPage() {
  const [params] = useSearchParams();
  const adjudicationId = params.get('adj') ?? '';
  const expiredByPayku = params.get('message_error') === 'expired';

  const [result, setResult] = useState<Result>(expiredByPayku ? 'expired' : 'checking');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!adjudicationId || expiredByPayku) return;
    let cancelled = false;
    let attempt = 0;

    const check = async () => {
      attempt += 1;
      try {
        const r = await verifyPayment(adjudicationId);
        if (cancelled) return;
        if (r.status === 'pagado') return setResult('paid');
        if (r.lastPaymentStatus === 'rejected') return setResult('rejected');
        if (attempt < MAX_ATTEMPTS) {
          setTimeout(check, RETRY_MS);
        } else {
          setResult('pending');
        }
      } catch (e) {
        if (cancelled) return;
        setError((e as Error).message);
        setResult('error');
      }
    };
    check();
    return () => { cancelled = true; };
  }, [adjudicationId, expiredByPayku]);

  const view: Record<Result, { icon: React.ReactNode; title: string; text: string }> = {
    checking: {
      icon: <Loader2 className="w-8 h-8 animate-spin text-brand-purple-500" />,
      title: 'Confirmando tu pago…',
      text: 'Estamos verificando el resultado con Payku. No cierres esta ventana.',
    },
    paid: {
      icon: <CheckCircle className="w-8 h-8 text-green-600" />,
      title: '¡Pago recibido!',
      text: 'Confirmamos el pago de la diferencia de tu adjudicación. Te enviamos un correo y nuestro equipo te contactará para los siguientes pasos.',
    },
    rejected: {
      icon: <AlertCircle className="w-8 h-8 text-red-600" />,
      title: 'El pago no se completó',
      text: 'La transacción fue rechazada o cancelada. Puedes volver a intentarlo desde Mi cuenta mientras el plazo siga vigente.',
    },
    pending: {
      icon: <Clock className="w-8 h-8 text-amber-600" />,
      title: 'Pago en proceso',
      text: 'Aún no recibimos la confirmación del banco. Si pagaste, se reflejará en Mi cuenta en unos minutos y te llegará un correo.',
    },
    expired: {
      icon: <AlertCircle className="w-8 h-8 text-red-600" />,
      title: 'La orden de pago expiró',
      text: 'El plazo para pagar terminó. Escríbenos a contacto@lamartillera.cl para revisar tu caso.',
    },
    error: {
      icon: <AlertCircle className="w-8 h-8 text-red-600" />,
      title: 'No pudimos verificar el pago',
      text: 'Revisa el estado en Mi cuenta. Si el cobro aparece en tu banco, contáctanos.',
    },
  };

  const v = adjudicationId || expiredByPayku ? view[result] : view.error;

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-20">
      <div className="w-full max-w-md text-center">
        <Link to="/">
          <img src="/logo.png" alt="LaMartillera.cl" className="h-14 w-auto mx-auto mb-6" />
        </Link>
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
          <div className="w-16 h-16 bg-gray-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            {v.icon}
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">{v.title}</h1>
          <p className="text-gray-500 text-sm leading-relaxed">{v.text}</p>
          {error && <p className="text-xs text-red-500 mt-3">{error}</p>}
          {result !== 'checking' && (
            <Link
              to="/mi-cuenta"
              className="inline-block mt-6 px-6 py-3 bg-gradient-to-r from-brand-blue-500 to-brand-purple-500 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity text-sm"
            >
              Ir a Mi cuenta
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
