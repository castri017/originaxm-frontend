import { useState } from 'react';
import { AlertCircle, Loader2, Trash2 } from 'lucide-react';
import AccessoriesCard from './AccessoriesCard';
import { carteraApi } from './api';
import { dayOf, formatDay, money } from './format';
import { inputClass, labelClass, parseMoney, primaryButton, secondaryButton } from './styles';
import VerifyDeleteModal from './VerifyDeleteModal';
import type { AccessorySale, CashAccount, CashMovement, CreditSale } from './types';

interface Props {
  account: CashAccount | null;
  /** Ventas y compras de la cartera, para decir qué se borra al eliminar una compra. */
  sales: CreditSale[];
  accessorySales: AccessorySale[];
  onSaved: (account: CashAccount) => void;
  /** Tras registrar un accesorio o eliminar un movimiento, para recargar la cartera. */
  onRecordsChanged: (message: string) => void;
}

const isDeletable = (m: CashMovement) =>
  (m.kind === 'Accesorio' && !!m.recordId)
  || (!!m.parentId && (m.kind === 'Compra' || ((m.kind === 'Abono' || m.kind === 'Interes' || m.kind === 'Capital') && !!m.recordId)));

const KIND_NAME: Record<CashMovement['kind'], string> = {
  Compra: 'compra', GMF: '4×1000', Abono: 'abono', Interes: 'recaudo de interés', Capital: 'pago de préstamo', Accesorio: 'venta de accesorio',
};

const KIND_LABEL: Partial<Record<CashMovement['kind'], string>> = {
  Interes: 'Interés', Capital: 'Pago', Accesorio: 'Venta',
};

/** Qué se borra con cada movimiento. La compra es el mismo registro que la venta: se van juntas. */
function deleteDescription(m: CashMovement, sales: CreditSale[]): string {
  const what = `${money(Math.abs(m.amount))} del ${formatDay(m.date)} (${m.description.replace(/ · $/, '')})`;
  if (m.kind === 'Interes') return `Se eliminará el recaudo de ${what}. El préstamo vuelve a quedar con ese interés pendiente.`;
  if (m.kind === 'Capital') return `Se eliminará el pago de ${what}. El préstamo vuelve a deber ese valor y el saldo esperado de Nequi baja.`;
  if (m.kind === 'Accesorio') return `Se eliminará la venta de ${what}. El saldo esperado de Nequi baja en ese valor.`;
  if (m.kind === 'Abono') return `Se eliminará el abono de ${what}. La venta vuelve a quedar con ese saldo por cobrar.`;

  const sale = sales.find(s => s.id === m.parentId);
  const payments = sale?.paymentCount
    ? ` y ${sale.paymentCount === 1 ? 'su abono' : `sus ${sale.paymentCount} abonos`} por ${money(sale.amountPaid)}` : '';
  const record = !sale ? 'También se borra su registro en Ventas, con los abonos que tenga.'
    : sale.customerName ? `También se borra de Ventas la venta a ${sale.customerName}${payments}.`
    : 'También se borra de Ventas, donde está sin vender.';
  return `Se eliminará la compra de ${what} y su 4×1000. ${record}`;
}

/** El saldo inicial puede quedar negativo tras un ajuste: se conserva el signo. */
const parseSigned = (text: string) => (text.trim().startsWith('-') ? -parseMoney(text) : parseMoney(text));

/**
 * Pone el saldo real de hoy. Corrige el saldo inicial por la diferencia y deja la fecha de corte como está:
 * así los movimientos ya registrados, incluidos los de hoy, no se cuentan dos veces.
 */
