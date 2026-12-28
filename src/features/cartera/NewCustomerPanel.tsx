import { useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { carteraApi } from './api';
import { normalize } from './format';
import { inputClass, labelClass, secondaryButton } from './styles';
import type { RegisteredCustomer } from './types';

interface Props {
  initialName: string;
  registeredCustomers: RegisteredCustomer[];
  knownCustomerNames: string[];
  onCancel: () => void;
  onCreated: (customer: RegisteredCustomer) => void;
}

const sameName = (a: string, b: string) => normalize(a).trim().replace(/\s+/g, ' ') === normalize(b).trim().replace(/\s+/g, ' ');

/** Registra un cliente sin salir de la venta. Va dentro del formulario de la venta, por eso no es un <form>. */
export default function NewCustomerPanel({ initialName, registeredCustomers, knownCustomerNames, onCancel, onCreated }: Props) {
  const [firstName, setFirstName] = useState(initialName.trim());
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fullName = `${firstName} ${lastName}`.trim();
  const isRegistered = !!fullName && registeredCustomers.some(c => sameName(c.fullName || `${c.firstName} ${c.lastName}`, fullName));
  const hasLooseSales = !!fullName && !isRegistered && knownCustomerNames.some(n => sameName(n, fullName));

  const save = async () => {
    if (saving) return;
    if (!firstName.trim()) { setError('Indica el nombre del cliente.'); return; }
    setSaving(true);
    setError('');
    try {
      onCreated(await carteraApi.createCustomer({
        firstName: firstName.trim(), lastName: lastName.trim(), phone: phone.trim(), email: email.trim(),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el cliente.');
      setSaving(false);
    }
  };

  return (
    <div role="group" aria-label="Nuevo cliente" className="bg-gray-50 border border-gray-200 rounded-sm p-4 space-y-3"
      onKeyDown={e => {
        // Enter en un campo guarda el cliente, no la venta.
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement && !e.nativeEvent.isComposing) { e.preventDefault(); save(); }
      }}>
      <p className="text-sm font-bold">Nuevo cliente</p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass} htmlFor="new-customer-first">Nombre *</label>
          <input id="new-customer-first" value={firstName} onChange={e => setFirstName(e.target.value)} autoFocus autoComplete="off" className={`${inputClass} bg-white`} />
        </div>
        <div>
          <label className={labelClass} htmlFor="new-customer-last">Apellido</label>
          <input id="new-customer-last" value={lastName} onChange={e => setLastName(e.target.value)} autoComplete="off" className={`${inputClass} bg-white`} />
        </div>
        <div>
          <label className={labelClass} htmlFor="new-customer-phone">Teléfono</label>
          <input id="new-customer-phone" type="tel" value={phone} onChange={e => setPhone(e.target.value)} autoComplete="off" className={`${inputClass} bg-white`} />
        </div>
        <div>
          <label className={labelClass} htmlFor="new-customer-email">Correo</label>
          <input id="new-customer-email" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" className={`${inputClass} bg-white`} />
        </div>
      </div>
      {isRegistered && <p className="text-xs text-amber-700">Ya hay un cliente registrado con ese nombre. Si es la misma persona, cancela y elígela de la lista.</p>}
      {hasLooseSales && <p className="text-xs text-amber-700">Ese nombre ya tiene ventas en cartera sin cliente registrado. Si lo registras, esta venta quedará aparte de las anteriores.</p>}
      {error && <p role="alert" className="flex items-center gap-2 text-sm text-red-600"><AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={saving} className={secondaryButton}>Cancelar</button>
        <button type="button" onClick={save} disabled={saving}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-black text-white rounded-full hover:bg-gray-800 disabled:opacity-50">
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Guardar cliente
        </button>
      </div>
    </div>
  );
}
