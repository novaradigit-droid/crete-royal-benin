import { useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, MessageCircle, PackageCheck, Search, X } from 'lucide-react';
import type { Order } from '../types.ts';
import { buildWhatsAppOrderUrl, formatFcfa, formatPaymentMethodLabel } from '../utils/format.ts';

interface OrderTrackingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function OrderTrackingModal({ isOpen, onClose }: OrderTrackingModalProps) {
  const [reference, setReference] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);

  if (!isOpen) return null;

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    const cleanRef = reference.trim().toUpperCase();
    if (!cleanRef) return;

    setLoading(true);
    setError(null);
    setOrder(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(cleanRef)}`);
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error || 'Aucune commande trouvée avec cette référence.');
        return;
      }
      setOrder(data.order);
    } catch {
      setError('Impossible de vérifier cette référence pour le moment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/50 backdrop-blur-[2px]">
      <div
        className="w-full max-w-lg bg-white border border-stone-200 rounded-2xl shadow-2xl overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Suivre ma commande CRÊTE ROYAL"
      >
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <PackageCheck className="w-5 h-5 text-[#C8102E]" />
            <h2 className="font-display text-lg font-extrabold text-stone-900">
              Suivre ma commande
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <form onSubmit={handleLookup} className="flex gap-2">
            <input
              type="text"
              required
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Référence (ex : CR-20261206-A1B2)"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8102E] hover:bg-[#9F0B24] text-white text-sm font-bold cursor-pointer disabled:opacity-60 shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>Rechercher</span>
            </button>
          </form>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {order && (
            <div className="border border-stone-200 rounded-2xl p-4 bg-[#FAF9F6] space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2 border-b border-stone-200 pb-2.5">
                <span className="font-mono font-bold text-[#C8102E]">{order.reference}</span>
                <span className="font-mono tabular-nums font-extrabold text-stone-900">
                  {formatFcfa(order.total_fcfa)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-stone-500">Statut livraison</p>
                  <p className="font-bold text-stone-900 mt-0.5">{order.order_status}</p>
                </div>
                <div>
                  <p className="text-stone-500">Statut paiement</p>
                  <p
                    className={`font-bold mt-0.5 ${
                      order.payment_status === 'Paiement confirmé'
                        ? 'text-[#15803D]'
                        : order.payment_status === 'Paiement échoué'
                          ? 'text-[#C8102E]'
                          : 'text-amber-700'
                    }`}
                  >
                    {order.payment_status}
                  </p>
                </div>
              </div>

              <div className="text-xs text-stone-600 space-y-1 border-t border-stone-200 pt-2.5">
                <p>
                  <strong className="text-stone-800">Client :</strong> {order.customer_name}
                </p>
                <p>
                  <strong className="text-stone-800">Adresse :</strong> {order.delivery_address},{' '}
                  {order.city_neighborhood} ({order.delivery_zone})
                </p>
                <p>
                  <strong className="text-stone-800">Paiement :</strong>{' '}
                  {formatPaymentMethodLabel(order.payment_method)}
                </p>
              </div>

              {(order.items || []).length > 0 && (
                <div className="border-t border-stone-200 pt-2.5 space-y-1 text-xs">
                  {order.items!.map((item, i) => (
                    <div key={i} className="flex justify-between text-stone-700">
                      <span>
                        {item.product_name} × {item.quantity}
                      </span>
                      <span className="font-mono tabular-nums font-semibold">
                        {formatFcfa(item.line_total_fcfa)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <a
                href={buildWhatsAppOrderUrl(order)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Contacter sur WhatsApp pour cette commande</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
