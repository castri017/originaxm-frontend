import { normalize } from './format';
import type { CatalogProductOption, CreditSale } from './types';

type ProductRef = { productId: string | null; productName: string };

/** Mismo producto: por id si ambos están relacionados con el catálogo; si no, por nombre. */
export const sameProduct = (a: ProductRef, b: ProductRef) =>
  a.productId && b.productId ? a.productId === b.productId : normalize(a.productName.trim()) === normalize(b.productName.trim());

/** Termos sin vender del producto elegido (del catálogo o escrito a mano), del más antiguo al más reciente. */
export function unsoldOf(unsold: CreditSale[], product: CatalogProductOption | null, text: string): CreditSale[] {
  const wanted = { productId: product?.id ?? null, productName: product?.name ?? text };
  if (!wanted.productName.trim()) return [];
  return unsold.filter(s => sameProduct(s, wanted)).sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate));
}

export interface AvailableProduct {
  key: string;
  /** Producto relacionado con el catálogo; null si la compra se registró con el nombre escrito a mano. */
  product: CatalogProductOption | null;
  name: string;
  image: string;
  units: number;
}

/** Productos que se pueden vender ya: los comprados y sin vender, una fila por producto con sus unidades. */
export function availableProducts(unsold: CreditSale[], products: CatalogProductOption[]): AvailableProduct[] {
  const groups: { sale: CreditSale; units: number }[] = [];
  // Primero los relacionados con el catálogo, para que uno escrito a mano con el mismo nombre se sume a ellos.
  for (const sale of [...unsold].sort((a, b) => Number(!a.productId) - Number(!b.productId))) {
    const group = groups.find(g => sameProduct(g.sale, sale));
    if (group) group.units++;
    else groups.push({ sale, units: 1 });
  }
  return groups.map(({ sale, units }) => {
    const product = !sale.productId ? null
      : products.find(p => p.id === sale.productId)
        ?? { id: sale.productId, name: sale.productName, productCode: sale.productCode, images: [sale.productImage] };
    return { key: sale.id, product, name: product?.name ?? sale.productName, image: product?.images?.[0] ?? sale.productImage, units };
  });
}
