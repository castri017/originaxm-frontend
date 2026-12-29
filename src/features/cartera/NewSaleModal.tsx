import { useMemo, useState } from 'react';
import { AlertCircle, Loader2, Plus } from 'lucide-react';
import { carteraApi } from './api';
import { dayOf, formatDay, money, normalize, todayInColombia } from './format';
import NewCustomerPanel from './NewCustomerPanel';
import ProductField from './ProductField';
import { inputClass, labelClass, parseMoney } from './styles';
import { Modal } from './ui';
import type { CatalogProductOption, CreditSale, RegisteredCustomer } from './types';

interface Props {
  unsold: CreditSale[];                  // termos ya comprados y sin vender
  products: CatalogProductOption[];
  registeredCustomers: RegisteredCustomer[];
  knownCustomerNames: string[];          // nombres ya usados en la cartera
  onCustomerCreated: (customer: RegisteredCustomer) => void;
  onClose: () => void;
  onSaved: () => void;
}

const customerLabel = (c: RegisteredCustomer) => c.fullName || `${c.firstName} ${c.lastName}`.trim();

/**
 * Venta nueva con lo esencial. Se registra como tipo Normal, cobrada con abonos, y con la misma fecha
 * de compra y de venta; esos datos se cambian después en "Editar venta".
 * Si el producto ya está comprado y sin vender, se vende ese termo en vez de registrar otra compra.
 */
