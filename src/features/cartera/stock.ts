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
