/**
 * Entrega local en Armenia, Quindío: el envío es gratis, no va con transportadora
 * y es la única ciudad donde se ofrece pago contra entrega (misma regla que la API).
 */
export function isLocalDelivery(department: string, city: string): boolean {
  return department === 'Quindío' && city === 'Armenia';
}