export default function NewSaleModal({ unsold, products, registeredCustomers, knownCustomerNames, onCustomerCreated, onClose, onSaved }: Props) {
  const [product, setProduct] = useState<CatalogProductOption | null>(null);
  const [productText, setProductText] = useState('');
  const [customer, setCustomer] = useState('');   // "id:<cliente registrado>" o "name:<nombre usado en cartera>"
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [stockChoice, setStockChoice] = useState<string | null>(null);   // id del termo sin vender, 'new' = otra compra, null = sin elegir
  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [date, setDate] = useState(todayInColombia());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Termos de este producto que ya se compraron, del más antiguo al más reciente. Por defecto se vende el primero.
  const inStock = useMemo(() => {
    const name = normalize((product?.name ?? productText).trim());
    if (!name) return [];
    return unsold
      .filter(s => (product && s.productId ? s.productId === product.id : normalize(s.productName.trim()) === name))
      .sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate));
  }, [unsold, product, productText]);
  const stock = stockChoice === 'new' ? null : inStock.find(s => s.id === stockChoice) ?? inStock[0] ?? null;

  const buy = stock ? stock.purchasePrice : parseMoney(purchasePrice);
  const sell = parseMoney(sellingPrice);
  // Clientes de la cartera que solo tienen nombre: se ofrecen para que sus ventas sigan juntas.
  const registeredNames = new Set(registeredCustomers.map(c => normalize(customerLabel(c))));
  const looseNames = knownCustomerNames.filter(n => !registeredNames.has(normalize(n)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product && !productText) { setError('Selecciona el producto.'); return; }
    if (addingCustomer) { setError('Guarda el nuevo cliente o cancélalo antes de registrar la venta.'); return; }
    if (!customer) { setError('Selecciona el cliente.'); return; }
    if (!stock && !/\d/.test(purchasePrice)) { setError('Indica el precio de compra.'); return; }
    if (sell <= 0) { setError('Indica el precio de venta.'); return; }
    if (!date) { setError('Indica la fecha.'); return; }

    setSaving(true);
    setError('');
    try {
      const buyer = {
        customerId: customer.startsWith('id:') ? customer.slice(3) : null,
        customerName: customer.startsWith('name:') ? customer.slice(5) : null,
      };
      if (stock) {
        // Se lee completo para conservar su compra y sus notas, y para no pisar una venta hecha mientras tanto.
        const current = await carteraApi.sale(stock.id);
        if (current.status !== 'SinVender') throw new Error('Ese termo ya se vendió. Recarga la página y elige otro.');
        await carteraApi.updateSale(stock.id, {
          ...buyer,
          productId: current.productId,
          productName: current.productId ? null : current.productName,
          purchasePrice: current.purchasePrice,
          sellingPrice: sell,
          purchaseDate: dayOf(current.purchaseDate) ?? date,
          saleDate: date,
          type: current.type,
          collectionMethod: 'Abonos',
          voucherStatus: null,
          notes: [current.notes, notes.trim()].filter(Boolean).join(' · '),
        });
      } else await carteraApi.createSale({
        ...buyer,
        productId: product?.id ?? null,
        productName: product ? null : productText,
        purchasePrice: buy,
        sellingPrice: sell,
        purchaseDate: date,
        saleDate: date,
        type: 'Normal',
        collectionMethod: 'Abonos',
        voucherStatus: null,
        notes: notes.trim(),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la venta.');
      setSaving(false);
    }
  };

  return (
    <Modal title="Nueva Venta a Crédito" onClose={onClose} busy={saving}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ProductField products={products} selected={product} text={productText}
          onSelect={p => { setProduct(p); setProductText(''); setStockChoice(null); }}
          onTextChange={text => { setProduct(null); setProductText(text); setStockChoice(null); }} />

        {inStock.length > 0 && (
          <div className="px-3 py-3 bg-amber-50 border border-amber-100 rounded-sm">
            <label className={labelClass} htmlFor="new-sale-stock">Ya lo tienes sin vender</label>
            <select id="new-sale-stock" value={stock?.id ?? 'new'} onChange={e => setStockChoice(e.target.value)} className={`${inputClass} bg-white`}>
              {inStock.map(s => (
                <option key={s.id} value={s.id}>Vender el comprado el {formatDay(s.purchaseDate)} por {money(s.purchasePrice)}</option>
              ))}
              <option value="new">Es otra unidad: registrar una compra nueva</option>
            </select>
            <p className="text-xs text-gray-600 mt-1.5">
              {stock ? 'Sale de "Sin vender" y no se cuenta otra compra.' : 'Se suma otra compra y el termo que ya tienes sigue en "Sin vender".'}
            </p>
          </div>
        )}

        {addingCustomer ? (
          <NewCustomerPanel initialName="" registeredCustomers={registeredCustomers} knownCustomerNames={knownCustomerNames}
            onCancel={() => { setAddingCustomer(false); setError(''); }}
            onCreated={c => { onCustomerCreated(c); setCustomer(`id:${c.id}`); setAddingCustomer(false); setError(''); }} />
        ) : (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider" htmlFor="new-sale-customer">Cliente *</label>
              <button type="button" onClick={() => setAddingCustomer(true)}
                className="flex items-center gap-1 text-[11px] font-bold text-black hover:opacity-60 uppercase tracking-wider">
                <Plus className="w-3 h-3" aria-hidden="true" /> Nuevo cliente
              </button>
            </div>
            <select id="new-sale-customer" value={customer} onChange={e => setCustomer(e.target.value)} className={`${inputClass} bg-white`}>
              <option value="">— Selecciona un cliente —</option>
              {registeredCustomers.map(c => <option key={c.id} value={`id:${c.id}`}>{customerLabel(c)}</option>)}
              {looseNames.length > 0 && (
                <optgroup label="En cartera, sin registrar">
                  {looseNames.map(n => <option key={n} value={`name:${n}`}>{n}</option>)}
                </optgroup>
              )}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass} htmlFor="new-sale-buy">Precio compra *</label>
            <input id="new-sale-buy" inputMode="numeric" value={stock ? String(stock.purchasePrice) : purchasePrice} onChange={e => setPurchasePrice(e.target.value)} disabled={!!stock} className={inputClass} placeholder="0" />
          </div>
          <div>
            <label className={labelClass} htmlFor="new-sale-sell">Precio venta *</label>
            <input id="new-sale-sell" inputMode="numeric" value={sellingPrice} onChange={e => setSellingPrice(e.target.value)} className={inputClass} placeholder="0" />
          </div>
        </div>
        {sell > 0 && (
          <p className="text-xs text-gray-500">
            Ganancia: <span className={`font-bold ${sell >= buy ? 'text-emerald-600' : 'text-red-600'}`}>{money(sell - buy)}</span>
          </p>
        )}

        <div>
          <label className={labelClass} htmlFor="new-sale-date">Fecha</label>
          <input id="new-sale-date" type="date" value={date} onChange={e => setDate(e.target.value)} className={inputClass} />
        </div>

        <div>
          <label className={labelClass} htmlFor="new-sale-notes">Notas</label>
          <textarea id="new-sale-notes" rows={2} value={notes} onChange={e => setNotes(e.target.value)} className={`${inputClass} block resize-none`} placeholder="Opcional..." />
        </div>

        {error && (
          <p role="alert" className="flex items-center gap-2 text-sm text-red-600">
            <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
          </p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} disabled={saving}
            className="px-5 py-2.5 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-sm uppercase tracking-wider">Cancelar</button>
          <button type="submit" disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-black hover:bg-gray-800 disabled:bg-gray-400 rounded-sm uppercase tracking-wider">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Registrar
          </button>
        </div>
      </form>
    </Modal>
  );
}
