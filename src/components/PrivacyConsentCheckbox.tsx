import { PRIVACY_POLICY_PATH } from '../utils/privacy';

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
  id?: string;
}

/** Check de autorización de tratamiento de datos personales (Ley N° 21.719). */
export default function PrivacyConsentCheckbox({ checked, onChange, id = 'privacy-consent' }: Props) {
  return (
    <label htmlFor={id} className="flex items-start gap-3 cursor-pointer text-sm text-gray-600 leading-relaxed">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
        className="mt-1 w-4 h-4 flex-shrink-0 accent-brand-purple-500"
      />
      <span>
        He leído y acepto la{' '}
        <a
          href={PRIVACY_POLICY_PATH}
          target="_blank"
          rel="noopener noreferrer"
          onClick={e => e.stopPropagation()}
          className="text-brand-purple-600 font-medium hover:underline"
        >
          Política de Privacidad y Protección de Datos
        </a>{' '}
        y autorizo el tratamiento de mis datos personales conforme a la Ley N° 21.719. *
      </span>
    </label>
  );
}
