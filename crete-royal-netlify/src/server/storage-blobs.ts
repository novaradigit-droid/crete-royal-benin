import { getStore } from '@netlify/blobs';
import crypto from 'crypto';
import path from 'path';
import type {
  AdminStats,
  Banner,
  MediaAsset,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  Product,
} from '../types.ts';
import { SEED_BANNERS, SEED_MEDIA, SEED_PRODUCTS } from './seed-data.ts';
import type { AdminRecord, CreateOrderInput, StorageDriver } from './storage-types.ts';

interface CustomerRecord {
  id: number;
  full_name: string;
  phone: string;
  address: string;
  city_neighborhood: string;
  created_at: string;
  updated_at: string;
}

interface StockMovementRecord {
  id: number;
  product_id: number;
  product_name: string;
  change_qty: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  created_at: string;
}

interface BlobDatabaseState {
  seq: {
    products: number;
    customers: number;
    orders: number;
    payments: number;
    stock_movements: number;
    admins: number;
    media_assets: number;
    banners: number;
  };
  products: Product[];
  customers: CustomerRecord[];
  orders: Order[];
  payments: PaymentRecord[];
  stock_movements: StockMovementRecord[];
  admins: Array<AdminRecord & { created_at: string; last_login_at: string | null }>;
  media_assets: MediaAsset[];
  banners: Banner[];
}

const DB_STORE_NAME = 'crete-royal-db';
const DB_KEY = 'state.json';
const UPLOADS_STORE_NAME = 'crete-royal-uploads';

function createInitialState(): BlobDatabaseState {
  const now = new Date().toISOString();
  const products: Product[] = SEED_PRODUCTS.map((p, idx) => ({
    id: idx + 1,
    ...p,
    created_at: now,
    updated_at: now,
  }));
  const media_assets: MediaAsset[] = SEED_MEDIA.map((m, idx) => ({
    id: idx + 1,
    title: m.title,
    category: m.category,
    url: m.url,
    filename: m.filename,
    is_original_system: true,
    created_at: now,
  }));
  const banners: Banner[] = SEED_BANNERS.map((b, idx) => ({
    id: idx + 1,
    ...b,
    created_at: now,
  }));

  return {
    seq: {
      products: products.length,
      customers: 0,
      orders: 0,
      payments: 0,
      stock_movements: 0,
      admins: 0,
      media_assets: media_assets.length,
      banners: banners.length,
    },
    products,
    customers: [],
    orders: [],
    payments: [],
    stock_movements: [],
    admins: [],
    media_assets,
    banners,
  };
}

