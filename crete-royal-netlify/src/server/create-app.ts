import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'crypto';
import multer from 'multer';
import path from 'path';
import {
  checkMtnMomoStatus,
  getPaymentConfigStatus,
  initiateCeltisPayment,
  initiateMtnMomoPayment,
  verifyCeltisWebhookSignature,
} from './payments.ts';
import type { StorageDriver } from './storage-types.ts';
import {
  DELIVERY_ZONES,
  FREE_DELIVERY_THRESHOLD_FCFA,
  type MediaAsset,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from '../types.ts';

const SESSION_SIGNING_KEY = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const computedHex = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(computedHex, 'hex');
  const b = Buffer.from(originalHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function constantTimeCompareStr(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

interface TokenPayload {
  username: string;
  role: string;
  exp: number;
}

function createAdminToken(username: string, role = 'admin'): string {
  const payload: TokenPayload = {
    username,
    role,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.username || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  adminUser?: TokenPayload;
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Accès administrateur requis. Veuillez vous connecter.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expirée ou invalide. Veuillez vous reconnecter.' });
    return;
  }
  req.adminUser = payload;
  next();
}

function isEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_USERNAME?.trim() && process.env.ADMIN_PASSWORD?.trim());
}

function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function detectImageExtension(buffer: Buffer): { ext: string; mime: string } | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function getAppBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim() || process.env.URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

export function createApiApp(storage: StorageDriver): express.Express {
  const app = express();
  app.disable('x-powered-by');

  // Normalize Netlify Functions prefix if present
  app.use((req, _res, next) => {
    if (req.url.startsWith('/.netlify/functions/api')) {
      req.url = req.url.slice('/.netlify/functions/api'.length) || '/';
    }
    next();
  });

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
  });

  // Serve uploaded images via StorageDriver (works on both SQLite disk and Netlify Blobs)
  app.get('/uploads/:filename', async (req, res) => {
    const filename = path.basename(req.params.filename);
    const file = await storage.getMediaFile(filename);
    if (!file) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Type', file.mime);
    res.send(file.buffer);
  });

  // ==========================================
  // Public Storefront Endpoints
  // ==========================================

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'CRETE_ROYAL_API' });
  });

  app.get('/api/products', async (_req, res) => {
    const products = await storage.getProducts(true);
    res.json({ products });
  });

  app.get('/api/banners', async (_req, res) => {
    const banners = await storage.getBanners(true);
    res.json({ banners });
  });

  app.get('/api/payments/config-status', (req, res) => {
    res.json(getPaymentConfigStatus(getAppBaseUrl(req)));
  });

  app.post('/api/orders', async (req, res) => {
    const body = req.body as {
      customerName?: string;
      customerPhone?: string;
      deliveryAddress?: string;
      cityNeighborhood?: string;
      notes?: string;
      deliveryZoneId?: string;
      paymentMethod?: PaymentMethod;
      items?: Array<{ productId: number; quantity: number }>;
    };

    const customerName = String(body.customerName || '').trim();
    const customerPhone = String(body.customerPhone || '').trim();
    const deliveryAddress = String(body.deliveryAddress || '').trim();
    const cityNeighborhood = String(body.cityNeighborhood || '').trim();
    const notes = String(body.notes || '').trim().slice(0, 500);
    const deliveryZoneId = String(body.deliveryZoneId || 'cotonou').trim();
    const paymentMethod: PaymentMethod =
      body.paymentMethod === 'MTN_MOMO' ||
      body.paymentMethod === 'CELTIS_MONEY' ||
      body.paymentMethod === 'WHATSAPP_CASH'
        ? body.paymentMethod
        : 'MTN_MOMO';

    if (customerName.length < 2 || customerName.length > 120) {
      res.status(400).json({ error: 'Veuillez saisir un nom et prénom valide.' });
      return;
    }
    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (phoneDigits.length < 8 || phoneDigits.length > 15) {
      res.status(400).json({ error: 'Veuillez saisir un numéro de téléphone béninois valide.' });
      return;
    }
    if (deliveryAddress.length < 3 || cityNeighborhood.length < 2) {
      res.status(400).json({ error: 'Veuillez préciser votre adresse et ville/quartier de livraison.' });
      return;
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      res.status(400).json({ error: 'Votre panier est vide.' });
      return;
    }

    const sanitizedItems: Array<{ productId: number; quantity: number }> = [];
    for (const item of body.items) {
      const productId = Number(item.productId);
      const quantity = Math.floor(Number(item.quantity));
      if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity <= 0 || quantity > 500) {
        res.status(400).json({ error: 'Quantité de produit invalide.' });
        return;
      }
      sanitizedItems.push({ productId, quantity });
    }

    const zone = DELIVERY_ZONES.find((z) => z.id === deliveryZoneId) || DELIVERY_ZONES[0];

    try {
      const order = await storage.createOrder({
        customerName,
        customerPhone,
        deliveryAddress,
        cityNeighborhood,
        notes,
        deliveryZoneLabel: zone.label,
        deliveryZoneFeeFcfa: zone.fee_fcfa,
        freeThresholdFcfa: FREE_DELIVERY_THRESHOLD_FCFA,
        paymentMethod,
        items: sanitizedItems,
      });
      res.status(201).json({ order });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur lors de l’enregistrement de la commande.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/orders/:reference/whatsapp-opened', async (req, res) => {
    await storage.markOrderWhatsAppOpened(req.params.reference);
    res.json({ ok: true });
  });

  app.get('/api/orders/:reference', async (req, res) => {
    const order = await storage.getOrderByReference(req.params.reference);
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    res.json({ order });
  });

  app.post('/api/payments/initiate', async (req, res) => {
    const { orderReference, provider, payerPhone } = req.body as {
      orderReference?: string;
      provider?: PaymentMethod;
      payerPhone?: string;
    };

    if (!orderReference || (provider !== 'MTN_MOMO' && provider !== 'CELTIS_MONEY')) {
      res.status(400).json({ error: 'Référence de commande et opérateur Mobile Money requis.' });
      return;
    }

    const order = await storage.getOrderBasicByReference(orderReference);
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (order.payment_status === 'Paiement confirmé') {
      res.status(400).json({ error: 'Cette commande est déjà payée et confirmée.' });
      return;
    }

    const phoneToCharge = (payerPhone || order.customer_phone).trim();
    const baseUrl = getAppBaseUrl(req);
    const configStatus = getPaymentConfigStatus(baseUrl);

    if (provider === 'MTN_MOMO' && !configStatus.mtnMomoConfigured) {
      res.status(503).json({
        code: 'PROVIDER_NOT_CONFIGURED',
        provider: 'MTN_MOMO',
        missingVars: configStatus.missingMtnVars,
        error:
          'Les identifiants marchands MTN Mobile Money ne sont pas encore configurés sur le serveur. Aucun paiement simulé n’est autorisé. Vous pouvez finaliser la confirmation via WhatsApp.',
      });
      return;
    }

    if (provider === 'CELTIS_MONEY' && !configStatus.celtisConfigured) {
      res.status(503).json({
        code: 'PROVIDER_NOT_CONFIGURED',
        provider: 'CELTIS_MONEY',
        missingVars: configStatus.missingCeltisVars,
        error:
          'Les identifiants marchands Celtis Money ne sont pas encore configurés sur le serveur. Aucun paiement simulé n’est autorisé. Vous pouvez finaliser la confirmation via WhatsApp.',
      });
      return;
    }

    try {
      const callbackUrl =
        provider === 'MTN_MOMO'
          ? `${baseUrl}/api/payments/webhook/mtn-momo`
          : `${baseUrl}/api/payments/webhook/celtis`;

      const result =
        provider === 'MTN_MOMO'
          ? await initiateMtnMomoPayment({
              orderReference: order.reference,
              amountFcfa: order.total_fcfa,
              payerPhone: phoneToCharge,
              callbackUrl,
            })
          : await initiateCeltisPayment({
              orderReference: order.reference,
              amountFcfa: order.total_fcfa,
              payerPhone: phoneToCharge,
              callbackUrl,
            });

      const payment = await storage.createPaymentRecord({
        order_id: order.id,
        order_reference: order.reference,
        provider,
        payer_phone: phoneToCharge,
        amount_fcfa: order.total_fcfa,
        status: result.status,
        provider_reference: result.providerReference,
        provider_message: result.message,
        raw_status: result.rawStatus,
      });

      res.json({ payment });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de l’initiation Mobile Money.';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/payments/:id/verify', async (req, res) => {
    const payment = await storage.getPaymentById(Number(req.params.id));
    if (!payment) {
      res.status(404).json({ error: 'Transaction introuvable.' });
      return;
    }

    if (payment.provider === 'MTN_MOMO' && payment.provider_reference) {
      const config = getPaymentConfigStatus(getAppBaseUrl(req));
      if (!config.mtnMomoConfigured) {
        res.json({ payment });
        return;
      }
      try {
        const check = await checkMtnMomoStatus(payment.provider_reference);
        const updated = await storage.updatePaymentStatus(payment.id, payment.order_id, {
          status: check.status,
          raw_status: check.rawStatus,
          provider_message: check.message,
        });
        res.json({ payment: updated });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Vérification impossible.';
        res.status(502).json({ error: msg });
        return;
      }
    }

    res.json({ payment });
  });

  app.post('/api/payments/webhook/mtn-momo', async (req, res) => {
    const body = req.body as { referenceId?: string };
    const ref = body.referenceId;
    if (ref && getPaymentConfigStatus(getAppBaseUrl(req)).mtnMomoConfigured) {
      const payment = await storage.getPaymentByProviderRef(ref);
      if (payment) {
        try {
          const verified = await checkMtnMomoStatus(ref);
          await storage.updatePaymentStatus(payment.id, payment.order_id, {
            status: verified.status,
            raw_status: verified.rawStatus,
            provider_message: verified.message,
          });
        } catch {
          // Leave pending if verification failed
        }
      }
    }
    res.status(200).json({ received: true });
  });

  app.post('/api/payments/webhook/celtis', async (req, res) => {
    const rawBody = (req as Request & { rawBody?: string }).rawBody || '';
    const signature = req.headers['x-signature'] as string | undefined;
    if (!verifyCeltisWebhookSignature(rawBody, signature)) {
      res.status(401).json({ error: 'Signature webhook invalide.' });
      return;
    }

    const body = req.body as { transaction_id?: string; reference?: string; status?: string };
    const providerRef = body.transaction_id || body.reference;
    if (providerRef) {
      const payment = await storage.getPaymentByProviderRef(providerRef);
      if (payment) {
        const raw = (body.status || '').toUpperCase();
        let mapped: PaymentStatus = 'En attente';
        if (raw === 'SUCCESS' || raw === 'SUCCESSFUL' || raw === 'APPROVED' || raw === 'PAID') {
          mapped = 'Paiement confirmé';
        } else if (raw === 'FAILED' || raw === 'CANCELLED' || raw === 'DECLINED') {
          mapped = 'Paiement échoué';
        }
        await storage.updatePaymentStatus(payment.id, payment.order_id, {
          status: mapped,
          raw_status: raw,
        });
      }
    }
    res.status(200).json({ received: true });
  });

  // ==========================================
  // Admin Authentication Endpoints
  // ==========================================

  app.get('/api/admin/auth/status', async (req, res) => {
    const adminCount = await storage.getAdminCount();
    const envConfigured = isEnvAdminConfigured();
    const needsInitialSetup = !envConfigured && adminCount === 0;

    let authenticated = false;
    let username: string | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const payload = verifyAdminToken(authHeader.slice(7).trim());
      if (payload) {
        authenticated = true;
        username = payload.username;
      }
    }

    res.json({
      needsInitialSetup,
      envConfigured,
      authenticated,
      username,
    });
  });

  app.post('/api/admin/auth/setup', async (req, res) => {
    if (isEnvAdminConfigured()) {
      res.status(403).json({ error: 'Un compte administrateur est déjà configuré dans les variables serveur.' });
      return;
    }
    const adminCount = await storage.getAdminCount();
    if (adminCount > 0) {
      res.status(403).json({ error: 'Le compte administrateur initial a déjà été créé.' });
      return;
    }

    const { username, password } = req.body as { username?: string; password?: string };
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');

    if (cleanUser.length < 3 || cleanUser.length > 50) {
      res.status(400).json({ error: "L'identifiant doit contenir entre 3 et 50 caractères." });
      return;
    }
    if (cleanPass.length < 8) {
      res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' });
      return;
    }

    await storage.createAdmin(cleanUser, hashPassword(cleanPass));
    const token = createAdminToken(cleanUser);
    res.status(201).json({ token, username: cleanUser });
  });

  app.post('/api/admin/auth/login', async (req, res) => {
    const { username, password } = req.body as { username?: string; password?: string };
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');

    if (!cleanUser || !cleanPass) {
      res.status(400).json({ error: 'Identifiant et mot de passe requis.' });
      return;
    }

    if (isEnvAdminConfigured()) {
      const envUser = process.env.ADMIN_USERNAME!.trim();
      const envPass = process.env.ADMIN_PASSWORD!.trim();
      if (constantTimeCompareStr(cleanUser, envUser) && constantTimeCompareStr(cleanPass, envPass)) {
        const token = createAdminToken(envUser);
        res.json({ token, username: envUser });
        return;
      }
      res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
      return;
    }

    const admin = await storage.getAdminByUsername(cleanUser);
    if (!admin || !verifyPassword(cleanPass, admin.password_hash)) {
      res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
      return;
    }

    await storage.updateAdminLastLogin(admin.id);
    const token = createAdminToken(admin.username, admin.role);
    res.json({ token, username: admin.username });
  });

  // ==========================================
  // Protected Admin Routes
  // ==========================================

  app.get('/api/admin/stats', requireAdmin, async (_req, res) => {
    const stats = await storage.getAdminStats();
    res.json({ stats });
  });

  app.get('/api/admin/products', requireAdmin, async (_req, res) => {
    const products = await storage.getProducts(false);
    res.json({ products });
  });

  app.post('/api/admin/products', requireAdmin, async (req, res) => {
    const { name, category, price_fcfa, description, image_url, stock, is_active } = req.body as {
      name?: string;
      category?: string;
      price_fcfa?: number;
      description?: string;
      image_url?: string;
      stock?: number;
      is_active?: boolean;
    };

    const cleanName = String(name || '').trim();
    const cleanCat = String(category || 'Poulets').trim();
    const cleanPrice = Math.round(Number(price_fcfa));
    const cleanDesc = String(description || '').trim();
    const cleanImg = String(image_url || '').trim();
    const cleanStock = Math.max(0, Math.round(Number(stock ?? 0)));

    if (!cleanName || !cleanDesc || !cleanImg || !Number.isFinite(cleanPrice) || cleanPrice <= 0) {
      res.status(400).json({ error: 'Nom, prix valide, description et image requis.' });
      return;
    }

    const product = await storage.createProduct({
      slug: slugify(cleanName),
      name: cleanName,
      category: cleanCat,
      price_fcfa: cleanPrice,
      description: cleanDesc,
      image_url: cleanImg,
      stock: cleanStock,
      is_active: is_active !== false,
    });
    res.status(201).json({ product });
  });

  app.patch('/api/admin/products/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const body = req.body as {
      name?: string;
      category?: string;
      price_fcfa?: number;
      description?: string;
      image_url?: string;
      stock?: number;
      is_active?: boolean;
    };

    const updates: Parameters<StorageDriver['updateProduct']>[1] = {};
    if (body.name !== undefined) updates.name = String(body.name).trim();
    if (body.category !== undefined) updates.category = String(body.category).trim();
    if (body.price_fcfa !== undefined) {
      const p = Math.round(Number(body.price_fcfa));
      if (!Number.isFinite(p) || p <= 0) {
        res.status(400).json({ error: 'Prix invalide.' });
        return;
      }
      updates.price_fcfa = p;
    }
    if (body.description !== undefined) updates.description = String(body.description).trim();
    if (body.image_url !== undefined) updates.image_url = String(body.image_url).trim();
    if (body.stock !== undefined) updates.stock = Math.max(0, Math.round(Number(body.stock)));
    if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);

    const product = await storage.updateProduct(id, updates);
    if (!product) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    res.json({ product });
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
    const result = await storage.deleteProduct(Number(req.params.id));
    if (!result) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    res.json(result);
  });

  app.get('/api/admin/orders', requireAdmin, async (_req, res) => {
    const orders = await storage.listOrders();
    res.json({ orders });
  });

  app.patch('/api/admin/orders/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const { order_status, payment_status } = req.body as {
      order_status?: OrderStatus;
      payment_status?: PaymentStatus;
    };

    const validOrderStatuses: OrderStatus[] = [
      'En attente',
      'Confirmée',
      'En préparation',
      'En cours de livraison',
      'Livrée',
      'Annulée',
    ];
    const validPaymentStatuses: PaymentStatus[] = ['En attente', 'Paiement confirmé', 'Paiement échoué'];

    const order = await storage.updateOrderStatuses(id, {
      order_status: order_status && validOrderStatuses.includes(order_status) ? order_status : undefined,
      payment_status:
        payment_status && validPaymentStatuses.includes(payment_status) ? payment_status : undefined,
    });

    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    res.json({ order });
  });

  app.get('/api/admin/media', requireAdmin, async (_req, res) => {
    const media = await storage.getMedia();
    res.json({ media });
  });

  app.post('/api/admin/media/upload', requireAdmin, upload.single('image'), async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Aucun fichier image reçu.' });
      return;
    }

    const detected = detectImageExtension(file.buffer);
    if (!detected) {
      res.status(400).json({ error: 'Format non supporté. Utilisez uniquement PNG, JPG ou WEBP.' });
      return;
    }

    const title = String(req.body.title || file.originalname || 'Image CRÊTE ROYAL')
      .trim()
      .slice(0, 120);
    const validCategories: MediaAsset['category'][] = [
      'Produits',
      'Bannières',
      'Logo & Identité',
      'Ferme & Livraison',
    ];
    const category: MediaAsset['category'] = validCategories.includes(req.body.category)
      ? req.body.category
      : 'Produits';

    const safeFilename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${detected.ext}`;
    const asset = await storage.saveMediaFile({
      title,
      category,
      filename: safeFilename,
      mime: detected.mime,
      buffer: file.buffer,
    });

    res.status(201).json({ asset });
  });

  app.delete('/api/admin/media/:id', requireAdmin, async (req, res) => {
    const result = await storage.deleteMedia(Number(req.params.id));
    if (!result.deleted) {
      res.status(result.status || 400).json({ error: result.error || 'Suppression refusée.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/admin/banners', requireAdmin, async (_req, res) => {
    const banners = await storage.getBanners(false);
    res.json({ banners });
  });

  app.post('/api/admin/banners', requireAdmin, async (req, res) => {
    const { title, subtitle, image_url } = req.body as {
      title?: string;
      subtitle?: string;
      image_url?: string;
    };
    if (!title?.trim() || !image_url?.trim()) {
      res.status(400).json({ error: 'Titre et image de bannière requis.' });
      return;
    }
    const banner = await storage.createBanner({
      title: title.trim(),
      subtitle: String(subtitle || '').trim(),
      image_url: image_url.trim(),
    });
    res.status(201).json({ banner });
  });

  app.patch('/api/admin/banners/:id', requireAdmin, async (req, res) => {
    const { is_active } = req.body as { is_active?: boolean };
    const banner = await storage.toggleBanner(Number(req.params.id), Boolean(is_active));
    if (!banner) {
      res.status(404).json({ error: 'Bannière introuvable.' });
      return;
    }
    res.json({ banner });
  });

  app.delete('/api/admin/banners/:id', requireAdmin, async (req, res) => {
    await storage.deleteBanner(Number(req.params.id));
    res.json({ deleted: true });
  });

  return app;
}
