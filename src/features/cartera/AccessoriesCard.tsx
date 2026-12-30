import { useMemo, useState } from 'react';
import { AlertCircle, Loader2, Plus } from 'lucide-react';
import { carteraApi } from './api';
import { dayOf, formatDay, money, normalize, todayInColombia } from './format';
import { inputClass, labelClass, parseMoney, primaryButton } from './styles';
import type { AccessorySale } from './types';

interface Props {
  accessorySales: AccessorySale[];
  /** Fecha de corte de Nequi: lo anterior ya está en el saldo inicial y no se suma. */
  startDate: string;
  onSaved: (message: string) => void;
}

/** Siempre se puede elegir, aunque aún no se haya vendido ninguna. */
const DEFAULT_ITEM = 'Gomas';
const OTHER = '__otro__';

const onlyDigits = (text: string) => text.replace(/\D/g, '');

/**
 * Accesorios que no están en el catálogo (gomas, etc.) y se cobran por Nequi: se elige cuál se vendió
 * y el valor entra al saldo esperado. Los que ya se han vendido quedan en la lista con su último precio como guía.
 */
export default function AccessoriesCard({ accessorySales, startDate, onSaved }: Props) {
  const cutoff = dayOf(startDate) ?? '';

  // Las ventas llegan de la más reciente a la más antigua: la primera de cada accesorio trae su último precio.
  const lastPrices = useMemo(() => {
    const prices = new Map<string, number>();
    for (const s of accessorySales) if (!prices.has(s.itemName)) prices.set(s.itemName, s.unitPrice);
    return prices;
  }, [accessorySales]);

  const items = useMemo(() => {
    const names = [...lastPrices.keys()].sort((a, b) => a.localeCompare(b, 'es'));
    return names.some(n => normalize(n) === normalize(DEFAULT_ITEM)) ? names : [DEFAULT_ITEM, ...names];
  }, [lastPrices]);

  const sold = useMemo(() => {
    const groups = new Map<string, { quantity: number; total: number }>();
    for (const s of accessorySales) {
      if ((dayOf(s.saleDate) ?? '') < cutoff) continue;
      const g = groups.get(s.itemName) ?? { quantity: 0, total: 0 };
      groups.set(s.itemName, { quantity: g.quantity + s.quantity, total: g.total + s.total });
    }
    return [...groups].sort((a, b) => b[1].total - a[1].total);
  }, [accessorySales, cutoff]);

  const [chosen, setChosen] = useState('');
  const [newName, setNewName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [price, setPrice] = useState('');
  const [date, setDate] = useState(todayInColombia());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Si se eliminó la última venta del accesorio elegido, ya no está en la lista: se vuelve al primero.
  const selected = chosen === OTHER || items.includes(chosen) ? chosen : items[0];
  const isNew = selected === OTHER;
  const lastPrice = lastPrices.get(selected);
  const units = parseMoney(quantity);
  const total = units * parseMoney(price);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const itemName = (isNew ? newName : selected).trim();
    if (!itemName) { setError('Escribe el nombre del accesorio.'); return; }
    if (units < 1) { setError('Indica cuántas unidades vendiste.'); return; }
    if (parseMoney(price) <= 0) { setError('Indica el valor de cada unidad.'); return; }
    if (!date || date > todayInColombia()) { setError('Indica una fecha de venta que no sea futura.'); return; }
    if (date < cutoff) {
      setError(`Una venta anterior al ${formatDay(startDate)} ya está en el saldo inicial de Nequi.`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = await carteraApi.createAccessorySale({ itemName, quantity: units, unitPrice: parseMoney(price), saleDate: date });
      setChosen(saved.itemName);
      setNewName('');
      setQuantity('1');
      setPrice('');
      setDate(todayInColombia());
      onSaved(`${saved.itemName}: ${money(saved.total)} sumados a Nequi.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la venta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="accessories-title" className="bg-white border border-gray-100 rounded-sm p-5 shadow-sm">
      <h3 id="accessories-title" className="text-sm font-extrabold text-black">Venta de accesorios</h3>
      <p className="text-xs text-gray-400 mt-1">Gomas y otros que no están en el catálogo. Lo que registres suma al saldo esperado de Nequi.</p>

      <form onSubmit={handleSubmit} noValidate className="space-y-4 mt-4">
        <div>
          <label className={labelClass} htmlFor="acc-item">Accesorio</label>
          <select id="acc-item" value={selected} onChange={e => { setChosen(e.target.value); setPrice(''); }} className={`${inputClass} bg-white`}>
            {items.map(name => <option key={name} value={name}>{name}</option>)}
            <option value={OTHER}>Otro accesorio…</option>
          </select>
        </div>
        {isNew && (
          <div>
            <label className={labelClass} htmlFor="acc-name">Nombre del accesorio</label>
            <input id="acc-name" value={newName} onChange={e => setNewName(e.target.value)} maxLength={100}
              className={inputClass} placeholder="Ej. goma para vaso 40 oz" autoComplete="off" autoFocus />
          </div>
        )}
        <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3">
          <div>
            <label className={labelClass} htmlFor="acc-quantity">Cantidad</label>
            <input id="acc-quantity" inputMode="numeric" value={quantity} onChange={e => setQuantity(onlyDigits(e.target.value))} className={inputClass} autoComplete="off" />
          </div>
          <div>
            <label className={labelClass} htmlFor="acc-price">Valor de cada una</label>
            <input id="acc-price" inputMode="numeric" value={price} onChange={e => setPrice(onlyDigits(e.target.value))} className={inputClass}
              placeholder={lastPrice ? `Último: ${money(lastPrice)}` : undefined} autoComplete="off" />
          </div>
        </div>
        <div>
          <label className={labelClass} htmlFor="acc-date">Fecha</label>
          <input id="acc-date" type="date" value={date} min={cutoff} max={todayInColombia()} onChange={e => setDate(e.target.value)} className={inputClass} />
        </div>
        {error && <p role="alert" className="flex items-center gap-2 text-sm text-red-600"><AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}</p>}
        <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          {total > 0 ? `Sumar ${money(total)} a Nequi` : 'Sumar a Nequi'}
        </button>
      </form>

      {sold.length > 0 && (
        <dl className="mt-5 pt-4 border-t border-gray-100 space-y-2 text-sm">
          {sold.map(([name, g]) => (
            <div key={name} className="flex justify-between gap-3">
              <dt className="min-w-0 truncate text-gray-600" title={name}>{name} <span className="text-gray-400">× {g.quantity}</span></dt>
              <dd className="shrink-0 font-semibold text-emerald-600">{money(g.total)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
