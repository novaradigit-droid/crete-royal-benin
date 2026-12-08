export type PaymentMethod = 'MTN_MOMO' | 'CELTIS_MONEY' | 'WHATSAPP_CASH';

export type PaymentStatus = 'En attente' | 'Paiement confirmé' | 'Paiement échoué';

export type OrderStatus =
  | 'En attente'
  | 'Confirmée'
  | 'En préparation'
  | 'En cours de livraison'
  | 'Livrée'
  | 'Annulée';

export interface Product {
  id: number;
  slug: string;
  name: string;
  category: string;
  price_fcfa: number;
  description: string;
  image_url: string;
  stock: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Banner {
  id: number;
  title: string;
  subtitle: string;
  image_url: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface MediaAsset {
  id: number;
  title: string;
  category: 'Produits' | 'Bannières' | 'Logo & Identité' | 'Ferme & Livraison';
  url: string;
  filename: string;
  is_original_system: boolean;
  created_at: string;
}

export interface OrderItem {
  id?: number;
  order_id?: number;
  product_id: number;
  product_name: string;
  unit_price_fcfa: number;
  quantity: number;
  line_total_fcfa: number;
}

export interface Order {
  id: number;
  reference: string;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  city_neighborhood: string;
  notes: string;
  delivery_zone: string;
  delivery_fee_fcfa: number;
  subtotal_fcfa: number;
  total_fcfa: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  whatsapp_sent: boolean;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
  latest_payment?: PaymentRecord | null;
}

export interface PaymentRecord {
  id: number;
  order_id: number;
  order_reference: string;
  provider: PaymentMethod;
  payer_phone: string;
  amount_fcfa: number;
  currency: string;
  status: PaymentStatus;
  provider_reference: string | null;
  provider_message: string | null;
  raw_status: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminStats {
  total_orders: number;
  total_revenue_fcfa: number;
  paid_revenue_fcfa: number;
  pending_orders: number;
  paid_orders: number;
  delivered_orders: number;
  available_products: number;
  out_of_stock_products: number;
}

export interface PaymentConfigStatus {
  mtnMomoConfigured: boolean;
  celtisConfigured: boolean;
  mtnTargetEnv: string;
  missingMtnVars: string[];
  missingCeltisVars: string[];
  callbackBaseUrl: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface DeliveryZoneOption {
  id: string;
  label: string;
  fee_fcfa: number;
  eta: string;
}

export const DELIVERY_ZONES: DeliveryZoneOption[] = [
  { id: 'cotonou', label: 'Cotonou', fee_fcfa: 1000, eta: 'Sous 2h à 4h' },
  { id: 'calavi', label: 'Abomey-Calavi / Godomey', fee_fcfa: 1000, eta: 'Sous 2h à 4h' },
  { id: 'seme_porto', label: 'Sèmè-Podji / Porto-Novo', fee_fcfa: 1500, eta: 'Même jour' },
  { id: 'ouidah_allada', label: 'Ouidah / Allada / Pahou', fee_fcfa: 2000, eta: 'Sous 24h' },
  { id: 'retrait', label: 'Retrait au Centre de Distribution CRÊTE ROYAL', fee_fcfa: 0, eta: 'Immédiat' },
];

export const FREE_DELIVERY_THRESHOLD_FCFA = 25000;

export const WHATSAPP_NUMBER = '2290144216699';
export const WHATSAPP_DISPLAY = '+229 0144216699';
