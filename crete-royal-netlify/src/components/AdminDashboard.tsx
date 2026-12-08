import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AdminStats,
  Banner,
  MediaAsset,
  Order,
  OrderStatus,
  PaymentConfigStatus,
  PaymentStatus,
  Product,
} from '../types.ts';
import { formatFcfa, formatPaymentMethodLabel } from '../utils/format.ts';

interface AdminDashboardProps {
  onBackToStore: () => void;
  onDataChanged: () => void;
}

type AdminTab = 'stats' | 'products' | 'media' | 'orders' | 'payments';

const LOGO_URL = '/assets/aistudio/Embl_me_circulaire_Cr_te_Royal_75e2c597.png';
const ORDER_STATUSES: OrderStatus[] = [
  'En attente',
  'Confirmée',
  'En préparation',
  'En cours de livraison',
  'Livrée',
  'Annulée',
];
const PAYMENT_STATUSES: PaymentStatus[] = ['En attente', 'Paiement confirmé', 'Paiement échoué'];
const MEDIA_CATEGORIES: MediaAsset['category'][] = [
  'Produits',
  'Bannières',
  'Logo & Identité',
  'Ferme & Livraison',
];

export default function AdminDashboard({ onBackToStore, onDataChanged }: AdminDashboardProps) {
  // Keep admin token strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);

  // Login / Setup form
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('stats');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigStatus | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Product Form Modal/Drawer
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);

  // Media Upload Form
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState<MediaAsset['category']>('Produits');
  const [uploading, setUploading] = useState(false);
  const [mediaFilter, setMediaFilter] = useState<string>('Toutes');

  // Banner Creation Form
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerImageUrl, setBannerImageUrl] = useState('');

  // Assign Image to Product Modal
  const [assignAssetUrl, setAssignAssetUrl] = useState<string | null>(null);
  const [assignProductId, setAssignProductId] = useState<number>(0);
  const [downloadingZip, setDownloadingZip] = useState(false);

  useEffect(() => {
    fetch('/api/admin/auth/status')
      .then((r) => r.json())
      .then((data: { needsInitialSetup: boolean }) => {
        setNeedsInitialSetup(data.needsInitialSetup);
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false));
  }, []);

  const authFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { ...options, headers });
      if (res.status === 401) {
        setToken(null);
        setAdminUsername(null);
      }
      return res;
    },
    [token]
  );

  const loadAllAdminData = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const [statsRes, prodRes, ordRes, mediaRes, banRes, payCfgRes] = await Promise.all([
        authFetch('/api/admin/stats'),
        authFetch('/api/admin/products'),
        authFetch('/api/admin/orders'),
        authFetch('/api/admin/media'),
        authFetch('/api/admin/banners'),
        fetch('/api/payments/config-status'),
      ]);

      if (statsRes.ok) {
        const d = (await statsRes.json()) as { stats: AdminStats };
        setStats(d.stats);
      }
      if (prodRes.ok) {
        const d = (await prodRes.json()) as { products: Product[] };
        setProducts(d.products);
        if (d.products.length > 0 && assignProductId === 0) {
          setAssignProductId(d.products[0].id);
        }
      }
      if (ordRes.ok) {
        const d = (await ordRes.json()) as { orders: Order[] };
        setOrders(d.orders);
      }
      if (mediaRes.ok) {
        const d = (await mediaRes.json()) as { media: MediaAsset[] };
        setMedia(d.media);
      }
      if (banRes.ok) {
        const d = (await banRes.json()) as { banners: Banner[] };
        setBanners(d.banners);
      }
      if (payCfgRes.ok) {
        setPaymentConfig((await payCfgRes.json()) as PaymentConfigStatus);
      }
    } finally {
      setLoadingData(false);
    }
  }, [token, authFetch, assignProductId]);

  useEffect(() => {
    if (token) {
      loadAllAdminData();
    }
  }, [token, loadAllAdminData]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const endpoint = needsInitialSetup ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput, password: passwordInput }),
      });
      const data = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Authentification refusée.');
        return;
      }
      setToken(data.token);
      setAdminUsername(data.username || usernameInput);
      setNeedsInitialSetup(false);
      setPasswordInput('');
    } catch {
      setAuthError('Erreur réseau lors de la connexion.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingProduct(true);
    setFeedback(null);
    try {
      const isEdit = Boolean(editingProduct.id);
      const url = isEdit ? `/api/admin/products/${editingProduct.id}` : '/api/admin/products';
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editingProduct.name,
          category: editingProduct.category || 'Poulets',
          price_fcfa: Number(editingProduct.price_fcfa),
          description: editingProduct.description,
          image_url: editingProduct.image_url,
          stock: Number(editingProduct.stock ?? 0),
          is_active: editingProduct.is_active ?? true,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Erreur lors de la sauvegarde.' });
        return;
      }
      setEditingProduct(null);
      setFeedback({ type: 'success', text: 'Produit enregistré avec succès.' });
      await loadAllAdminData();
      onDataChanged();
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductActive = async (product: Product) => {
    const res = await authFetch(`/api/admin/products/${product.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !product.is_active }),
    });
    if (res.ok) {
      await loadAllAdminData();
      onDataChanged();
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    const res = await authFetch(`/api/admin/products/${product.id}`, { method: 'DELETE' });
    const data = (await res.json()) as { deactivated?: boolean; message?: string; error?: string };
    if (res.ok) {
      setFeedback({
        type: 'success',
        text: data.deactivated
          ? data.message || 'Produit désactivé.'
          : 'Produit supprimé du catalogue.',
      });
      await loadAllAdminData();
      onDataChanged();
    } else {
      setFeedback({ type: 'error', text: data.error || 'Suppression impossible.' });
    }
  };

  const handleUploadMedia = async (e: FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;
    setUploading(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('image', uploadFile);
      formData.append('title', uploadTitle || uploadFile.name);
      formData.append('category', uploadCategory);

      const res = await authFetch('/api/admin/media/upload', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Échec de l’importation.' });
        return;
      }
      setUploadFile(null);
      setUploadTitle('');
      setFeedback({
        type: 'success',
        text: 'Image importée intacte (sans modification IA ni compression destructrice).',
      });
      await loadAllAdminData();
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMedia = async (asset: MediaAsset) => {
    const res = await authFetch(`/api/admin/media/${asset.id}`, { method: 'DELETE' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.error || 'Suppression refusée.' });
      return;
    }
    setFeedback({ type: 'success', text: 'Image supprimée.' });
    await loadAllAdminData();
  };

  const handleAssignImageToProduct = async () => {
    if (!assignAssetUrl || !assignProductId) return;
    const res = await authFetch(`/api/admin/products/${assignProductId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image_url: assignAssetUrl }),
    });
    if (res.ok) {
      setAssignAssetUrl(null);
      setFeedback({ type: 'success', text: 'Image du produit mise à jour.' });
      await loadAllAdminData();
      onDataChanged();
    }
  };

  const handleCreateBanner = async (e: FormEvent) => {
    e.preventDefault();
    if (!bannerTitle.trim() || !bannerImageUrl.trim()) return;
    const res = await authFetch('/api/admin/banners', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: bannerTitle,
        subtitle: bannerSubtitle,
        image_url: bannerImageUrl,
      }),
    });
    if (res.ok) {
      setBannerTitle('');
      setBannerSubtitle('');
      setBannerImageUrl('');
      setFeedback({ type: 'success', text: 'Bannière ajoutée à la page d’accueil.' });
      await loadAllAdminData();
      onDataChanged();
    }
  };

  const handleToggleBanner = async (banner: Banner) => {
    const res = await authFetch(`/api/admin/banners/${banner.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !banner.is_active }),
    });
    if (res.ok) {
      await loadAllAdminData();
      onDataChanged();
    }
  };

  const handleDeleteBanner = async (id: number) => {
    const res = await authFetch(`/api/admin/banners/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadAllAdminData();
      onDataChanged();
    }
  };

  const handleUpdateOrder = async (
    orderId: number,
    updates: { order_status?: OrderStatus; payment_status?: PaymentStatus }
  ) => {
    const res = await authFetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      setFeedback({ type: 'success', text: 'Statut de la commande mis à jour.' });
      await loadAllAdminData();
    }
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/export-project-zip');
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: 'L’export ZIP est disponible uniquement depuis le serveur principal (aperçu ou Node.js).',
        });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'crete-royal-netlify.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setFeedback({ type: 'error', text: 'Erreur lors du téléchargement de l’archive.' });
    } finally {
      setDownloadingZip(false);
    }
  };

  // ==========================================
  // RENDER: LOGIN / INITIAL SETUP GATE
  // ==========================================
  if (!token) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex flex-col justify-center items-center px-4 py-12">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-8 shadow-sm space-y-6">
          <div className="text-center space-y-3">
            <img
              src={LOGO_URL}
              alt="Logo CRÊTE ROYAL"
              referrerPolicy="no-referrer"
              className="h-16 w-16 mx-auto object-contain"
            />
            <div>
              <h1 className="font-display text-xl font-extrabold text-stone-900">
                {needsInitialSetup
                  ? 'Configuration initiale Administrateur'
                  : 'Espace Administrateur CRÊTE ROYAL'}
              </h1>
              <p className="text-xs text-stone-500 mt-1">
                {needsInitialSetup
                  ? 'Créez le premier identifiant et mot de passe administrateur (hachage sécurisé serveur).'
                  : 'Accès privé réservé à la gestion de la boutique.'}
              </p>
            </div>
          </div>

          {authLoading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#C8102E]" />
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <div>
                <label htmlFor="admin-user" className="block text-xs font-bold text-stone-700 mb-1.5">
                  Identifiant
                </label>
                <input
                  id="admin-user"
                  type="text"
                  required
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Ex : admin_creteroyal"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                />
              </div>

              <div>
                <label htmlFor="admin-pass" className="block text-xs font-bold text-stone-700 mb-1.5">
                  Mot de passe {needsInitialSetup && '(min. 8 caractères)'}
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  required
                  autoComplete={needsInitialSetup ? 'new-password' : 'current-password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 rounded-xl bg-[#C8102E] hover:bg-[#9F0B24] text-white font-bold text-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {authSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                <span>{needsInitialSetup ? 'Créer le compte administrateur' : 'Se connecter'}</span>
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-stone-100 text-center">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-[#C8102E] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Retour à la boutique publique</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // RENDER: AUTHENTICATED ADMIN DASHBOARD
  // ==========================================
  const filteredMedia =
    mediaFilter === 'Toutes' ? media : media.filter((m) => m.category === mediaFilter);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-stone-900">
      {/* Admin Top Bar */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={LOGO_URL}
              alt="CRÊTE ROYAL"
              referrerPolicy="no-referrer"
              className="h-10 w-10 object-contain"
            />
            <div>
              <h1 className="font-display font-extrabold text-base text-stone-900 leading-tight">
                Administration CRÊTE ROYAL
              </h1>
              <p className="text-[11px] text-stone-500">Connecté : {adminUsername}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={downloadingZip}
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#C8102E] hover:bg-[#9F0B24] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {downloadingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Exporter ZIP</span>
            </button>

            <button
              type="button"
              onClick={loadAllAdminData}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualiser</span>
            </button>

            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Boutique</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setToken(null);
                setAdminUsername(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-stone-100 flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'stats', label: 'Statistiques', icon: Layers },
              { id: 'products', label: 'Produits & Stocks', icon: Package },
              { id: 'media', label: 'Images & Bannières', icon: ImageIcon },
              { id: 'orders', label: 'Commandes & Livraisons', icon: ShoppingCart },
              { id: 'payments', label: 'Paiements & Déploiement', icon: CreditCard },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === id
                  ? 'border-[#C8102E] text-[#C8102E]'
                  : 'border-transparent text-stone-600 hover:text-stone-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {feedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs underline cursor-pointer"
            >
              Fermer
            </button>
          </div>
        )}

        {/* TAB 1: STATISTIQUES */}
        {activeTab === 'stats' && stats && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                <p className="text-xs font-medium text-stone-500">Nombre de commandes</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-stone-900">
                  {stats.total_orders}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                <p className="text-xs font-medium text-stone-500">Chiffre d’affaires global</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-[#C8102E]">
                  {formatFcfa(stats.total_revenue_fcfa)}
                </p>
                <p className="text-[11px] text-stone-500">
                  Encaissé confirmé : {formatFcfa(stats.paid_revenue_fcfa)}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                <p className="text-xs font-medium text-stone-500">Commandes en attente</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-amber-700">
                  {stats.pending_orders}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                <p className="text-xs font-medium text-stone-500">Commandes payées</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-[#15803D]">
                  {stats.paid_orders}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                <p className="text-xs font-medium text-stone-500">Commandes livrées</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-stone-900">
                  {stats.delivered_orders}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                <p className="text-xs font-medium text-stone-500">Produits disponibles</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-[#15803D]">
                  {stats.available_products}
                </p>
              </div>
              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                <p className="text-xs font-medium text-stone-500">Produits en rupture / inactifs</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-[#C8102E]">
                  {stats.out_of_stock_products}
                </p>
              </div>
            </div>

            {/* Recent orders preview */}
            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-stone-900">
                  Dernières commandes enregistrées
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="text-xs font-semibold text-[#C8102E] hover:underline cursor-pointer"
                >
                  Tout gérer
                </button>
              </div>
              {orders.length === 0 ? (
                <p className="p-6 text-sm text-stone-500">Aucune commande pour le moment.</p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {orders.slice(0, 5).map((o) => (
                    <div
                      key={o.id}
                      className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-sm"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#C8102E]">{o.reference}</span>
                        <span className="mx-2 text-stone-300">·</span>
                        <span className="font-semibold text-stone-900">{o.customer_name}</span>
                        <span className="mx-2 text-stone-300">·</span>
                        <span className="text-xs text-stone-500">{o.city_neighborhood}</span>
                      </div>
                      <div className="flex items-center gap-4 text-xs">
                        <span className="font-mono tabular-nums font-bold text-stone-900">
                          {formatFcfa(o.total_fcfa)}
                        </span>
                        <span className="text-stone-600">{o.payment_status}</span>
                        <span className="font-semibold text-stone-800">{o.order_status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: PRODUITS & STOCKS */}
        {activeTab === 'products' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-extrabold text-stone-900">
                Gestion du catalogue &amp; des stocks
              </h2>
              <button
                type="button"
                onClick={() =>
                  setEditingProduct({
                    name: '',
                    category: 'Poulets',
                    price_fcfa: 3500,
                    description: '',
                    image_url: media[0]?.url || '',
                    stock: 20,
                    is_active: true,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8102E] hover:bg-[#9F0B24] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter un produit</span>
              </button>
            </div>

            {editingProduct && (
              <form
                onSubmit={handleSaveProduct}
                className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
              >
                <h3 className="font-display font-bold text-base text-stone-900">
                  {editingProduct.id ? `Modifier : ${editingProduct.name}` : 'Nouveau produit'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Nom du produit</label>
                    <input
                      type="text"
                      required
                      value={editingProduct.name || ''}
                      onChange={(e) =>
                        setEditingProduct((p) => ({ ...p, name: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Catégorie</label>
                    <input
                      type="text"
                      required
                      value={editingProduct.category || ''}
                      onChange={(e) =>
                        setEditingProduct((p) => ({ ...p, category: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Prix (FCFA)</label>
                    <input
                      type="number"
                      min={100}
                      required
                      value={editingProduct.price_fcfa ?? 0}
                      onChange={(e) =>
                        setEditingProduct((p) => ({ ...p, price_fcfa: Number(e.target.value) }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Stock disponible</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={editingProduct.stock ?? 0}
                      onChange={(e) =>
                        setEditingProduct((p) => ({ ...p, stock: Number(e.target.value) }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Image du produit (sélection depuis la médiathèque)
                  </label>
                  <select
                    value={editingProduct.image_url || ''}
                    onChange={(e) =>
                      setEditingProduct((p) => ({ ...p, image_url: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                  >
                    {media.map((m) => (
                      <option key={m.id} value={m.url}>
                        [{m.category}] {m.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Description</label>
                  <textarea
                    rows={3}
                    required
                    value={editingProduct.description || ''}
                    onChange={(e) =>
                      setEditingProduct((p) => ({ ...p, description: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={savingProduct}
                    className="px-5 py-2.5 rounded-xl bg-[#C8102E] text-white text-xs font-bold cursor-pointer"
                  >
                    {savingProduct ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="px-4 py-2.5 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="bg-white border border-stone-200 rounded-2xl p-5 flex gap-4 items-start"
                >
                  <div className="w-28 h-24 bg-stone-50 border border-stone-200 rounded-xl p-1.5 shrink-0 flex items-center justify-center">
                    <img
                      src={product.image_url}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display font-bold text-base text-stone-900">
                          {product.name}
                        </h3>
                        <p className="text-xs text-stone-500">
                          {product.category} ·{' '}
                          <span className={product.is_active ? 'text-[#15803D]' : 'text-stone-400'}>
                            {product.is_active ? 'Actif' : 'Désactivé'}
                          </span>
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-sm text-[#C8102E] shrink-0">
                        {formatFcfa(product.price_fcfa)}
                      </span>
                    </div>

                    <p className="text-xs text-stone-600 line-clamp-2">{product.description}</p>

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                      <span className="font-mono tabular-nums font-semibold text-stone-700 mr-2">
                        Stock : {product.stock}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingProduct(product)}
                        className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-50 font-semibold cursor-pointer"
                      >
                        Modifier
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleProductActive(product)}
                        className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-50 font-semibold cursor-pointer"
                      >
                        {product.is_active ? 'Désactiver' : 'Activer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product)}
                        className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        aria-label={`Supprimer ${product.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: IMAGES & BANNIÈRES */}
        {activeTab === 'media' && (
          <div className="space-y-8">
            {/* Upload Original Image Form */}
            <form
              onSubmit={handleUploadMedia}
              className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
            >
              <div>
                <h2 className="font-display font-bold text-base text-stone-900">
                  Importer une image originale (PNG, JPG, WEBP)
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Les fichiers importés sont stockés intacts sur le serveur sans aucun recadrage ni
                  traitement IA.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Fichier image</label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    required
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-stone-700 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-stone-100 file:font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Titre descriptif</label>
                  <input
                    type="text"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="Ex : Affiche Poulet Fermier"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Catégorie</label>
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value as MediaAsset['category'])}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                  >
                    {MEDIA_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={uploading || !uploadFile}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8102E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>Importer dans la médiathèque</span>
              </button>
            </form>

            {/* Media Library Grid */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display font-bold text-base text-stone-900">
                  Médiathèque par catégorie
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {['Toutes', ...MEDIA_CATEGORIES].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMediaFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        mediaFilter === cat
                          ? 'bg-stone-900 text-white'
                          : 'bg-white border border-stone-200 text-stone-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {assignAssetUrl && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-bold text-stone-900">Appliquer cette image au produit :</span>
                    <select
                      value={assignProductId}
                      onChange={(e) => setAssignProductId(Number(e.target.value))}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAssignImageToProduct}
                      className="px-4 py-1.5 rounded-lg bg-[#C8102E] text-white text-xs font-bold cursor-pointer"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignAssetUrl(null)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 text-xs cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {filteredMedia.map((asset) => (
                  <div
                    key={asset.id}
                    className="bg-white border border-stone-200 rounded-2xl p-3 flex flex-col justify-between gap-3"
                  >
                    <div className="aspect-[3/2] bg-stone-50 rounded-xl overflow-hidden flex items-center justify-center p-1">
                      <img
                        src={asset.url}
                        alt={asset.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-stone-900 truncate">{asset.title}</p>
                      <p className="text-[11px] text-stone-500">
                        {asset.category} · {asset.is_original_system ? 'Fichier officiel' : 'Importé'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setAssignAssetUrl(asset.url)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-stone-300 text-[11px] font-semibold hover:bg-stone-50 cursor-pointer"
                      >
                        Assigner produit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBannerImageUrl(asset.url);
                          setBannerTitle(asset.title);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-[11px] font-semibold hover:bg-stone-50 cursor-pointer"
                      >
                        Bannière
                      </button>
                      {!asset.is_original_system && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMedia(asset)}
                          aria-label={`Supprimer ${asset.title}`}
                          className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Homepage Banners Management */}
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
              <h3 className="font-display font-bold text-base text-stone-900">
                Bannières de la page d’accueil
              </h3>

              <form onSubmit={handleCreateBanner} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  placeholder="Titre de la bannière"
                  className="px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
                <input
                  type="text"
                  value={bannerSubtitle}
                  onChange={(e) => setBannerSubtitle(e.target.value)}
                  placeholder="Sous-titre (facultatif)"
                  className="px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
                <div className="flex gap-2">
                  <select
                    required
                    value={bannerImageUrl}
                    onChange={(e) => setBannerImageUrl(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-stone-300 text-sm"
                  >
                    <option value="">Choisir une image...</option>
                    {media.map((m) => (
                      <option key={m.id} value={m.url}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    Ajouter
                  </button>
                </div>
              </form>

              <div className="divide-y divide-stone-100">
                {banners.map((b) => (
                  <div key={b.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={b.image_url}
                        alt={b.title}
                        referrerPolicy="no-referrer"
                        className="w-20 h-12 object-contain bg-stone-50 rounded-lg border border-stone-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-stone-900 truncate">{b.title}</p>
                        <p className="text-xs text-stone-500">
                          {b.is_active ? 'Visible sur l’accueil' : 'Masquée'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleBanner(b)}
                        className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold cursor-pointer"
                      >
                        {b.is_active ? 'Désactiver' : 'Activer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBanner(b.id)}
                        className="p-1.5 rounded-lg border border-red-200 text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: COMMANDES & LIVRAISONS */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-extrabold text-stone-900">
              Suivi des commandes, paiements et livraisons
            </h2>

            {orders.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-sm text-stone-500">
                Aucune commande enregistrée pour l’instant.
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2.5 text-sm">
                          <span className="font-mono font-bold text-[#C8102E]">{order.reference}</span>
                          <span className="text-stone-300">·</span>
                          <span className="font-bold text-stone-900">{order.customer_name}</span>
                          <span className="text-stone-300">·</span>
                          <span className="font-mono text-xs text-stone-600">{order.customer_phone}</span>
                        </div>
                        <p className="text-xs text-stone-500">
                          {order.delivery_address}, {order.city_neighborhood} ({order.delivery_zone})
                        </p>
                        {order.notes && (
                          <p className="text-xs text-stone-600 italic">Note : {order.notes}</p>
                        )}
                      </div>

                      <div className="text-right">
                        <p className="font-mono tabular-nums text-lg font-extrabold text-stone-900">
                          {formatFcfa(order.total_fcfa)}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {formatPaymentMethodLabel(order.payment_method)}
                          {order.whatsapp_sent ? ' · WhatsApp ouvert' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                      <div className="space-y-1 text-xs text-stone-700">
                        {(order.items || []).map((item, idx) => (
                          <div key={idx} className="flex justify-between">
                            <span>
                              {item.product_name} × {item.quantity}
                            </span>
                            <span className="font-mono tabular-nums font-semibold">
                              {formatFcfa(item.line_total_fcfa)}
                            </span>
                          </div>
                        ))}
                        <div className="flex justify-between text-stone-500 pt-1 border-t border-stone-100">
                          <span>Livraison</span>
                          <span className="font-mono tabular-nums">
                            {order.delivery_fee_fcfa === 0 ? 'Gratuit' : formatFcfa(order.delivery_fee_fcfa)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-3 md:justify-end">
                        <div>
                          <label className="block text-[11px] font-bold text-stone-500 mb-1">
                            Statut paiement
                          </label>
                          <select
                            value={order.payment_status}
                            onChange={(e) =>
                              handleUpdateOrder(order.id, {
                                payment_status: e.target.value as PaymentStatus,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold bg-white"
                          >
                            {PAYMENT_STATUSES.map((ps) => (
                              <option key={ps} value={ps}>
                                {ps}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-stone-500 mb-1">
                            Statut livraison
                          </label>
                          <select
                            value={order.order_status}
                            onChange={(e) =>
                              handleUpdateOrder(order.id, {
                                order_status: e.target.value as OrderStatus,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold bg-white"
                          >
                            {ORDER_STATUSES.map((os) => (
                              <option key={os} value={os}>
                                {os}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: PAIEMENTS MOBILE MONEY & DÉPLOIEMENT */}
        {activeTab === 'payments' && paymentConfig && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-base text-stone-900">
                    MTN Mobile Money (MoMo Collection API)
                  </h3>
                  <span
                    className={`text-xs font-bold ${
                      paymentConfig.mtnMomoConfigured ? 'text-[#15803D]' : 'text-amber-700'
                    }`}
                  >
                    {paymentConfig.mtnMomoConfigured ? 'Connecté' : 'Identifiants requis'}
                  </span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Environnement cible : <span className="font-mono">{paymentConfig.mtnTargetEnv}</span>.
                  Les clés sont protégées côté serveur et ne transitent jamais vers le navigateur.
                </p>
                {!paymentConfig.mtnMomoConfigured && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
                    <p className="font-bold text-amber-900">Variables serveur à renseigner :</p>
                    <p className="font-mono text-[11px] text-amber-800">
                      {paymentConfig.missingMtnVars.join(', ')}
                    </p>
                  </div>
                )}
                <p className="text-[11px] text-stone-500">
                  URL Webhook MTN : <span className="font-mono">{paymentConfig.callbackBaseUrl}/api/payments/webhook/mtn-momo</span>
                </p>
              </div>

              <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-base text-stone-900">
                    Celtis Money (API Marchand / Agrégateur Bénin)
                  </h3>
                  <span
                    className={`text-xs font-bold ${
                      paymentConfig.celtisConfigured ? 'text-[#15803D]' : 'text-amber-700'
                    }`}
                  >
                    {paymentConfig.celtisConfigured ? 'Connecté' : 'Identifiants requis'}
                  </span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Vérification cryptographique HMAC sur chaque notification entrante avant confirmation
                  d’une commande.
                </p>
                {!paymentConfig.celtisConfigured && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
                    <p className="font-bold text-amber-900">Variables serveur à renseigner :</p>
                    <p className="font-mono text-[11px] text-amber-800">
                      {paymentConfig.missingCeltisVars.join(', ')}
                    </p>
                  </div>
                )}
                <p className="text-[11px] text-stone-500">
                  URL Webhook Celtis : <span className="font-mono">{paymentConfig.callbackBaseUrl}/api/payments/webhook/celtis</span>
                </p>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 font-display font-bold text-base text-stone-900">
                  <ShieldCheck className="w-5 h-5 text-[#15803D]" />
                  <span>Préparation à la publication sur Netlify</span>
                </div>
                <button
                  type="button"
                  disabled={downloadingZip}
                  onClick={handleDownloadZip}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8102E] hover:bg-[#9F0B24] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {downloadingZip ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Télécharger le projet (.zip)</span>
                </button>
              </div>
              <ul className="text-xs text-stone-600 space-y-2 list-disc pl-5 leading-relaxed">
                <li>
                  <strong>Déploiement Netlify complet (avec API &amp; Netlify Blobs) :</strong> décompressez l’archive puis importez le dossier via <strong>GitHub / GitLab</strong> sur Netlify, ou exécutez <span className="font-mono">npm install &amp;&amp; npx netlify-cli deploy --build --prod</span> (le glisser-déposer statique de Netlify n’exécute pas les fonctions backend).
                </li>
                <li>
                  <strong>Variables d’environnement Netlify :</strong> définissez <span className="font-mono">SESSION_SECRET</span>, <span className="font-mono">ADMIN_USERNAME</span>, <span className="font-mono">ADMIN_PASSWORD</span>, <span className="font-mono">APP_URL</span> et vos identifiants MTN MoMo / Celtis Money dans <em>Site configuration → Environment variables</em>.
                </li>
                <li>
                  <strong>Images originales :</strong> tous les visuels officiels sont inclus intacts dans <span className="font-mono">public/assets/aistudio/</span>.
                </li>
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
