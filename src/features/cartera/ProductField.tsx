import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { money, normalize } from './format';
import { inputClass, labelClass, secondaryButton } from './styles';
import { ProductThumb } from './ui';
import type { CatalogProductOption } from './types';

interface Props {
  products: CatalogProductOption[];
  /** Producto del catálogo elegido, o null si no hay o se escribe a mano. */
  selected: CatalogProductOption | null;
  text: string;
  onSelect: (product: CatalogProductOption) => void;
  onTextChange: (text: string) => void;
}

/** Elige el producto en una cuadrícula de miniaturas. El buscador también sirve para escribir uno que no está en el catálogo. */
export default function ProductField({ products, selected, text, onSelect, onTextChange }: Props) {
  // Tras elegir o cambiar, el foco pasa al control que reemplaza al anterior; al abrir la ventana no se mueve.
  const [interacted, setInteracted] = useState(false);

  const visible = useMemo(() => {
    const words = normalize(text).split(/\s+/).filter(Boolean);
    return products
      .filter(p => {
        const haystack = normalize(`${p.name} ${p.productCode ?? ''}`);
        return words.every(w => haystack.includes(w));
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [products, text]);

  if (selected) {
    return (
      <div>
        <p className={labelClass}>Producto *</p>
        <div className="flex items-center gap-3 border border-gray-200 rounded-sm px-3 py-2.5">
          <ProductThumb src={selected.images?.[0] ?? ''} alt="" size="lg" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">{selected.name}</p>
            {!!selected.sellingPrice && <p className="text-xs text-gray-500">Precio en la tienda: {money(selected.sellingPrice)}</p>}
          </div>
          <button type="button" autoFocus={interacted} onClick={() => { setInteracted(true); onTextChange(''); }}
            aria-label={`Cambiar producto: ${selected.name}`} className={secondaryButton}>Cambiar</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <label className={labelClass} htmlFor="cartera-product">Producto *</label>
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
        <input id="cartera-product" value={text} onChange={e => onTextChange(e.target.value)} autoFocus={interacted}
          className={`${inputClass} pl-9`} placeholder="Busca en el catálogo o escribe otro producto" autoComplete="off" />
      </div>
      {visible.length > 0 && (
        <ul aria-label="Productos del catálogo"
          className="mt-2 grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto border border-gray-100 rounded-sm p-2">
          {visible.map(p => (
            <li key={p.id}>
              <button type="button" title={p.name} onClick={() => { setInteracted(true); onSelect(p); }}
                className="w-full h-full text-left p-1.5 border border-gray-100 rounded-sm hover:border-black focus-visible:outline-2 focus-visible:outline-black transition-colors">
                <ProductThumb src={p.images?.[0] ?? ''} alt="" size="fill" />
                <span className="mt-1.5 text-[11px] leading-tight font-medium text-gray-800 line-clamp-2">{p.name}</span>
                {!!p.sellingPrice && <span className="block mt-0.5 text-[11px] text-gray-500">{money(p.sellingPrice)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {text.trim() && (
        <p className="text-xs text-gray-400 mt-1">
          {visible.length > 0 ? 'Elige uno de la lista; si no, se guardará como producto escrito a mano.' : 'No está en el catálogo: se guardará como producto escrito a mano.'}
        </p>
      )}
    </div>
  );
}