function mimeFromExt(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

export class NetlifyBlobsStorageDriver implements StorageDriver {
  private dbStore() {
    return getStore({ name: DB_STORE_NAME, consistency: 'strong' });
  }

  private uploadsStore() {
    return getStore({ name: UPLOADS_STORE_NAME, consistency: 'strong' });
  }

  private async loadState(): Promise<BlobDatabaseState> {
    const store = this.dbStore();
    const existing = (await store.get(DB_KEY, { type: 'json' })) as BlobDatabaseState | null;
    if (existing) {
      const existingUrls = new Set(existing.media_assets.map((m) => m.url));
      const missing = SEED_MEDIA.filter((m) => !existingUrls.has(m.url));
      if (missing.length > 0) {
        const now = new Date().toISOString();
        for (const m of missing) {
          existing.seq.media_assets += 1;
          existing.media_assets.push({
            id: existing.seq.media_assets,
            title: m.title,
            category: m.category,
            url: m.url,
            filename: m.filename,
            is_original_system: true,
            created_at: now,
          });
        }
        await store.setJSON(DB_KEY, existing);
      }
      return existing;
    }
    const initial = createInitialState();
    await store.setJSON(DB_KEY, initial);
    return initial;
  }

  private async saveState(state: BlobDatabaseState): Promise<void> {
    await this.dbStore().setJSON(DB_KEY, state);
  }

  async init(): Promise<void> {
    await this.loadState();
  }

  async getProducts(activeOnly: boolean): Promise<Product[]> {
    const state = await this.loadState();
    return state.products
      .filter((p) => (activeOnly ? p.is_active : true))
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  }

  async createProduct(input: {
    slug: string;
    name: string;
    category: string;
    price_fcfa: number;
    description: string;
    image_url: string;
    stock: number;
    is_active: boolean;
  }): Promise<Product> {
    const state = await this.loadState();
    let slug = input.slug;
    if (state.products.some((p) => p.slug === slug)) {
      slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    const maxSort = state.products.reduce((m, p) => Math.max(m, p.sort_order), 0);
    const now = new Date().toISOString();
    state.seq.products += 1;
    const created: Product = {
      id: state.seq.products,
      slug,
      name: input.name,
      category: input.category,
      price_fcfa: input.price_fcfa,
      description: input.description,
      image_url: input.image_url,
      stock: input.stock,
      is_active: input.is_active,
      sort_order: maxSort + 1,
      created_at: now,
      updated_at: now,
    };
    state.products.push(created);
    await this.saveState(state);
    return created;
  }

  async updateProduct(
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
  ): Promise<Product | null> {
    const state = await this.loadState();
    const product = state.products.find((p) => p.id === id);
    if (!product) return null;

    const now = new Date().toISOString();
    if (updates.name !== undefined) product.name = updates.name;
    if (updates.category !== undefined) product.category = updates.category;
    if (updates.price_fcfa !== undefined) product.price_fcfa = updates.price_fcfa;
    if (updates.description !== undefined) product.description = updates.description;
    if (updates.image_url !== undefined) product.image_url = updates.image_url;
    if (updates.stock !== undefined && updates.stock !== product.stock) {
      state.seq.stock_movements += 1;
      state.stock_movements.push({
        id: state.seq.stock_movements,
        product_id: product.id,
        product_name: product.name,
        change_qty: updates.stock - product.stock,
        previous_stock: product.stock,
        new_stock: updates.stock,
        reason: 'Ajustement administrateur',
        created_at: now,
      });
      product.stock = updates.stock;
    }
    if (updates.is_active !== undefined) product.is_active = updates.is_active;
    product.updated_at = now;

    await this.saveState(state);
    return product;
  }

  async deleteProduct(id: number): Promise<{ deleted?: boolean; deactivated?: boolean; message?: string } | null> {
    const state = await this.loadState();
    const idx = state.products.findIndex((p) => p.id === id);
    if (idx === -1) return null;

    const usedInOrder = state.orders.some((o) => (o.items || []).some((i) => i.product_id === id));
    if (usedInOrder) {
      state.products[idx].is_active = false;
      state.products[idx].updated_at = new Date().toISOString();
      await this.saveState(state);
      return { deactivated: true, message: 'Produit archivé car lié à des commandes existantes.' };
    }
    state.products.splice(idx, 1);
    await this.saveState(state);
    return { deleted: true };
  }

  async getBanners(activeOnly: boolean): Promise<Banner[]> {
    const state = await this.loadState();
    return state.banners
      .filter((b) => (activeOnly ? b.is_active : true))
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  }

  async createBanner(input: { title: string; subtitle: string; image_url: string }): Promise<Banner> {
    const state = await this.loadState();
    const maxSort = state.banners.reduce((m, b) => Math.max(m, b.sort_order), 0);
    state.seq.banners += 1;
    const banner: Banner = {
      id: state.seq.banners,
      title: input.title,
      subtitle: input.subtitle,
      image_url: input.image_url,
      is_active: true,
      sort_order: maxSort + 1,
      created_at: new Date().toISOString(),
    };
    state.banners.push(banner);
    await this.saveState(state);
    return banner;
  }

  async toggleBanner(id: number, isActive: boolean): Promise<Banner | null> {
    const state = await this.loadState();
    const banner = state.banners.find((b) => b.id === id);
    if (!banner) return null;
    banner.is_active = isActive;
    await this.saveState(state);
    return banner;
  }

  async deleteBanner(id: number): Promise<void> {
    const state = await this.loadState();
    state.banners = state.banners.filter((b) => b.id !== id);
    await this.saveState(state);
  }

  async getMedia(): Promise<MediaAsset[]> {
    const state = await this.loadState();
    return [...state.media_assets].sort((a, b) => {
      if (a.is_original_system !== b.is_original_system) return a.is_original_system ? -1 : 1;
      return b.id - a.id;
    });
  }

  async saveMediaFile(input: {
    title: string;
    category: MediaAsset['category'];
    filename: string;
    mime: string;
    buffer: Buffer;
  }): Promise<MediaAsset> {
    const safeName = path.basename(input.filename);
    const arrayBuffer = input.buffer.buffer.slice(
      input.buffer.byteOffset,
      input.buffer.byteOffset + input.buffer.byteLength
    ) as ArrayBuffer;

    await this.uploadsStore().set(safeName, arrayBuffer, {
      metadata: { mime: input.mime },
    });

    const state = await this.loadState();
    state.seq.media_assets += 1;
    const asset: MediaAsset = {
      id: state.seq.media_assets,
      title: input.title,
      category: input.category,
      url: `/uploads/${safeName}`,
      filename: safeName,
      is_original_system: false,
      created_at: new Date().toISOString(),
    };
    state.media_assets.push(asset);
    await this.saveState(state);
    return asset;
  }

  async getMediaFile(filename: string): Promise<{ buffer: Buffer; mime: string } | null> {
    const safeName = path.basename(filename);
    const entry = await this.uploadsStore().getWithMetadata(safeName, { type: 'arrayBuffer' });
    if (!entry) return null;
    const mime =
      (entry.metadata && typeof entry.metadata.mime === 'string' && entry.metadata.mime) ||
      mimeFromExt(safeName);
    return {
      buffer: Buffer.from(entry.data),
      mime,
    };
  }

  async deleteMedia(id: number): Promise<{ deleted: boolean; error?: string; status?: number }> {
    const state = await this.loadState();
    const idx = state.media_assets.findIndex((m) => m.id === id);
    if (idx === -1) return { deleted: false, error: 'Image introuvable.', status: 404 };
    const asset = state.media_assets[idx];
    if (asset.is_original_system) {
      return { deleted: false, error: 'Les visuels officiels d’origine CRÊTE ROYAL sont protégés.', status: 403 };
    }
    if (asset.url.startsWith('/uploads/')) {
      await this.uploadsStore().delete(path.basename(asset.filename));
    }
    state.media_assets.splice(idx, 1);
    await this.saveState(state);
    return { deleted: true };
  }

  async createOrder(input: CreateOrderInput): Promise<Order> {
    const state = await this.loadState();
    const now = new Date().toISOString();

    let subtotal = 0;
    const resolvedItems: OrderItem[] = [];

    for (const reqItem of input.items) {
      const product = state.products.find((p) => p.id === reqItem.productId);
      if (!product || !product.is_active) {
        throw new Error('Un produit sélectionné n’est plus disponible.');
      }
      if (product.stock < reqItem.quantity) {
        throw new Error(`Stock insuffisant pour ${product.name} (${product.stock} disponible(s)).`);
      }
      const lineTotal = product.price_fcfa * reqItem.quantity;
      subtotal += lineTotal;
      resolvedItems.push({
        product_id: product.id,
        product_name: product.name,
        unit_price_fcfa: product.price_fcfa,
        quantity: reqItem.quantity,
        line_total_fcfa: lineTotal,
      });
    }

    const deliveryFee =
      input.deliveryZoneFeeFcfa === 0 || subtotal >= input.freeThresholdFcfa ? 0 : input.deliveryZoneFeeFcfa;
    const total = subtotal + deliveryFee;

    let customer = state.customers.find((c) => c.phone === input.customerPhone);
    if (customer) {
      customer.full_name = input.customerName;
      customer.address = input.deliveryAddress;
      customer.city_neighborhood = input.cityNeighborhood;
      customer.updated_at = now;
    } else {
      state.seq.customers += 1;
      customer = {
        id: state.seq.customers,
        full_name: input.customerName,
        phone: input.customerPhone,
        address: input.deliveryAddress,
        city_neighborhood: input.cityNeighborhood,
        created_at: now,
        updated_at: now,
      };
      state.customers.push(customer);
    }

    const dateTag = now.slice(0, 10).replace(/-/g, '');
    const randTag = crypto.randomBytes(2).toString('hex').toUpperCase();
    const reference = `CR-${dateTag}-${randTag}`;

    state.seq.orders += 1;
    const orderId = state.seq.orders;

    for (const item of resolvedItems) {
      const prod = state.products.find((p) => p.id === item.product_id)!;
      const prevStock = prod.stock;
      prod.stock -= item.quantity;
      prod.updated_at = now;
      state.seq.stock_movements += 1;
      state.stock_movements.push({
        id: state.seq.stock_movements,
        product_id: prod.id,
        product_name: prod.name,
        change_qty: -item.quantity,
        previous_stock: prevStock,
        new_stock: prod.stock,
        reason: `Commande ${reference}`,
        created_at: now,
      });
    }

    state.seq.payments += 1;
    const payment: PaymentRecord = {
      id: state.seq.payments,
      order_id: orderId,
      order_reference: reference,
      provider: input.paymentMethod,
      payer_phone: input.customerPhone,
      amount_fcfa: total,
      currency: 'XOF',
      status: 'En attente',
      provider_reference: null,
      provider_message:
        input.paymentMethod === 'WHATSAPP_CASH'
          ? 'En attente de confirmation via WhatsApp / livraison'
          : 'En attente d’initiation Mobile Money',
      raw_status: null,
      created_at: now,
      updated_at: now,
    };
    state.payments.push(payment);

    const order: Order = {
      id: orderId,
      reference,
      customer_id: customer.id,
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      delivery_address: input.deliveryAddress,
      city_neighborhood: input.cityNeighborhood,
      notes: input.notes,
      delivery_zone: input.deliveryZoneLabel,
      delivery_fee_fcfa: deliveryFee,
      subtotal_fcfa: subtotal,
      total_fcfa: total,
      payment_method: input.paymentMethod,
      payment_status: 'En attente',
      order_status: 'En attente',
      whatsapp_sent: false,
      created_at: now,
      updated_at: now,
      items: resolvedItems,
      latest_payment: payment,
    };
    state.orders.push(order);

    await this.saveState(state);
    return order;
  }

  private attachLatestPayment(state: BlobDatabaseState, order: Order): Order {
    const latest = [...state.payments]
      .filter((p) => p.order_id === order.id)
      .sort((a, b) => b.id - a.id)[0];
    return {
      ...order,
      latest_payment: latest || null,
    };
  }

  async getOrderByReference(reference: string): Promise<Order | null> {
    const state = await this.loadState();
    const order = state.orders.find((o) => o.reference === reference);
    if (!order) return null;
    return this.attachLatestPayment(state, order);
  }

  async markOrderWhatsAppOpened(reference: string): Promise<void> {
    const state = await this.loadState();
    const order = state.orders.find((o) => o.reference === reference);
    if (order) {
      order.whatsapp_sent = true;
      order.updated_at = new Date().toISOString();
      await this.saveState(state);
    }
  }

  async listOrders(): Promise<Order[]> {
    const state = await this.loadState();
    return [...state.orders]
      .sort((a, b) => b.id - a.id)
      .slice(0, 200)
      .map((o) => this.attachLatestPayment(state, o));
  }

  async updateOrderStatuses(
    id: number,
    updates: { order_status?: OrderStatus; payment_status?: PaymentStatus }
  ): Promise<Order | null> {
    const state = await this.loadState();
    const order = state.orders.find((o) => o.id === id);
    if (!order) return null;
    const now = new Date().toISOString();

    if (updates.order_status) {
      order.order_status = updates.order_status;
      order.updated_at = now;
    }
    if (updates.payment_status) {
      order.payment_status = updates.payment_status;
      order.updated_at = now;
      for (const p of state.payments) {
        if (p.order_id === id) {
          p.status = updates.payment_status;
          p.provider_message = 'Mise à jour manuelle par administrateur';
          p.updated_at = now;
        }
      }
    }

    await this.saveState(state);
    return this.attachLatestPayment(state, order);
  }

  async getOrderBasicByReference(
    reference: string
  ): Promise<{ id: number; reference: string; total_fcfa: number; customer_phone: string; payment_status: string } | null> {
    const state = await this.loadState();
    const order = state.orders.find((o) => o.reference === reference);
    if (!order) return null;
    return {
      id: order.id,
      reference: order.reference,
      total_fcfa: order.total_fcfa,
      customer_phone: order.customer_phone,
      payment_status: order.payment_status,
    };
  }

  async createPaymentRecord(input: {
    order_id: number;
    order_reference: string;
    provider: PaymentMethod;
    payer_phone: string;
    amount_fcfa: number;
    status: PaymentStatus;
    provider_reference: string | null;
    provider_message: string | null;
    raw_status: string | null;
  }): Promise<PaymentRecord> {
    const state = await this.loadState();
    const now = new Date().toISOString();
    state.seq.payments += 1;
    const payment: PaymentRecord = {
      id: state.seq.payments,
      order_id: input.order_id,
      order_reference: input.order_reference,
      provider: input.provider,
      payer_phone: input.payer_phone,
      amount_fcfa: input.amount_fcfa,
      currency: 'XOF',
      status: input.status,
      provider_reference: input.provider_reference,
      provider_message: input.provider_message,
      raw_status: input.raw_status,
      created_at: now,
      updated_at: now,
    };
    state.payments.push(payment);
    const order = state.orders.find((o) => o.id === input.order_id);
    if (order) {
      order.payment_method = input.provider;
      order.payment_status = input.status;
      order.updated_at = now;
    }
    await this.saveState(state);
    return payment;
  }

  async getPaymentById(id: number): Promise<PaymentRecord | null> {
    const state = await this.loadState();
    return state.payments.find((p) => p.id === id) || null;
  }

  async getPaymentByProviderRef(providerReference: string): Promise<PaymentRecord | null> {
    const state = await this.loadState();
    return state.payments.find((p) => p.provider_reference === providerReference) || null;
  }

  async updatePaymentStatus(
    paymentId: number,
    orderId: number,
    updates: { status: PaymentStatus; raw_status?: string; provider_message?: string }
  ): Promise<PaymentRecord | null> {
    const state = await this.loadState();
    const payment = state.payments.find((p) => p.id === paymentId);
    if (!payment) return null;
    const now = new Date().toISOString();
    payment.status = updates.status;
    if (updates.raw_status !== undefined) payment.raw_status = updates.raw_status;
    if (updates.provider_message !== undefined) payment.provider_message = updates.provider_message;
    payment.updated_at = now;

    const order = state.orders.find((o) => o.id === orderId);
    if (order) {
      order.payment_status = updates.status;
      order.updated_at = now;
    }
    await this.saveState(state);
    return payment;
  }

  async getAdminStats(): Promise<AdminStats> {
    const state = await this.loadState();
    return {
      total_orders: state.orders.length,
      total_revenue_fcfa: state.orders
        .filter((o) => o.order_status !== 'Annulée')
        .reduce((sum, o) => sum + o.total_fcfa, 0),
      paid_revenue_fcfa: state.orders
        .filter((o) => o.payment_status === 'Paiement confirmé')
        .reduce((sum, o) => sum + o.total_fcfa, 0),
      pending_orders: state.orders.filter((o) => o.order_status === 'En attente').length,
      paid_orders: state.orders.filter((o) => o.payment_status === 'Paiement confirmé').length,
      delivered_orders: state.orders.filter((o) => o.order_status === 'Livrée').length,
      available_products: state.products.filter((p) => p.is_active && p.stock > 0).length,
      out_of_stock_products: state.products.filter((p) => p.stock <= 0 || !p.is_active).length,
    };
  }

  async getAdminCount(): Promise<number> {
    const state = await this.loadState();
    return state.admins.length;
  }

  async getAdminByUsername(username: string): Promise<AdminRecord | null> {
    const state = await this.loadState();
    const admin = state.admins.find((a) => a.username === username);
    if (!admin) return null;
    return { id: admin.id, username: admin.username, password_hash: admin.password_hash, role: admin.role };
  }

  async createAdmin(username: string, passwordHash: string): Promise<void> {
    const state = await this.loadState();
    const now = new Date().toISOString();
    state.seq.admins += 1;
    state.admins.push({
      id: state.seq.admins,
      username,
      password_hash: passwordHash,
      role: 'admin',
      created_at: now,
      last_login_at: now,
    });
    await this.saveState(state);
  }

  async updateAdminLastLogin(id: number): Promise<void> {
    const state = await this.loadState();
    const admin = state.admins.find((a) => a.id === id);
    if (admin) {
      admin.last_login_at = new Date().toISOString();
      await this.saveState(state);
    }
  }
}