function UpdateBalance({ account, onSaved }: { account: CashAccount; onSaved: (account: CashAccount) => void }) {
  const [open, setOpen] = useState(false);
  const [real, setReal] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const filled = /\d/.test(real);
  const difference = parseMoney(real) - account.expectedBalance;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!filled) { setError('Escribe el saldo que muestra Nequi.'); return; }
    setSaving(true);
    setError('');
    try {
      // Se parte de la cuenta al día, por si se registró algo desde que se abrió esta pantalla.
      const current = await carteraApi.nequi();
      const initial = Math.round(current.initialBalance + parseMoney(real) - current.expectedBalance);
      const saved = await carteraApi.updateNequi(initial, dayOf(current.startDate)!);
      setOpen(false);
      setReal('');
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el saldo.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className={`${secondaryButton} w-full mt-4`}>Actualizar saldo</button>;
  }

  return (
    <form onSubmit={save} noValidate className="mt-4 pt-4 border-t border-gray-100 space-y-3">
      <div>
        <label className={labelClass} htmlFor="nequi-real">Saldo real en Nequi hoy</label>
        <input id="nequi-real" inputMode="numeric" value={real} onChange={e => setReal(e.target.value)} className={inputClass} autoFocus autoComplete="off" />
        <p className="text-xs text-gray-500 mt-1">
          {!filled ? 'Escribe el saldo que ves en la app. Tus movimientos no cambian.'
            : Math.round(difference) === 0 ? 'Coincide con el saldo esperado.'
            : `Hay ${money(Math.abs(difference))} ${difference > 0 ? 'más' : 'menos'} de lo esperado. Se ajusta el saldo inicial; tus movimientos no cambian.`}
        </p>
      </div>
      {error && <p role="alert" className="flex items-center gap-2 text-sm text-red-600"><AlertCircle className="w-4 h-4" /> {error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => { setOpen(false); setError(''); }} disabled={saving} className={`${secondaryButton} flex-1`}>Cancelar</button>
        <button type="submit" disabled={saving} className={`${primaryButton} flex-1`}>
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Actualizar
        </button>
      </div>
    </form>
  );
}

/**
 * Cuenta Nequi: desde la fecha de corte, resta cada compra en Amazon más su 4×1000 y suma los abonos,
 * los intereses y pagos de préstamos y las ventas de accesorios que entraron por Nequi. Lo anterior a la fecha de corte ya está en el saldo inicial.
 */
