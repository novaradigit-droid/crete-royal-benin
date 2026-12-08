import type {
  AdminStats,
  Banner,
  MediaAsset,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  Product,
} from '../types.ts';

export interface CreateOrderInput {
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  cityNeighborhood: string;
  notes: string;
  deliveryZoneLabel: string;
  deliveryZoneFeeFcfa: number;
  freeThresholdFcfa: number;
  paymentMethod: PaymentMethod;
  items: Array<{ productId: number; quantity: number }>;
}

export interface AdminRecord {
  id: number;
  username: string;
  password_hash: string;
  role: string;
}

export interface StorageDriver {
  init(): Promise<void>;

  // Products
  getProducts(activeOnly: boolean): Promise<Product[]>;
  createProduct(input: {
    slug: string;
    name: string;
    category: string;
    price_fcfa: number;
    description: string;
    image_url: string;
    stock: number;
    is_active: boolean;
  }): Promise<Product>;
  updateProduct(
    id: number,
    updates: Partial<{
      name: string;
      category: string;
      price_fcfa: number;
      description: string;
      image_url: string;
      stock: number;
      is_active: boolean;
    }>
  ): Promise<Product | null>;
  deleteProduct(id: number): Promise<{ deleted?: boolean; deactivated?: boolean; message?: string } | null>;

  // Banners
  getBanners(activeOnly: boolean): Promise<Banner[]>;
  createBanner(input: { title: string; subtitle: string; image_url: string }): Promise<Banner>;
  toggleBanner(id: number, isActive: boolean): Promise<Banner | null>;
  deleteBanner(id: number): Promise<void>;

  // Media
  getMedia(): Promise<MediaAsset[]>;
  saveMediaFile(input: {
    title: string;
    category: MediaAsset['category'];
    filename: string;
    mime: string;
    buffer: Buffer;
  }): Promise<MediaAsset>;
  getMediaFile(filename: string): Promise<{ buffer: Buffer; mime: string } | null>;
  deleteMedia(id: number): Promise<{ deleted: boolean; error?: string; status?: number }>;

  // Orders & Payments
  createOrder(input: CreateOrderInput): Promise<Order>;
  getOrderByReference(reference: string): Promise<Order | null>;
  markOrderWhatsAppOpened(reference: string): Promise<void>;
  listOrders(): Promise<Order[]>;
  updateOrderStatuses(
    id: number,
    updates: { order_status?: OrderStatus; payment_status?: PaymentStatus }
  ): Promise<Order | null>;

  getOrderBasicByReference(
    reference: string
  ): Promise<{ id: number; reference: string; total_fcfa: number; customer_phone: string; payment_status: string } | null>;
  createPaymentRecord(input: {
    order_id: number;
    order_reference: string;
    provider: PaymentMethod;
    payer_phone: string;
    amount_fcfa: number;
    status: PaymentStatus;
    provider_reference: string | null;
    provider_message: string | null;
    raw_status: string | null;
  }): Promise<PaymentRecord>;
  getPaymentById(id: number): Promise<PaymentRecord | null>;
  getPaymentByProviderRef(providerReference: string): Promise<PaymentRecord | null>;
  updatePaymentStatus(
    paymentId: number,
    orderId: number,
    updates: { status: PaymentStatus; raw_status?: string; provider_message?: string }
  ): Promise<PaymentRecord | null>;

  // Stats & Admins
  getAdminStats(): Promise<AdminStats>;
  getAdminCount(): Promise<number>;
  getAdminByUsername(username: string): Promise<AdminRecord | null>;
  createAdmin(username: string, passwordHash: string): Promise<void>;
  updateAdminLastLogin(id: number): Promise<void>;
}
