import { useMemo, useState } from 'react';
import { AlertCircle, Loader2, UserPlus } from 'lucide-react';
import { carteraApi } from './api';
import { dayOf, money, todayInColombia } from './format';
import NewCustomerPanel from './NewCustomerPanel';
import ProductField from './ProductField';
import { inputClass, labelClass, parseMoney, primaryButton, SALE_TYPE_LABEL } from './styles';
import { Modal } from './ui';
import type {
  CatalogProductOption, CollectionMethod, CreditSaleDetail, RegisteredCustomer, SaleInput, SaleType, VoucherStatus,
} from './types';

interface Props {
  sale: CreditSaleDetail | null;         // null = nueva
  /** "purchase": solo la compra del termo (queda sin vender). "sale": compra y venta a la vez, o editar. */
  mode?: 'sale' | 'purchase';
  products: CatalogProductOption[];
  registeredCustomers: RegisteredCustomer[];
  knownCustomerNames: string[];          // nombres ya usados en la cartera, para sugerirlos
  onCustomerCreated: (customer: RegisteredCustomer) => void;
  onClose: () => void;
  onSaved: () => void;
}

const customerLabel = (c: RegisteredCustomer) => c.fullName || `${c.firstName} ${c.lastName}`.trim();

export default function SaleFormModal({ sale, mode = 'sale', products, registeredCustomers, knownCustomerNames, onCustomerCreated, onClose, onSaved }: Props) {
  const purchaseOnly = mode === 'purchase';
  const [productText, setProductText] = useState(sale?.productName ?? '');
  const [productId, setProductId] = useState(sale?.productId ?? null);
  const [customerText, setCustomerText] = useState(sale?.customerName ?? '');
  const [customerId, setCustomerId] = useState(sale?.customerId ?? null);
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [type, setType] = useState<SaleType>(sale?.type ?? 'Normal');
  const [collection, setCollection] = useState<CollectionMethod>(sale?.collectionMethod ?? 'Abonos');
  const [voucher, setVoucher] = useState<VoucherStatus>(sale?.voucherStatus ?? 'Pendiente');
  const [purchasePrice, setPurchasePrice] = useState(sale ? String(sale.purchasePrice) : '');
  const [sellingPrice, setSellingPrice] = useState(sale ? String(sale.sellingPrice) : '');
  const [purchaseDate, setPurchaseDate] = useState(dayOf(sale?.purchaseDate) ?? todayInColombia());
  const [saleDate, setSaleDate] = useState(dayOf(sale?.saleDate) ?? (sale ? '' : todayInColombia()));
  const [notes, setNotes] = useState(sale?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Producto: el elegido en las miniaturas (por id, porque puede haber nombres repetidos). Si el texto coincide con uno del catálogo, se guarda relacionado; si no, como texto libre.
  const matchedProduct = useMemo(
    () => products.find(p => p.id === productId) ?? products.find(p => p.name.trim().toLowerCase() === productText.trim().toLowerCase()) ?? null,
    [products, productId, productText]);
  // Cliente: igual, contra los clientes registrados en la tienda.
  const matchedCustomer = useMemo(
    () => registeredCustomers.find(c => c.id === customerId) ?? registeredCustomers.find(c => customerLabel(c).toLowerCase() === customerText.trim().toLowerCase()) ?? null,
    [registeredCustomers, customerId, customerText]);

  const sold = !purchaseOnly && customerText.trim().length > 0;
  const buy = type === 'Bono' ? 0 : parseMoney(purchasePrice);
  const sell = type === 'Devolucion' ? 0 : parseMoney(sellingPrice);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productText.trim()) { setError('Indica el producto.'); return; }
    if (addingCustomer) { setError('Guarda el nuevo cliente o cancélalo antes de registrar la venta.'); return; }
    if (!purchaseOnly && !sale && !customerText.trim()) { setError('Indica el cliente. Si aún no lo vendes, usa "Registrar compra".'); return; }
    if (!purchaseOnly && sold && type !== 'Devolucion' && sell <= 0) { setError('Indica el valor de venta.'); return; }
    if (purchaseOnly && type !== 'Bono' && buy <= 0) { setError('Indica el valor de compra.'); return; }

    const input: SaleInput = {
      productId: matchedProduct?.id ?? null,
      productName: matchedProduct ? null : productText.trim(),
      customerId: purchaseOnly ? null : matchedCustomer?.id ?? null,
      customerName: purchaseOnly || matchedCustomer ? null : customerText.trim() || null,
      purchasePrice: buy,
      sellingPrice: sell,
      purchaseDate,
      saleDate: sold && saleDate ? saleDate : null,
      type,
      collectionMethod: collection,
      voucherStatus: type === 'Devolucion' ? voucher : null,
      notes: notes.trim(),
    };

    setSaving(true);
    setError('');
    try {
      if (sale) await carteraApi.updateSale(sale.id, input);
      else await carteraApi.createSale(input);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la venta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={purchaseOnly ? 'Registrar compra' : sale ? 'Editar venta' : 'Nueva venta'} onClose={onClose} busy={saving}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ProductField products={products} selected={matchedProduct} text={productText}
          onSelect={p => { setProductId(p.id); setProductText(p.name); }}
          onTextChange={text => { setProductId(null); setProductText(text); }} />

        {!purchaseOnly && addingCustomer && (
          <NewCustomerPanel
            initialName={matchedCustomer ? '' : customerText}
            registeredCustomers={registeredCustomers}
            knownCustomerNames={knownCustomerNames}
            onCancel={() => { setAddingCustomer(false); setError(''); }}
            onCreated={c => {
              onCustomerCreated(c);
              setCustomerId(c.id);
              setCustomerText(customerLabel(c));
              setAddingCustomer(false);
              setError('');
            }}
          />
        )}

        {!purchaseOnly && !addingCustomer && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className={labelClass.replace(' mb-1.5', '')} htmlFor="cartera-customer">Cliente{sale ? '' : ' *'}</label>
            <button type="button" onClick={() => setAddingCustomer(true)} className="flex items-center gap-1 text-xs font-bold hover:underline">
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" /> Nuevo cliente
            </button>
          </div>
          <input id="cartera-customer" list="cartera-customers" value={customerText} onChange={e => { setCustomerId(null); setCustomerText(e.target.value); }}
            className={inputClass} placeholder={sale ? 'Vacío = sin vender' : 'Escribe el nombre o elige un cliente registrado'} autoComplete="off" />
          <datalist id="cartera-customers">
            {registeredCustomers.map(c => <option key={c.id} value={customerLabel(c)}>Registrado</option>)}
            {knownCustomerNames
              .filter(n => !registeredCustomers.some(c => customerLabel(c).toLowerCase() === n.toLowerCase()))
              .map(n => <option key={n} value={n} />)}
          </datalist>
          <p className="text-xs text-gray-400 mt-1">
            {matchedCustomer ? 'Cliente registrado en la tienda.' : sold ? 'Cliente sin cuenta (solo el nombre).' : 'Sin cliente: queda como "sin vender".'}
          </p>
        </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="cartera-type">Tipo</label>
            <select id="cartera-type" value={type} onChange={e => setType(e.target.value as SaleType)} className={inputClass}>
              {(Object.keys(SALE_TYPE_LABEL) as SaleType[])
                .filter(t => !purchaseOnly || t !== 'Devolucion')
                .map(t => <option key={t} value={t}>{SALE_TYPE_LABEL[t]}</option>)}
            </select>
          </div>
          {type === 'Devolucion' ? (
            <div>
              <label className={labelClass} htmlFor="cartera-voucher">Bono de Amazon</label>
              <select id="cartera-voucher" value={voucher} onChange={e => setVoucher(e.target.value as VoucherStatus)} className={inputClass}>
                <option value="Pendiente">Pendiente</option>
                <option value="Recibido">Recibido</option>
                <option value="Usado">Usado</option>
              </select>
            </div>
          ) : purchaseOnly ? <div /> : (
            <div>
              <label className={labelClass} htmlFor="cartera-collection">Forma de cobro</label>
              <select id="cartera-collection" value={collection} onChange={e => setCollection(e.target.value as CollectionMethod)} className={inputClass}>
                <option value="Abonos">Abonos del cliente (1 mes)</option>
                <option value="Sistecredito">Sistecrédito (60 días)</option>
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="cartera-buy">Valor compra (Amazon)</label>
            <input id="cartera-buy" inputMode="numeric" value={type === 'Bono' ? '0' : purchasePrice}
              onChange={e => setPurchasePrice(e.target.value)} disabled={type === 'Bono'} className={inputClass} placeholder="0" />
            {type === 'Bono' && <p className="text-xs text-gray-400 mt-1">Comprado con bono: no salió dinero.</p>}
          </div>
          <div>
            <label className={labelClass} htmlFor="cartera-sell">{purchaseOnly ? 'Precio de venta previsto' : 'Valor venta'}</label>
            <input id="cartera-sell" inputMode="numeric" value={type === 'Devolucion' ? '0' : sellingPrice}
              onChange={e => setSellingPrice(e.target.value)} disabled={type === 'Devolucion'} className={inputClass} placeholder="0" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="cartera-buy-date">Fecha compra Amazon</label>
            <input id="cartera-buy-date" type="date" value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)} className={inputClass} />
          </div>
          {!purchaseOnly && <div>
            <label className={labelClass} htmlFor="cartera-sale-date">Fecha venta</label>
            <input id="cartera-sale-date" type="date" value={sold ? saleDate : ''} onChange={e => setSaleDate(e.target.value)}
              disabled={!sold} className={inputClass} />
            {sold && !saleDate && <p className="text-xs text-gray-400 mt-1">Sin fecha: vence contando desde la compra.</p>}
          </div>}
        </div>

        <div>
          <label className={labelClass} htmlFor="cartera-notes">Notas</label>
          <input id="cartera-notes" value={notes} onChange={e => setNotes(e.target.value)} className={inputClass}
            placeholder="Opcional" />
        </div>

        {type !== 'Devolucion' && sell > 0 && (
          <p className="text-sm text-gray-600">
            Ganancia: <span className="font-bold text-emerald-600">{money(sell - buy)}</span>
          </p>
        )}

        {error && (
          <p role="alert" className="flex items-center gap-2 text-sm text-red-600">
            <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
          </p>
        )}

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={saving} className={primaryButton}>
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} {purchaseOnly ? 'Registrar compra' : sale ? 'Guardar cambios' : 'Registrar venta'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