export default function NequiPanel({ account, sales, accessorySales, onSaved, onRecordsChanged }: Props) {
  const [deleting, setDeleting] = useState<CashMovement | null>(null);
  const [initial, setInitial] = useState(account ? String(account.initialBalance) : '');
  const [startDate, setStartDate] = useState(dayOf(account?.startDate) ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!account) {
    return <div className="flex items-center justify-center py-16 text-gray-400"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Cargando cuenta Nequi...</div>;
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate) { setError('Indica la fecha de corte.'); return; }
    setSaving(true);
    setError('');
    try {
      onSaved(await carteraApi.updateNequi(parseSigned(initial), startDate));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    } finally {
      setSaving(false);
    }
  };

  const rows: [string, number, string][] = [
    ['Saldo inicial', account.initialBalance, ''],
    ['Compras en Amazon', -account.purchasesOut, 'text-red-600'],
    [`4×1000 (${(account.gmfRate * 1000).toLocaleString('es-CO')} por mil)`, -account.gmfOut, 'text-red-600'],
    ['Abonos recibidos por Nequi', account.paymentsIn, 'text-emerald-600'],
    ['Intereses de préstamos por Nequi', account.interestIn ?? 0, 'text-emerald-600'],
    ['Pagos de préstamos', account.loanCapitalIn ?? 0, 'text-emerald-600'],
    ['Ventas de accesorios', account.accessoriesIn ?? 0, 'text-emerald-600'],
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)] gap-6">
      <div className="space-y-4">
        <AccessoriesCard accessorySales={accessorySales} startDate={account.startDate} onSaved={onRecordsChanged} />

        <form onSubmit={save} noValidate className="bg-white border border-gray-100 rounded-sm p-5 space-y-4 shadow-sm">
          <h3 className="text-sm font-extrabold text-black">Punto de partida</h3>
          <div>
            <label className={labelClass} htmlFor="nequi-initial">Saldo inicial en Nequi</label>
            <input id="nequi-initial" inputMode="numeric" value={initial} onChange={e => setInitial(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="nequi-start">Fecha de corte</label>
            <input id="nequi-start" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className={inputClass} />
            <p className="text-xs text-gray-400 mt-1">El día en que Nequi tenía ese saldo. Solo cuentan los movimientos desde ese día.</p>
          </div>
          {error && <p role="alert" className="flex items-center gap-2 text-sm text-red-600"><AlertCircle className="w-4 h-4" /> {error}</p>}
          <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Guardar
          </button>
        </form>

        <div className="bg-white border border-gray-100 rounded-sm p-5 shadow-sm">
          <dl className="space-y-2 text-sm">
            {rows.map(([label, value, color]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-gray-600">{label}</dt>
                <dd className={`font-semibold ${color}`}>{money(value)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 pt-2 border-t border-gray-100">
              <dt className="font-extrabold text-black">Saldo esperado</dt>
              <dd className="font-extrabold text-black text-lg">{money(account.expectedBalance)}</dd>
            </div>
          </dl>
          <p className="text-xs text-gray-400 mt-3">Compáralo con el saldo real de la app de Nequi. Si no cuadra, falta registrar un abono, un recaudo de interés, un pago de préstamo, un accesorio o una compra.</p>
          <UpdateBalance account={account} onSaved={saved => {
            setInitial(String(saved.initialBalance));
            setStartDate(dayOf(saved.startDate) ?? '');
            onSaved(saved);
          }} />
        </div>
      </div>

      <div className="bg-white border border-gray-100 rounded-sm shadow-sm">
        <h3 className="text-sm font-extrabold text-black px-5 pt-5 pb-3">Movimientos desde {formatDay(account.startDate)}</h3>
        {account.movements.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-gray-400">Aún no hay movimientos desde la fecha de corte.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {account.movements.map((m, i) => (
              <li key={i} className="flex flex-wrap sm:flex-nowrap items-center gap-x-2 sm:gap-x-3 gap-y-1 px-4 sm:px-5 py-2.5 text-sm">
                <span className="sm:w-28 shrink-0 text-xs text-gray-500">{formatDay(m.date)}</span>
                <span className="w-16 shrink-0 text-xs font-bold text-gray-500 uppercase">{KIND_LABEL[m.kind] ?? m.kind}</span>
                <span title={m.description} className="order-last basis-full sm:order-none sm:basis-0 sm:flex-1 min-w-0 truncate text-gray-700">{m.description}</span>
                <span className={`ml-auto shrink-0 font-semibold ${m.amount < 0 ? 'text-red-600' : 'text-emerald-600'}`}>{money(m.amount)}</span>
                <span className="w-10 shrink-0 flex justify-end">
                  {isDeletable(m) ? (
                    <button onClick={() => setDeleting(m)} aria-label={`Eliminar ${KIND_NAME[m.kind]}: ${m.description}`}
                      title="Eliminar" className="p-1.5 text-gray-400 hover:text-red-600 rounded-sm hover:bg-red-50 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ) : m.kind === 'GMF' ? (
                    <span title="Se elimina junto con su compra" className="text-[10px] text-gray-400 cursor-help">compra</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {deleting && (
        <VerifyDeleteModal
          title={`Eliminar ${KIND_NAME[deleting.kind]}`}
          description={deleteDescription(deleting, sales)}
          onConfirm={async code => {
            if (deleting.kind === 'Compra') await carteraApi.deleteSale(deleting.parentId!, code);
            else if (deleting.kind === 'Interes') await carteraApi.deleteLoanPayment(deleting.parentId!, deleting.recordId!, code);
            else if (deleting.kind === 'Capital') await carteraApi.deleteLoanCapitalPayment(deleting.parentId!, deleting.recordId!, code);
            else if (deleting.kind === 'Accesorio') await carteraApi.deleteAccessorySale(deleting.recordId!, code);
            else await carteraApi.deletePayment(deleting.parentId!, deleting.recordId!, code);
            const amount = money(Math.abs(deleting.amount));
            setDeleting(null);
            onRecordsChanged(deleting.kind === 'Compra' ? `Compra de ${amount} eliminada.`
              : deleting.kind === 'Accesorio' ? `Venta de ${amount} eliminada.`
              : `${deleting.kind === 'Interes' ? 'Recaudo' : deleting.kind === 'Capital' ? 'Pago' : 'Abono'} de ${amount} eliminado.`);
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
