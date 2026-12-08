import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  DELIVERY_ZONES,
  FREE_DELIVERY_THRESHOLD_FCFA,
  type CartItem,
  type Order,
  type PaymentConfigStatus,
  type PaymentMethod,
  type PaymentRecord,
} from '../types.ts';
import { buildWhatsAppOrderUrl, formatFcfa, formatPaymentMethodLabel } from '../utils/format.ts';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (productId: number, qty: number) => void;
  onRemoveItem: (productId: number) => void;
  onClearCart: () => void;
  onOrderCreated: () => void;
}

export default function CartCheckoutDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrderCreated,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmation'>('cart');
  const [deliveryZoneId, setDeliveryZoneId] = useState<string>(DELIVERY_ZONES[0].id);

  // Checkout form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [cityNeighborhood, setCityNeighborhood] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MTN_MOMO');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Persisted order receipt & Mobile Money state
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigStatus | null>(null);
  const [payerPhone, setPayerPhone] = useState('');
  const [initiatingPay, setInitiatingPay] = useState(false);
  const [verifyingPay, setVerifyingPay] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState<{
    type: 'info' | 'warning' | 'success' | 'error';
    text: string;
    missingVars?: string[];
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/payments/config-status')
      .then((r) => r.json())
      .then((data: PaymentConfigStatus) => setPaymentConfig(data))
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && items.length === 0 && step === 'checkout') {
      setStep('cart');
    }
  }, [isOpen, items.length, step]);

  if (!isOpen) return null;

  const selectedZone = DELIVERY_ZONES.find((z) => z.id === deliveryZoneId) || DELIVERY_ZONES[0];
  const subtotal = items.reduce((sum, i) => sum + i.product.price_fcfa * i.quantity, 0);
  const deliveryFee =
    items.length === 0 || selectedZone.fee_fcfa === 0 || subtotal >= FREE_DELIVERY_THRESHOLD_FCFA
      ? 0
      : selectedZone.fee_fcfa;
  const grandTotal = subtotal + deliveryFee;

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          deliveryAddress,
          cityNeighborhood,
          notes,
          deliveryZoneId,
          paymentMethod,
          items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
        }),
      });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error || 'Impossible d’enregistrer la commande.');
        return;
      }

      setCreatedOrder(data.order);
      setPayerPhone(data.order.customer_phone);
      setPaymentNotice(null);
      setStep('confirmation');
      onClearCart();
      onOrderCreated();
    } catch {
      setError('Erreur réseau lors de la création de la commande.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleInitiateMobileMoney = async () => {
    if (!createdOrder) return;
    const provider = createdOrder.payment_method;
    if (provider !== 'MTN_MOMO' && provider !== 'CELTIS_MONEY') return;

    setInitiatingPay(true);
    setPaymentNotice(null);
    try {
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderReference: createdOrder.reference,
          provider,
          payerPhone,
        }),
      });
      const data = (await res.json()) as {
        payment?: PaymentRecord;
        error?: string;
        code?: string;
        missingVars?: string[];
      };

      if (!res.ok) {
        setPaymentNotice({
          type: data.code === 'PROVIDER_NOT_CONFIGURED' ? 'warning' : 'error',
          text: data.error || 'Erreur lors de l’initiation du paiement.',
          missingVars: data.missingVars,
        });
        return;
      }

      if (data.payment) {
        setCreatedOrder((prev) =>
          prev
            ? {
                ...prev,
                payment_status: data.payment!.status,
                latest_payment: data.payment!,
              }
            : null
        );
        setPaymentNotice({
          type: 'info',
          text:
            data.payment.provider_message ||
            'Demande envoyée. Veuillez valider le paiement sur votre téléphone.',
        });
      }
    } catch {
      setPaymentNotice({
        type: 'error',
        text: 'Erreur de communication avec le serveur de paiement.',
      });
    } finally {
      setInitiatingPay(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!createdOrder?.latest_payment?.id) return;
    setVerifyingPay(true);
    try {
      const res = await fetch(`/api/payments/${createdOrder.latest_payment.id}/verify`);
      const data = (await res.json()) as { payment?: PaymentRecord; error?: string };
      if (!res.ok || !data.payment) {
        setPaymentNotice({
          type: 'error',
          text: data.error || 'Impossible de vérifier le statut du paiement.',
        });
        return;
      }
      setCreatedOrder((prev) =>
        prev
          ? {
              ...prev,
              payment_status: data.payment!.status,
              latest_payment: data.payment!,
            }
          : null
      );
      setPaymentNotice({
        type:
          data.payment.status === 'Paiement confirmé'
            ? 'success'
            : data.payment.status === 'Paiement échoué'
              ? 'error'
              : 'info',
        text: data.payment.provider_message || `Statut actuel : ${data.payment.status}`,
      });
    } catch {
      setPaymentNotice({
        type: 'error',
        text: 'Erreur réseau lors de la vérification.',
      });
    } finally {
      setVerifyingPay(false);
    }
  };

  const handleWhatsAppClick = () => {
    if (!createdOrder) return;
    fetch(`/api/orders/${encodeURIComponent(createdOrder.reference)}/whatsapp-opened`, {
      method: 'POST',
    }).catch(() => {});
  };

  const resetToCart = () => {
    setCreatedOrder(null);
    setPaymentNotice(null);
    setError(null);
    setStep('cart');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-stone-950/50 backdrop-blur-[2px]">
      <div
        className="w-full max-w-xl bg-white h-full flex flex-col shadow-2xl border-l border-stone-200"
        role="dialog"
        aria-modal="true"
        aria-label="Panier et commande CRÊTE ROYAL"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#C8102E]" />
            <h2 className="font-display text-lg font-extrabold text-stone-900">
              {step === 'cart' && 'Votre panier'}
              {step === 'checkout' && 'Finaliser la commande'}
              {step === 'confirmation' && 'Commande enregistrée'}
            </h2>
          </div>
          <button
            type="button"
            onClick={step === 'confirmation' ? resetToCart : onClose}
            aria-label="Fermer"
            className="p-2 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* STEP 1: CART */}
          {step === 'cart' && (
            <>
              {items.length === 0 ? (
                <div className="py-16 text-center space-y-4">
                  <div className="w-14 h-14 mx-auto rounded-full bg-stone-100 flex items-center justify-center text-stone-400">
                    <ShoppingBag className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-display font-bold text-stone-900 text-lg">
                      Votre panier est vide
                    </p>
                    <p className="text-sm text-stone-500">
                      Ajoutez nos poulets fermiers ou plateaux d’œufs frais pour commander.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2.5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold cursor-pointer"
                  >
                    Voir les produits
                  </button>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-stone-100">
                    {items.map(({ product, quantity }) => (
                      <div key={product.id} className="py-4 flex gap-4 items-center">
                        <div className="w-20 h-16 bg-stone-50 border border-stone-200 rounded-lg p-1 shrink-0 flex items-center justify-center">
                          <img
                            src={product.image_url}
                            alt={product.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <h3 className="font-display font-bold text-sm text-stone-900 truncate">
                            {product.name}
                          </h3>
                          <p className="text-xs font-mono tabular-nums text-stone-500 mt-0.5">
                            {formatFcfa(product.price_fcfa)} / unité
                          </p>

                          <div className="mt-2.5 flex items-center gap-2">
                            <div className="inline-flex items-center border border-stone-300 rounded-lg overflow-hidden">
                              <button
                                type="button"
                                aria-label={`Diminuer ${product.name}`}
                                onClick={() => onUpdateQty(product.id, quantity - 1)}
                                className="p-1.5 hover:bg-stone-100 text-stone-700 cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-3 text-xs font-mono tabular-nums font-bold text-stone-900">
                                {quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Augmenter ${product.name}`}
                                disabled={quantity >= product.stock}
                                onClick={() => onUpdateQty(product.id, quantity + 1)}
                                className="p-1.5 hover:bg-stone-100 text-stone-700 cursor-pointer disabled:opacity-40"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => onRemoveItem(product.id)}
                              aria-label={`Supprimer ${product.name}`}
                              className="p-1.5 text-stone-400 hover:text-[#C8102E] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono tabular-nums text-sm font-bold text-stone-900">
                            {formatFcfa(product.price_fcfa * quantity)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Delivery Zone Selector */}
                  <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-4 space-y-2.5">
                    <label htmlFor="cart-zone" className="block text-xs font-bold text-stone-700 uppercase tracking-wide">
                      Zone de livraison ou retrait
                    </label>
                    <select
                      id="cart-zone"
                      value={deliveryZoneId}
                      onChange={(e) => setDeliveryZoneId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg bg-white border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                    >
                      {DELIVERY_ZONES.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.label} ({z.fee_fcfa === 0 ? 'Gratuit' : formatFcfa(z.fee_fcfa)})
                        </option>
                      ))}
                    </select>
                    {subtotal < FREE_DELIVERY_THRESHOLD_FCFA && selectedZone.fee_fcfa > 0 && (
                      <p className="text-xs text-[#15803D]">
                        Ajoutez encore {formatFcfa(FREE_DELIVERY_THRESHOLD_FCFA - subtotal)} pour bénéficier de la livraison gratuite.
                      </p>
                    )}
                  </div>

                  {/* Summary Totals */}
                  <div className="border-t border-stone-200 pt-4 space-y-2 text-sm">
                    <div className="flex justify-between text-stone-600">
                      <span>Sous-total</span>
                      <span className="font-mono tabular-nums font-semibold text-stone-900">
                        {formatFcfa(subtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Frais de livraison</span>
                      <span className="font-mono tabular-nums font-semibold text-stone-900">
                        {deliveryFee === 0 ? 'Gratuit' : formatFcfa(deliveryFee)}
                      </span>
                    </div>
                    <div className="flex justify-between text-base font-extrabold text-stone-900 pt-2 border-t border-stone-100">
                      <span>Total général</span>
                      <span className="font-mono tabular-nums text-[#C8102E]">
                        {formatFcfa(grandTotal)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* STEP 2: CHECKOUT FORM (NO ACCOUNT REQUIRED) */}
          {step === 'checkout' && (
            <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-5">
              <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-4 space-y-1.5 text-sm">
                <div className="flex justify-between font-bold text-stone-900">
                  <span>Récapitulatif ({items.reduce((s, i) => s + i.quantity, 0)} article(s))</span>
                  <span className="font-mono tabular-nums text-[#C8102E]">{formatFcfa(grandTotal)}</span>
                </div>
                <p className="text-xs text-stone-500">
                  Sous-total : {formatFcfa(subtotal)} · Livraison ({selectedZone.label}) :{' '}
                  {deliveryFee === 0 ? 'Gratuit' : formatFcfa(deliveryFee)}
                </p>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label htmlFor="cust-name" className="block text-xs font-bold text-stone-700 mb-1.5">
                    Nom et prénom *
                  </label>
                  <input
                    id="cust-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ex : Koffi Mensah"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                  />
                </div>

                <div>
                  <label htmlFor="cust-phone" className="block text-xs font-bold text-stone-700 mb-1.5">
                    Numéro de téléphone (WhatsApp / Mobile Money) *
                  </label>
                  <input
                    id="cust-phone"
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Ex : +229 01XXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                  />
                </div>

                <div>
                  <label htmlFor="cust-city" className="block text-xs font-bold text-stone-700 mb-1.5">
                    Ville ou quartier *
                  </label>
                  <input
                    id="cust-city"
                    type="text"
                    required
                    value={cityNeighborhood}
                    onChange={(e) => setCityNeighborhood(e.target.value)}
                    placeholder="Ex : Cotonou, Fidjrossè"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                  />
                </div>

                <div>
                  <label htmlFor="cust-address" className="block text-xs font-bold text-stone-700 mb-1.5">
                    Adresse de livraison (repère précis) *
                  </label>
                  <input
                    id="cust-address"
                    type="text"
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Ex : Rue de la pharmacie, maison portail vert"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                  />
                </div>

                <div>
                  <label htmlFor="cust-notes" className="block text-xs font-bold text-stone-700 mb-1.5">
                    Instructions complémentaires (facultatif)
                  </label>
                  <textarea
                    id="cust-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Heure souhaitée, poulet nettoyé ou vif, etc."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                  />
                </div>
              </div>

              {/* Payment Method Selection */}
              <div className="space-y-2.5 pt-2">
                <span className="block text-xs font-bold text-stone-700 uppercase tracking-wide">
                  Moyen de paiement
                </span>

                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    paymentMethod === 'MTN_MOMO'
                      ? 'border-[#F5B700] bg-amber-50/50'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="MTN_MOMO"
                    checked={paymentMethod === 'MTN_MOMO'}
                    onChange={() => setPaymentMethod('MTN_MOMO')}
                    className="mt-1 accent-[#C8102E]"
                  />
                  <div className="flex-1 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-stone-900">MTN Mobile Money (MoMo)</span>
                      <span className="text-xs font-medium text-stone-500">
                        {paymentConfig?.mtnMomoConfigured ? 'API active' : 'Clés API requises'}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 mt-0.5">
                      Validation sécurisée sur votre téléphone (aucun code PIN demandé sur le site).
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    paymentMethod === 'CELTIS_MONEY'
                      ? 'border-[#C8102E] bg-red-50/40'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="CELTIS_MONEY"
                    checked={paymentMethod === 'CELTIS_MONEY'}
                    onChange={() => setPaymentMethod('CELTIS_MONEY')}
                    className="mt-1 accent-[#C8102E]"
                  />
                  <div className="flex-1 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-stone-900">Celtis Money</span>
                      <span className="text-xs font-medium text-stone-500">
                        {paymentConfig?.celtisConfigured ? 'API active' : 'Clés API requises'}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 mt-0.5">
                      Paiement marchand Celtis Money au Bénin via prestataire officiel.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    paymentMethod === 'WHATSAPP_CASH'
                      ? 'border-[#15803D] bg-emerald-50/40'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="WHATSAPP_CASH"
                    checked={paymentMethod === 'WHATSAPP_CASH'}
                    onChange={() => setPaymentMethod('WHATSAPP_CASH')}
                    className="mt-1 accent-[#15803D]"
                  />
                  <div className="flex-1 text-sm">
                    <span className="font-bold text-stone-900">
                      Paiement à la livraison / Confirmation WhatsApp
                    </span>
                    <p className="text-xs text-stone-600 mt-0.5">
                      Réglez à la réception de votre commande ou directement avec notre service WhatsApp.
                    </p>
                  </div>
                </label>
              </div>
            </form>
          )}

          {/* STEP 3: ORDER CONFIRMATION, MOBILE MONEY INITIATION & WHATSAPP */}
          {step === 'confirmation' && createdOrder && (
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#15803D] mt-0.5 shrink-0" />
                <div className="space-y-1 text-sm">
                  <p className="font-bold text-stone-900">
                    Commande enregistrée :{' '}
                    <span className="font-mono text-[#C8102E]">{createdOrder.reference}</span>
                  </p>
                  <p className="text-xs text-stone-600">
                    Votre commande a bien été enregistrée dans notre base de données. Statut du
                    paiement : <strong>{createdOrder.payment_status}</strong>.
                  </p>
                </div>
              </div>

              {/* Order Receipt Summary */}
              <div className="border border-stone-200 rounded-2xl p-4 space-y-3 text-sm">
                <div className="flex justify-between text-xs text-stone-500">
                  <span>Client : {createdOrder.customer_name}</span>
                  <span className="font-mono">{createdOrder.customer_phone}</span>
                </div>
                <p className="text-xs text-stone-600">
                  Livraison : {createdOrder.delivery_address}, {createdOrder.city_neighborhood} (
                  {createdOrder.delivery_zone})
                </p>

                <div className="border-t border-stone-100 pt-2.5 space-y-1.5">
                  {(createdOrder.items || []).map((item, idx) => (
                    <div key={idx} className="flex justify-between text-xs">
                      <span className="text-stone-700">
                        {item.product_name} × {item.quantity}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-stone-900">
                        {formatFcfa(item.line_total_fcfa)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-stone-100 pt-2.5 space-y-1">
                  <div className="flex justify-between text-xs text-stone-500">
                    <span>Frais de livraison</span>
                    <span className="font-mono tabular-nums">
                      {createdOrder.delivery_fee_fcfa === 0
                        ? 'Gratuit'
                        : formatFcfa(createdOrder.delivery_fee_fcfa)}
                    </span>
                  </div>
                  <div className="flex justify-between font-extrabold text-stone-900">
                    <span>Montant total</span>
                    <span className="font-mono tabular-nums text-[#C8102E]">
                      {formatFcfa(createdOrder.total_fcfa)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs pt-1">
                    <span className="text-stone-500">Paiement : {formatPaymentMethodLabel(createdOrder.payment_method)}</span>
                    <span
                      className={`font-bold ${
                        createdOrder.payment_status === 'Paiement confirmé'
                          ? 'text-[#15803D]'
                          : createdOrder.payment_status === 'Paiement échoué'
                            ? 'text-[#C8102E]'
                            : 'text-amber-700'
                      }`}
                    >
                      {createdOrder.payment_status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mobile Money Payment Module (when MTN MoMo or Celtis Money selected) */}
              {(createdOrder.payment_method === 'MTN_MOMO' ||
                createdOrder.payment_method === 'CELTIS_MONEY') &&
                createdOrder.payment_status !== 'Paiement confirmé' && (
                  <div className="border border-stone-200 rounded-2xl p-4 bg-[#FAF9F6] space-y-3.5">
                    <div className="flex items-center gap-2 font-display font-bold text-sm text-stone-900">
                      <Smartphone className="w-4 h-4 text-[#C8102E]" />
                      <span>
                        Paiement {formatPaymentMethodLabel(createdOrder.payment_method)}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="momo-phone" className="block text-xs font-semibold text-stone-700">
                        Numéro Mobile Money à débiter (aucun code PIN requis ici)
                      </label>
                      <input
                        id="momo-phone"
                        type="tel"
                        value={payerPhone}
                        onChange={(e) => setPayerPhone(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-stone-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={initiatingPay}
                        onClick={handleInitiateMobileMoney}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {initiatingPay ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CreditCard className="w-4 h-4" />
                        )}
                        <span>
                          Initier le paiement ({formatFcfa(createdOrder.total_fcfa)})
                        </span>
                      </button>

                      {createdOrder.latest_payment?.provider_reference && (
                        <button
                          type="button"
                          disabled={verifyingPay}
                          onClick={handleVerifyPayment}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${verifyingPay ? 'animate-spin' : ''}`} />
                          <span>Vérifier le statut</span>
                        </button>
                      )}
                    </div>

                    {paymentNotice && (
                      <div
                        className={`p-3 rounded-xl text-xs space-y-1.5 border ${
                          paymentNotice.type === 'warning'
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : paymentNotice.type === 'error'
                              ? 'bg-red-50 border-red-200 text-red-900'
                              : paymentNotice.type === 'success'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-white border-stone-200 text-stone-700'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{paymentNotice.text}</span>
                        </div>
                        {paymentNotice.missingVars && paymentNotice.missingVars.length > 0 && (
                          <p className="font-mono text-[11px] text-amber-800 pl-6">
                            Variables requises : {paymentNotice.missingVars.join(', ')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

              {/* Primary WhatsApp Confirmation CTA */}
              <div className="space-y-2.5">
                <a
                  href={buildWhatsAppOrderUrl(createdOrder)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleWhatsAppClick}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-bold text-sm tracking-wide transition-colors shadow-sm"
                >
                  <MessageCircle className="w-5 h-5 shrink-0" />
                  <span>CONFIRMER MA COMMANDE SUR WHATSAPP</span>
                </a>
                <p className="text-[11px] text-stone-500 text-center leading-relaxed">
                  L’ouverture de WhatsApp transmet votre récapitulatif au +229 0144216699. Le
                  paiement reste « En attente » jusqu’à confirmation réelle du prestataire ou de
                  notre équipe.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {step !== 'confirmation' && items.length > 0 && (
          <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-3">
            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3.5 px-5 rounded-xl bg-[#C8102E] hover:bg-[#9F0B24] text-white font-bold text-sm transition-colors cursor-pointer"
              >
                Passer à la commande ({formatFcfa(grandTotal)})
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-3 rounded-xl border border-stone-300 bg-white text-stone-700 font-semibold text-sm hover:bg-stone-100 cursor-pointer"
                >
                  Retour
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="flex-1 py-3.5 px-5 rounded-xl bg-[#C8102E] hover:bg-[#9F0B24] text-white font-bold text-sm transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Enregistrer &amp; Continuer</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
