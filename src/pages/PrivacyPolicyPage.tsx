import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { PRIVACY_VERSION } from '../utils/privacy';

const LOREM =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.';

const SECTIONS = [
  { title: '1. Responsable del tratamiento', body: LOREM },
  { title: '2. Datos personales que recopilamos', body: LOREM },
  { title: '3. Finalidades del tratamiento', body: LOREM },
  { title: '4. Base de licitud y consentimiento', body: LOREM },
  { title: '5. Comunicación y transferencia de datos', body: LOREM },
  { title: '6. Plazo de conservación', body: LOREM },
  { title: '7. Derechos de los titulares (acceso, rectificación, supresión, oposición, portabilidad y bloqueo)', body: LOREM },
  { title: '8. Medidas de seguridad', body: LOREM },
  { title: '9. Contacto', body: 'Para ejercer tus derechos o resolver dudas, escríbenos a contacto@lamartillera.cl.' },
];

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-3xl mx-auto">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Volver al inicio
        </Link>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 sm:p-10">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-11 h-11 bg-brand-purple-100 rounded-xl flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-brand-purple-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Política de Privacidad y Protección de Datos</h1>
              <p className="text-xs text-gray-400">Versión {PRIVACY_VERSION} · Ley N° 21.719</p>
            </div>
          </div>

          <div className="mt-5 mb-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm px-4 py-3">
            Texto de demostración. El contenido definitivo será reemplazado por la política oficial de La Martillera.
          </div>

          <div className="space-y-6">
            {SECTIONS.map(s => (
              <section key={s.title}>
                <h2 className="font-semibold text-gray-900 mb-2">{s.title}</h2>
                <p className="text-sm text-gray-600 leading-relaxed">{s.body}</p>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
