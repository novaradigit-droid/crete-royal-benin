import { WHATSAPP_NUMBER, type Order, type PaymentMethod } from '../types.ts';

export function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat('fr-FR').format(Math.round(amount))} FCFA`;
}

export function formatPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'MTN_MOMO':
      return 'MTN Mobile Money (MoMo)';
    case 'CELTIS_MONEY':
      return 'Celtis Money';
    case 'WHATSAPP_CASH':
      return 'Paiement à la livraison / Confirmation WhatsApp';
    default:
      return method;
  }
}

export function isSafeAssetUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function buildWhatsAppOrderUrl(order: Order): string {
  const itemsLines = (order.items || [])
    .map(
      (item) =>
        `• ${item.product_name} × ${item.quantity} (${formatFcfa(item.unit_price_fcfa)}/u) = ${formatFcfa(item.line_total_fcfa)}`
    )
    .join('\n');

  const lines = [
    `Bonjour CRÊTE ROYAL, je confirme ma commande :`,
    ``,
    `Référence : ${order.reference}`,
    `Client : ${order.customer_name}`,
    `Téléphone : ${order.customer_phone}`,
    `Adresse : ${order.delivery_address} (${order.city_neighborhood})`,
    `Zone : ${order.delivery_zone}`,
    ``,
    `Produits commandés :`,
    itemsLines,
    ``,
    `Sous-total : ${formatFcfa(order.subtotal_fcfa)}`,
    `Frais de livraison : ${order.delivery_fee_fcfa === 0 ? 'Gratuit' : formatFcfa(order.delivery_fee_fcfa)}`,
    `Montant total : ${formatFcfa(order.total_fcfa)}`,
    `Mode de paiement : ${formatPaymentMethodLabel(order.payment_method)}`,
    `Statut paiement : ${order.payment_status}`,
  ];

  if (order.notes) {
    lines.push(`Instructions : ${order.notes}`);
  }

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
}
