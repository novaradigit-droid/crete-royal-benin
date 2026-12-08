import { useCallback, useEffect, useState } from 'react';
import AdminDashboard from './components/AdminDashboard.tsx';
import CartCheckoutDrawer from './components/CartCheckoutDrawer.tsx';
import Navbar from './components/Navbar.tsx';
import OrderTrackingModal from './components/OrderTrackingModal.tsx';
import Storefront from './components/Storefront.tsx';
import type { Banner, CartItem, Product } from './types.ts';

const CART_STORAGE_KEY = 'crete_royal_cart_v1';

export default function App() {
  const [view, setView] = useState<'store' | 'admin'>(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'store'
  );
  const [products, setProducts] = useState<Product[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loadingStore, setLoadingStore] = useState(true);
  const [cartOpen, setCartOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as CartItem[];
    } catch {
      // ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    const onPopState = () => {
      setView(window.location.pathname.startsWith('/admin') ? 'admin' : 'store');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadStoreData = useCallback(async () => {
    try {
      const [prodRes, banRes] = await Promise.all([fetch('/api/products'), fetch('/api/banners')]);
      if (prodRes.ok) {
        const d = (await prodRes.json()) as { products: Product[] };
        setProducts(d.products);
        // Sync cart product prices/stock with live database
        setCart((prev) =>
          prev
            .map((item) => {
              const latest = d.products.find((p) => p.id === item.product.id);
              if (!latest || latest.stock <= 0) return null;
              return {
                product: latest,
                quantity: Math.min(item.quantity, latest.stock),
              };
            })
            .filter((x): x is CartItem => x !== null)
        );
      }
      if (banRes.ok) {
        const d = (await banRes.json()) as { banners: Banner[] };
        setBanners(d.banners);
      }
    } finally {
      setLoadingStore(false);
    }
  }, []);

  useEffect(() => {
    loadStoreData();
  }, [loadStoreData]);

  const navigateTo = (target: 'store' | 'admin') => {
    const nextPath = target === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setView(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = (product: Product, openDrawer = false) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, product, quantity: Math.min(product.stock, i.quantity + 1) }
            : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    if (openDrawer) {
      setCartOpen(true);
    }
  };

  const handleUpdateQty = (productId: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.product.id === productId
          ? { ...i, quantity: Math.min(i.product.stock, qty) }
          : i
      )
    );
  };

  const handleRemoveItem = (productId: number) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  if (view === 'admin') {
    return (
      <AdminDashboard
        onBackToStore={() => navigateTo('store')}
        onDataChanged={loadStoreData}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6]">
      <Navbar
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        onNavigateHome={() => navigateTo('store')}
      />

      <Storefront
        products={products}
        banners={banners}
        loading={loadingStore}
        onAddToCart={handleAddToCart}
        onOpenAdmin={() => navigateTo('admin')}
        onOpenTracking={() => setTrackingOpen(true)}
      />

      <CartCheckoutDrawer
        isOpen={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onOrderCreated={loadStoreData}
      />

      <OrderTrackingModal
        isOpen={trackingOpen}
        onClose={() => setTrackingOpen(false)}
      />
    </div>
  );
}
