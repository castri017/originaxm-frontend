import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { normalize } from './format';
import { labelClass } from './styles';
import { ProductThumb } from './ui';
import type { AvailableProduct } from './stock';
import type { CatalogProductOption } from './types';

interface Props {
  products: CatalogProductOption[];
  /** Producto del catálogo elegido, o null si no hay o está escrito a mano. */
  selected: CatalogProductOption | null;
  /** Nombre escrito a mano cuando no hay producto del catálogo. */
  text: string;
  /** Si se indica, la lista muestra solo estos y el catálogo completo queda a un clic. */
  available?: AvailableProduct[];
  onSelect: (product: CatalogProductOption) => void;
  onTextChange: (text: string) => void;
}

/** Lista desplegable del catálogo con la miniatura de cada producto. El buscador permite usar uno que no está en el catálogo. */
export default function ProductField({ products, selected, text, available, onSelect, onTextChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [wholeCatalog, setWholeCatalog] = useState(false);
  const onlyAvailable = !!available && !wholeCatalog;
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const visible = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    const rows: AvailableProduct[] = onlyAvailable ? available
      : products.map(p => ({ key: p.id, product: p, name: p.name, image: p.images?.[0] ?? '', units: 0 }));
    return rows
      .filter(r => {
        const haystack = normalize(`${r.name} ${r.product?.productCode ?? ''}`);
        return words.every(w => haystack.includes(w));
      })
      .sort((a, b) => a.name.trim().localeCompare(b.name.trim(), 'es'));
  }, [products, available, onlyAvailable, query]);

  const close = () => { setOpen(false); setQuery(''); buttonRef.current?.focus(); };
  const typed = query.trim();
  const name = selected?.name ?? text;

  return (
    <div ref={boxRef} className="relative" onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); close(); } }}>
      <p className={labelClass} id="cartera-product-label">Producto *</p>
      <button ref={buttonRef} type="button" onClick={() => { setOpen(o => !o); setWholeCatalog(false); }} aria-expanded={open}
        aria-labelledby="cartera-product-label cartera-product-value"
        className="w-full min-h-[46px] flex items-center gap-2.5 px-3 py-1.5 border border-gray-200 rounded-sm text-sm bg-white text-left focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-gray-400">
        {name && <ProductThumb key={selected?.id ?? 'manual'} src={selected?.images?.[0] ?? ''} alt="" size="sm" />}
        <span id="cartera-product-value" title={name} className={`flex-1 truncate ${name ? '' : 'text-gray-400'}`}>{name || '— Selecciona un producto —'}</span>
        <ChevronDown className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-sm shadow-lg">
          <input autoFocus value={query} onChange={e => setQuery(e.target.value)} aria-label="Buscar producto" placeholder="Buscar producto..."
            autoComplete="off" onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
            className="w-full px-3 py-2.5 border-b border-gray-100 text-sm focus:outline-none" />
          <ul aria-label={onlyAvailable ? 'Productos disponibles' : 'Productos del catálogo'} className="max-h-56 overflow-y-auto">
            {visible.map(r => (
              <li key={r.key}>
                <button type="button" title={r.name} onClick={() => { if (r.product) onSelect(r.product); else onTextChange(r.name); close(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-gray-50 focus-visible:bg-gray-100 focus:outline-none">
                  <ProductThumb src={r.image} alt="" size="sm" />
                  <span className="flex-1 text-sm truncate">{r.name}</span>
                  {onlyAvailable && <span className="flex-shrink-0 text-xs text-gray-500">{r.units} {r.units === 1 ? 'disponible' : 'disponibles'}</span>}
                </button>
              </li>
            ))}
            {onlyAvailable && visible.length === 0 && (
              <li className="px-3 py-3 text-sm text-gray-500">{typed ? 'Ningún producto disponible coincide.' : 'No tienes productos disponibles para vender.'}</li>
            )}
            {!onlyAvailable && !typed && visible.length === 0 && <li className="px-3 py-3 text-sm text-gray-400">No hay productos del catálogo. Escribe el nombre.</li>}
            {!onlyAvailable && typed && (
              <li className="border-t border-gray-100">
                <button type="button" onClick={() => { onTextChange(typed); close(); }}
                  className="w-full px-3 py-2.5 text-left text-sm text-gray-600 hover:bg-gray-50 focus-visible:bg-gray-100 focus:outline-none">
                  Usar “{typed}” (fuera del catálogo)
                </button>
              </li>
            )}
          </ul>
          {available && (
            <button type="button" onClick={() => setWholeCatalog(w => !w)}
              className="w-full px-3 py-2.5 border-t border-gray-100 text-left text-xs font-bold text-gray-600 hover:bg-gray-50 focus-visible:bg-gray-100 focus:outline-none">
              {onlyAvailable ? 'Ver todo el catálogo' : 'Ver solo los disponibles'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
