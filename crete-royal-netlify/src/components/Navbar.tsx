import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';

interface NavbarProps {
  cartCount: number;
  onOpenCart: () => void;
  onNavigateHome: () => void;
}

const LOGO_URL = '/assets/aistudio/Embl_me_circulaire_Cr_te_Royal_75e2c597.png';

const NAV_LINKS = [
  { label: 'ACCUEIL', href: '#accueil' },
  { label: 'NOS PRODUITS', href: '#produits' },
  { label: 'À PROPOS', href: '#a-propos' },
  { label: 'LIVRAISON', href: '#livraison' },
  { label: 'CONTACT', href: '#contact' },
];

export default function Navbar({ cartCount, onOpenCart, onNavigateHome }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLinkClick = (href: string) => {
    setMobileOpen(false);
    onNavigateHome();
    setTimeout(() => {
      const target = document.querySelector(href);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    }, 30);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand Title + Official Circular Logo */}
        <a
          href="#accueil"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('#accueil');
          }}
          className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] rounded-md"
        >
          <img
            src={LOGO_URL}
            alt="Logo officiel CRÊTE ROYAL"
            referrerPolicy="no-referrer"
            className="h-11 w-11 object-contain shrink-0"
          />
          <span className="font-display text-xl font-extrabold tracking-tight text-[#C8102E]">
            CRÊTE ROYAL
          </span>
        </a>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-semibold text-stone-700" aria-label="Navigation principale">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick(link.href);
              }}
              className="whitespace-nowrap shrink-0 py-1 hover:text-[#C8102E] border-b-2 border-transparent hover:border-[#F5B700] transition-colors"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary action (Cart) + mobile menu toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C8102E] hover:bg-[#9F0B24] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>Panier</span>
            <span className="tabular-nums bg-[#F5B700] text-stone-950 font-bold text-xs px-2 py-0.5 rounded-md">
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="lg:hidden inline-flex items-center justify-center p-2.5 rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100 min-h-[42px] min-w-[42px]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <nav className="lg:hidden bg-white border-b border-stone-200 px-4 py-3 space-y-1" aria-label="Menu mobile">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick(link.href);
              }}
              className="block px-3 py-2.5 rounded-lg text-sm font-semibold text-stone-800 hover:bg-stone-50 hover:text-[#C8102E]"
            >
              {link.label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}
