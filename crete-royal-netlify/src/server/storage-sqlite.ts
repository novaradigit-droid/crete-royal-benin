import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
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

function mimeFromExt(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

export class SqliteStorageDriver implements StorageDriver {
  private db: Database.Database;
  public readonly uploadsDir: string;

  constructor() {
    const dataDir = path.resolve(process.cwd(), 'data');
    this.uploadsDir = path.resolve(process.cwd(), 'uploads');
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(this.uploadsDir)) fs.mkdirSync(this.uploadsDir, { recursive: true });

    this.db = new Database(path.join(dataDir, 'crete-royal.db'));
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
  }

  async init(): Promise<void> {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        price_fcfa INTEGER NOT NULL,
        description TEXT NOT NULL,
        image_url TEXT NOT NULL,
        stock INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        phone TEXT NOT NULL UNIQUE,
        address TEXT NOT NULL,
        city_neighborhood TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        reference TEXT NOT NULL UNIQUE,
        customer_id INTEGER NOT NULL,
        customer_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        delivery_address TEXT NOT NULL,
        city_neighborhood TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        delivery_zone TEXT NOT NULL,
        delivery_fee_fcfa INTEGER NOT NULL DEFAULT 0,
        subtotal_fcfa INTEGER NOT NULL,
        total_fcfa INTEGER NOT NULL,
        payment_method TEXT NOT NULL,
        payment_status TEXT NOT NULL DEFAULT 'En attente',
        order_status TEXT NOT NULL DEFAULT 'En attente',
        whatsapp_sent INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (customer_id) REFERENCES customers(id)
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        unit_price_fcfa INTEGER NOT NULL,
        quantity INTEGER NOT NULL,
        line_total_fcfa INTEGER NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id)
      );

      CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        order_reference TEXT NOT NULL,
        provider TEXT NOT NULL,
        payer_phone TEXT NOT NULL,
        amount_fcfa INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'XOF',
        status TEXT NOT NULL DEFAULT 'En attente',
        provider_reference TEXT,
        provider_message TEXT,
        raw_status TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS stock_movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        change_qty INTEGER NOT NULL,
        previous_stock INTEGER NOT NULL,
        new_stock INTEGER NOT NULL,
        reason TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS admins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_login_at TEXT
      );

      CREATE TABLE IF NOT EXISTS media_assets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        url TEXT NOT NULL,
        filename TEXT NOT NULL,
        is_original_system INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS banners (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL DEFAULT '',
        image_url TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    const productCount = (this.db.prepare('SELECT COUNT(*) as count FROM products').get() as { count: number }).count;
    if (productCount === 0) {
      const stmt = this.db.prepare(`
        INSERT INTO products (slug, name, category, price_fcfa, description, image_url, stock, is_active, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      this.db.transaction(() => {
        for (const p of SEED_PRODUCTS) {
          stmt.run(p.slug, p.name, p.category, p.price_fcfa, p.description, p.image_url, p.stock, p.is_active ? 1 : 0, p.sort_order);
        }
      })();
    }

    const existingMediaUrls = new Set(
      (this.db.prepare('SELECT url FROM media_assets').all() as Array<{ url: string }>).map((r) => r.url)
    );
    const missingMedia = SEED_MEDIA.filter((m) => !existingMediaUrls.has(m.url));
    if (missingMedia.length > 0) {
      const stmt = this.db.prepare(`
        INSERT INTO media_assets (title, category, url, filename, is_original_system)
        VALUES (?, ?, ?, ?, 1)
      `);
      this.db.transaction(() => {
        for (const m of missingMedia) {
          stmt.run(m.title, m.category, m.url, m.filename);
        }
      })();
    }

    const bannerCount = (this.db.prepare('SELECT COUNT(*) as count FROM banners').get() as { count: number }).count;
    if (bannerCount === 0) {
      const stmt = this.db.prepare(`
        INSERT INTO banners (title, subtitle, image_url, is_active, sort_order)
        VALUES (?, ?, ?, ?, ?)
      `);
      this.db.transaction(() => {
        for (const b of SEED_BANNERS) {
          stmt.run(b.title, b.subtitle, b.image_url, b.is_active ? 1 : 0, b.sort_order);
        }
      })();
    }
  }

  async getProducts(activeOnly: boolean): Promise<Product[]> {
    const sql = activeOnly
      ? 'SELECT * FROM products WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
      : 'SELECT * FROM products ORDER BY sort_order ASC, id ASC';
    const rows = this.db.prepare(sql).all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({ ...(r as unknown as Product), is_active: Boolean(r.is_active) }));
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
    let slug = input.slug;
    const exists = this.db.prepare('SELECT id FROM products WHERE slug = ?').get(slug);
    if (exists) {
      slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    const maxSort = (this.db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM products').get() as { m: number }).m;
    const info = this.db
      .prepare(
        `INSERT INTO products (slug, name, category, price_fcfa, description, image_url, stock, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        slug,
        input.name,
        input.category,
        input.price_fcfa,
        input.description,
        input.image_url,
        input.stock,
        input.is_active ? 1 : 0,
        maxSort + 1
      );
    const created = this.db.prepare('SELECT * FROM products WHERE id = ?').get(Number(info.lastInsertRowid)) as Record<
      string,
      unknown
    >;
    return { ...(created as unknown as Product), is_active: Boolean(created.is_active) };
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
    const existing = this.db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(id) as
      | { id: number; name: string; stock: number }
      | undefined;
    if (!existing) return null;

    const cols: string[] = [];
    const params: unknown[] = [];
    if (updates.name !== undefined) {
      cols.push('name = ?');
      params.push(updates.name);
    }
    if (updates.category !== undefined) {
      cols.push('category = ?');
      params.push(updates.category);
    }
    if (updates.price_fcfa !== undefined) {
      cols.push('price_fcfa = ?');
      params.push(updates.price_fcfa);
    }
    if (updates.description !== undefined) {
      cols.push('description = ?');
      params.push(updates.description);
    }
    if (updates.image_url !== undefined) {
      cols.push('image_url = ?');
      params.push(updates.image_url);
    }
    if (updates.stock !== undefined) {
      cols.push('stock = ?');
      params.push(updates.stock);
      if (updates.stock !== existing.stock) {
        this.db
          .prepare(
            `INSERT INTO stock_movements (product_id, product_name, change_qty, previous_stock, new_stock, reason)
             VALUES (?, ?, ?, ?, ?, 'Ajustement administrateur')`
          )
          .run(id, updates.name ?? existing.name, updates.stock - existing.stock, existing.stock, updates.stock);
      }
    }
    if (updates.is_active !== undefined) {
      cols.push('is_active = ?');
      params.push(updates.is_active ? 1 : 0);
    }

    if (cols.length > 0) {
      cols.push(`updated_at = datetime('now')`);
      params.push(id);
      this.db.prepare(`UPDATE products SET ${cols.join(', ')} WHERE id = ?`).run(...params);
    }

    const updated = this.db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown>;
    return { ...(updated as unknown as Product), is_active: Boolean(updated.is_active) };
  }

  async deleteProduct(id: number): Promise<{ deleted?: boolean; deactivated?: boolean; message?: string } | null> {
    const existing = this.db.prepare('SELECT id FROM products WHERE id = ?').get(id);
    if (!existing) return null;
    const used = this.db.prepare('SELECT id FROM order_items WHERE product_id = ? LIMIT 1').get(id);
    if (used) {
      this.db.prepare(`UPDATE products SET is_active = 0, updated_at = datetime('now') WHERE id = ?`).run(id);
      return { deactivated: true, message: 'Produit archivé car lié à des commandes existantes.' };
    }
    this.db.prepare('DELETE FROM products WHERE id = ?').run(id);
    return { deleted: true };
  }

  async getBanners(activeOnly: boolean): Promise<Banner[]> {
    const sql = activeOnly
      ? 'SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
      : 'SELECT * FROM banners ORDER BY sort_order ASC, id ASC';
    const rows = this.db.prepare(sql).all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({ ...(r as unknown as Banner), is_active: Boolean(r.is_active) }));
  }

  async createBanner(input: { title: string; subtitle: string; image_url: string }): Promise<Banner> {
    const maxSort = (this.db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM banners').get() as { m: number }).m;
    const info = this.db
      .prepare(`INSERT INTO banners (title, subtitle, image_url, is_active, sort_order) VALUES (?, ?, ?, 1, ?)`)
      .run(input.title, input.subtitle, input.image_url, maxSort + 1);
    const created = this.db.prepare('SELECT * FROM banners WHERE id = ?').get(Number(info.lastInsertRowid)) as Record<
      string,
      unknown
    >;
    return { ...(created as unknown as Banner), is_active: Boolean(created.is_active) };
  }

  async toggleBanner(id: number, isActive: boolean): Promise<Banner | null> {
    const existing = this.db.prepare('SELECT id FROM banners WHERE id = ?').get(id);
    if (!existing) return null;
    this.db.prepare('UPDATE banners SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, id);
    const updated = this.db.prepare('SELECT * FROM banners WHERE id = ?').get(id) as Record<string, unknown>;
    return { ...(updated as unknown as Banner), is_active: Boolean(updated.is_active) };
  }

  async deleteBanner(id: number): Promise<void> {
    this.db.prepare('DELETE FROM banners WHERE id = ?').run(id);
  }

  async getMedia(): Promise<MediaAsset[]> {
    const rows = this.db
      .prepare('SELECT * FROM media_assets ORDER BY is_original_system DESC, id DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({ ...(r as unknown as MediaAsset), is_original_system: Boolean(r.is_original_system) }));
  }

  async saveMediaFile(input: {
    title: string;
    category: MediaAsset['category'];
    filename: string;
    mime: string;
    buffer: Buffer;
  }): Promise<MediaAsset> {
    const destinationPath = path.resolve(this.uploadsDir, path.basename(input.filename));
    if (!destinationPath.startsWith(this.uploadsDir + path.sep)) {
      throw new Error('Chemin de fichier invalide.');
    }
    fs.writeFileSync(destinationPath, input.buffer);
    const publicUrl = `/uploads/${path.basename(input.filename)}`;
    const info = this.db
      .prepare(`INSERT INTO media_assets (title, category, url, filename, is_original_system) VALUES (?, ?, ?, ?, 0)`)
      .run(input.title, input.category, publicUrl, path.basename(input.filename));
    const created = this.db
      .prepare('SELECT * FROM media_assets WHERE id = ?')
      .get(Number(info.lastInsertRowid)) as Record<string, unknown>;
    return { ...(created as unknown as MediaAsset), is_original_system: Boolean(created.is_original_system) };
  }

  async getMediaFile(filename: string): Promise<{ buffer: Buffer; mime: string } | null> {
    const safeName = path.basename(filename);
    const target = path.resolve(this.uploadsDir, safeName);
    if (!target.startsWith(this.uploadsDir + path.sep) || !fs.existsSync(target)) {
      return null;
    }
    return {
      buffer: fs.readFileSync(target),
      mime: mimeFromExt(safeName),
    };
  }

  async deleteMedia(id: number): Promise<{ deleted: boolean; error?: string; status?: number }> {
    const asset = this.db.prepare('SELECT * FROM media_assets WHERE id = ?').get(id) as
      | { id: number; filename: string; url: string; is_original_system: number }
      | undefined;
    if (!asset) return { deleted: false, error: 'Image introuvable.', status: 404 };
    if (asset.is_original_system) {
      return { deleted: false, error: 'Les visuels officiels d’origine CRÊTE ROYAL sont protégés.', status: 403 };
    }
    if (asset.url.startsWith('/uploads/')) {
      const filePath = path.resolve(this.uploadsDir, path.basename(asset.filename));
      if (filePath.startsWith(this.uploadsDir + path.sep) && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    this.db.prepare('DELETE FROM media_assets WHERE id = ?').run(id);
    return { deleted: true };
  }

  async createOrder(input: CreateOrderInput): Promise<Order> {
    const tx = this.db.transaction(() => {
      let subtotal = 0;
      const resolvedItems: Array<{
        product_id: number;
        product_name: string;
        unit_price_fcfa: number;
        quantity: number;
        line_total_fcfa: number;
        previous_stock: number;
      }> = [];

      for (const reqItem of input.items) {
        const product = this.db
          .prepare('SELECT id, name, price_fcfa, stock, is_active FROM products WHERE id = ?')
          .get(reqItem.productId) as
          | { id: number; name: string; price_fcfa: number; stock: number; is_active: number }
          | undefined;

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
          previous_stock: product.stock,
        });
      }

      const deliveryFee =
        input.deliveryZoneFeeFcfa === 0 || subtotal >= input.freeThresholdFcfa ? 0 : input.deliveryZoneFeeFcfa;
      const total = subtotal + deliveryFee;

      const existingCust = this.db
        .prepare('SELECT id FROM customers WHERE phone = ?')
        .get(input.customerPhone) as { id: number } | undefined;

      let customerId: number;
      if (existingCust) {
        customerId = existingCust.id;
        this.db
          .prepare(`UPDATE customers SET full_name = ?, address = ?, city_neighborhood = ?, updated_at = datetime('now') WHERE id = ?`)
          .run(input.customerName, input.deliveryAddress, input.cityNeighborhood, customerId);
      } else {
        const custRes = this.db
          .prepare(`INSERT INTO customers (full_name, phone, address, city_neighborhood) VALUES (?, ?, ?, ?)`)
          .run(input.customerName, input.customerPhone, input.deliveryAddress, input.cityNeighborhood);
        customerId = Number(custRes.lastInsertRowid);
      }

      const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const randTag = crypto.randomBytes(2).toString('hex').toUpperCase();
      const reference = `CR-${dateTag}-${randTag}`;

      const orderRes = this.db
        .prepare(
          `INSERT INTO orders (
            reference, customer_id, customer_name, customer_phone,
            delivery_address, city_neighborhood, notes,
            delivery_zone, delivery_fee_fcfa, subtotal_fcfa, total_fcfa,
            payment_method, payment_status, order_status, whatsapp_sent
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'En attente', 'En attente', 0)`
        )
        .run(
          reference,
          customerId,
          input.customerName,
          input.customerPhone,
          input.deliveryAddress,
          input.cityNeighborhood,
          input.notes,
          input.deliveryZoneLabel,
          deliveryFee,
          subtotal,
          total,
          input.paymentMethod
        );

      const orderId = Number(orderRes.lastInsertRowid);
      const insertItemStmt = this.db.prepare(
        `INSERT INTO order_items (order_id, product_id, product_name, unit_price_fcfa, quantity, line_total_fcfa)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      const updateStockStmt = this.db.prepare(
        `UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ?`
      );
      const insertStockMoveStmt = this.db.prepare(
        `INSERT INTO stock_movements (product_id, product_name, change_qty, previous_stock, new_stock, reason)
         VALUES (?, ?, ?, ?, ?, ?)`
      );

      for (const item of resolvedItems) {
        insertItemStmt.run(
          orderId,
          item.product_id,
          item.product_name,
          item.unit_price_fcfa,
          item.quantity,
          item.line_total_fcfa
        );
        updateStockStmt.run(item.quantity, item.product_id);
        insertStockMoveStmt.run(
          item.product_id,
          item.product_name,
          -item.quantity,
          item.previous_stock,
          item.previous_stock - item.quantity,
          `Commande ${reference}`
        );
      }

      const payRes = this.db
        .prepare(
          `INSERT INTO payments (order_id, order_reference, provider, payer_phone, amount_fcfa, currency, status, provider_message)
           VALUES (?, ?, ?, ?, ?, 'XOF', 'En attente', ?)`
        )
        .run(
          orderId,
          reference,
          input.paymentMethod,
          input.customerPhone,
          total,
          input.paymentMethod === 'WHATSAPP_CASH'
            ? 'En attente de confirmation via WhatsApp / livraison'
            : 'En attente d’initiation Mobile Money'
        );

      const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
      const items = this.db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId) as OrderItem[];
      const payment = this.db.prepare('SELECT * FROM payments WHERE id = ?').get(Number(payRes.lastInsertRowid)) as PaymentRecord;

      return {
        ...(order as unknown as Order),
        whatsapp_sent: Boolean(order.whatsapp_sent),
        items,
        latest_payment: payment,
      };
    });

    return tx();
  }

  async getOrderByReference(reference: string): Promise<Order | null> {
    const order = this.db.prepare('SELECT * FROM orders WHERE reference = ?').get(reference) as
      | Record<string, unknown>
      | undefined;
    if (!order) return null;
    const items = this.db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id) as OrderItem[];
    const latestPayment = this.db
      .prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1')
      .get(order.id) as PaymentRecord | undefined;
    return {
      ...(order as unknown as Order),
      whatsapp_sent: Boolean(order.whatsapp_sent),
      items,
      latest_payment: latestPayment || null,
    };
  }

  async markOrderWhatsAppOpened(reference: string): Promise<void> {
    this.db
      .prepare(`UPDATE orders SET whatsapp_sent = 1, updated_at = datetime('now') WHERE reference = ?`)
      .run(reference);
  }

  async listOrders(): Promise<Order[]> {
    const orders = this.db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200').all() as Array<
      Record<string, unknown>
    >;
    const getItems = this.db.prepare('SELECT * FROM order_items WHERE order_id = ?');
    const getLatestPay = this.db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1');
    return orders.map((o) => ({
      ...(o as unknown as Order),
      whatsapp_sent: Boolean(o.whatsapp_sent),
      items: getItems.all(o.id) as OrderItem[],
      latest_payment: (getLatestPay.get(o.id) as PaymentRecord | undefined) || null,
    }));
  }

  async updateOrderStatuses(
    id: number,
    updates: { order_status?: OrderStatus; payment_status?: PaymentStatus }
  ): Promise<Order | null> {
    const existing = this.db.prepare('SELECT id FROM orders WHERE id = ?').get(id);
    if (!existing) return null;

    if (updates.order_status) {
      this.db
        .prepare(`UPDATE orders SET order_status = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(updates.order_status, id);
    }
    if (updates.payment_status) {
      this.db
        .prepare(`UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(updates.payment_status, id);
      this.db
        .prepare(
          `UPDATE payments SET status = ?, provider_message = 'Mise à jour manuelle par administrateur', updated_at = datetime('now') WHERE order_id = ?`
        )
        .run(updates.payment_status, id);
    }

    const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown>;
    const items = this.db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id) as OrderItem[];
    const latestPayment = this.db
      .prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1')
      .get(id) as PaymentRecord | undefined;

    return {
      ...(order as unknown as Order),
      whatsapp_sent: Boolean(order.whatsapp_sent),
      items,
      latest_payment: latestPayment || null,
    };
  }

  async getOrderBasicByReference(
    reference: string
  ): Promise<{ id: number; reference: string; total_fcfa: number; customer_phone: string; payment_status: string } | null> {
    const row = this.db
      .prepare('SELECT id, reference, total_fcfa, customer_phone, payment_status FROM orders WHERE reference = ?')
      .get(reference) as
      | { id: number; reference: string; total_fcfa: number; customer_phone: string; payment_status: string }
      | undefined;
    return row || null;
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
    const info = this.db
      .prepare(
        `INSERT INTO payments (
          order_id, order_reference, provider, payer_phone, amount_fcfa, currency,
          status, provider_reference, provider_message, raw_status
        ) VALUES (?, ?, ?, ?, ?, 'XOF', ?, ?, ?, ?)`
      )
      .run(
        input.order_id,
        input.order_reference,
        input.provider,
        input.payer_phone,
        input.amount_fcfa,
        input.status,
        input.provider_reference,
        input.provider_message,
        input.raw_status
      );

    this.db
      .prepare(`UPDATE orders SET payment_method = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(input.provider, input.status, input.order_id);

    return this.db.prepare('SELECT * FROM payments WHERE id = ?').get(Number(info.lastInsertRowid)) as PaymentRecord;
  }

  async getPaymentById(id: number): Promise<PaymentRecord | null> {
    const row = this.db.prepare('SELECT * FROM payments WHERE id = ?').get(id) as PaymentRecord | undefined;
    return row || null;
  }

  async getPaymentByProviderRef(providerReference: string): Promise<PaymentRecord | null> {
    const row = this.db
      .prepare('SELECT * FROM payments WHERE provider_reference = ?')
      .get(providerReference) as PaymentRecord | undefined;
    return row || null;
  }

  async updatePaymentStatus(
    paymentId: number,
    orderId: number,
    updates: { status: PaymentStatus; raw_status?: string; provider_message?: string }
  ): Promise<PaymentRecord | null> {
    this.db
      .prepare(
        `UPDATE payments SET status = ?, raw_status = COALESCE(?, raw_status), provider_message = COALESCE(?, provider_message), updated_at = datetime('now') WHERE id = ?`
      )
      .run(updates.status, updates.raw_status ?? null, updates.provider_message ?? null, paymentId);
    this.db
      .prepare(`UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(updates.status, orderId);
    const updated = this.db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId) as PaymentRecord | undefined;
    return updated || null;
  }

  async getAdminStats(): Promise<AdminStats> {
    return {
      total_orders: (this.db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c,
      total_revenue_fcfa: (
        this.db.prepare(`SELECT COALESCE(SUM(total_fcfa), 0) as s FROM orders WHERE order_status != 'Annulée'`).get() as {
          s: number;
        }
      ).s,
      paid_revenue_fcfa: (
        this.db
          .prepare(`SELECT COALESCE(SUM(total_fcfa), 0) as s FROM orders WHERE payment_status = 'Paiement confirmé'`)
          .get() as { s: number }
      ).s,
      pending_orders: (
        this.db.prepare(`SELECT COUNT(*) as c FROM orders WHERE order_status = 'En attente'`).get() as { c: number }
      ).c,
      paid_orders: (
        this.db.prepare(`SELECT COUNT(*) as c FROM orders WHERE payment_status = 'Paiement confirmé'`).get() as {
          c: number;
        }
      ).c,
      delivered_orders: (
        this.db.prepare(`SELECT COUNT(*) as c FROM orders WHERE order_status = 'Livrée'`).get() as { c: number }
      ).c,
      available_products: (
        this.db.prepare(`SELECT COUNT(*) as c FROM products WHERE is_active = 1 AND stock > 0`).get() as { c: number }
      ).c,
      out_of_stock_products: (
        this.db.prepare(`SELECT COUNT(*) as c FROM products WHERE stock <= 0 OR is_active = 0`).get() as { c: number }
      ).c,
    };
  }

  async getAdminCount(): Promise<number> {
    return (this.db.prepare('SELECT COUNT(*) as count FROM admins').get() as { count: number }).count;
  }

  async getAdminByUsername(username: string): Promise<AdminRecord | null> {
    const row = this.db
      .prepare('SELECT id, username, password_hash, role FROM admins WHERE username = ?')
      .get(username) as AdminRecord | undefined;
    return row || null;
  }

  async createAdmin(username: string, passwordHash: string): Promise<void> {
    this.db
      .prepare(`INSERT INTO admins (username, password_hash, role, last_login_at) VALUES (?, ?, 'admin', datetime('now'))`)
      .run(username, passwordHash);
  }

  async updateAdminLastLogin(id: number): Promise<void> {
    this.db.prepare(`UPDATE admins SET last_login_at = datetime('now') WHERE id = ?`).run(id);
  }
}
