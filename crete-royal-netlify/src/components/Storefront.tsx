import { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
} from 'lucide-react';
import {
  DELIVERY_ZONES,
  FREE_DELIVERY_THRESHOLD_FCFA,
  WHATSAPP_DISPLAY,
  WHATSAPP_NUMBER,
  type Banner,
  type Product,
} from '../types.ts';
import { formatFcfa, isSafeAssetUrl } from '../utils/format.ts';

interface StorefrontProps {
  products: Product[];
  banners: Banner[];
  loading: boolean;
  onAddToCart: (product: Product, openCart?: boolean) => void;
  onOpenAdmin: () => void;
  onOpenTracking: () => void;
}

const LOGO_URL = '/assets/aistudio/Embl_me_circulaire_Cr_te_Royal_75e2c597.png';
const ABOUT_IMAGE_URL = '/assets/aistudio/4_9961a733.png';
const FARM_CARE_IMAGE_URL = '/assets/aistudio/crete_royal_elevage_poule_oeufs_e6818ede.png';
const FAMILY_MEAL_IMAGE_URL = '/assets/aistudio/crete_royal_famille_poulet_oeufs_2c5e0cc2.png';
const DIRECT_SALE_IMAGE_URL = '/assets/aistudio/Achat_de_volaille_au_march__30699552.png';
const DELIVERY_MOTO_IMAGE_URL = '/assets/aistudio/5_6de4fcf2.png';
const DELIVERY_SMILES_IMAGE_URL = '/assets/aistudio/Sourires_et_livraison_CR_TE_ROYAL_bcd560ca.png';
const DISTRIBUTION_TRUCK_IMAGE_URL = '/assets/aistudio/7_-_Copie_bb35517e.png';
const DELIVERY_TEAM_IMAGE_URL = '/assets/aistudio/9a_43a0cdf7.png';

export default function Storefront({
  products,
  banners,
  loading,
  onAddToCart,
  onOpenAdmin,
  onOpenTracking,
}: StorefrontProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('Tous');
  const [bannerIndex, setBannerIndex] = useState(0);
  const [addedProductId, setAddedProductId] = useState<number | null>(null);

  const activeBanners =
    banners.length > 0
      ? banners
      : [
          {
            id: 0,
            title: 'CRÊTE ROYAL — Centre de Distribution',
            subtitle: 'Ensemble pour une alimentation saine et de qualité !',
            image_url: '/assets/aistudio/10_1097c210.png',
            is_active: true,
            sort_order: 1,
            created_at: '',
          },
        ];

  const currentBanner = activeBanners[bannerIndex % activeBanners.length];

  const categories = ['Tous', ...Array.from(new Set(products.map((p) => p.category)))];
  const filteredProducts =
    categoryFilter === 'Tous' ? products : products.filter((p) => p.category === categoryFilter);

  const handleQuickAdd = (product: Product, openDrawer: boolean) => {
    onAddToCart(product, openDrawer);
    if (!openDrawer) {
      setAddedProductId(product.id);
      setTimeout(() => {
        setAddedProductId((curr) => (curr === product.id ? null : curr));
      }, 1500);
    }
  };

  return (
    <main>
      {/* SECTION 1: HERO & BANNIÈRE OFFICIELLE */}
      <section id="accueil" className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Editorial Copy & Primary CTA */}
            <div className="lg:col-span-5 space-y-6">
              <div className="flex items-center gap-3">
                <img
                  src={LOGO_URL}
                  alt="Emblème CRÊTE ROYAL"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 object-contain shrink-0"
                />
                <div className="text-xs font-semibold text-stone-600">
                  <span className="text-[#C8102E] font-bold">CRÊTE ROYAL</span>
                  <span className="mx-2" aria-hidden="true">·</span>
                  <span className="text-[#15803D]">Qualité · Fraîcheur · Confiance</span>
                </div>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold leading-[1.12] tracking-tight text-stone-900 text-balance">
                La qualité au service de votre alimentation
              </h1>

              <p className="text-base text-stone-600 leading-relaxed max-w-xl">
                CRÊTE ROYAL vous propose des poulets fermiers (Chair, Goliath, Pondeuse) et des
                plateaux d’œufs frais issus d’un élevage contrôlé au Bénin. Commandez en ligne
                en toute simplicité et recevez vos produits frais directement chez vous.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#produits"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#C8102E] hover:bg-[#9F0B24] text-white font-bold text-sm tracking-wide transition-colors shadow-sm min-h-[48px]"
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  <span>COMMANDER MAINTENANT</span>
                </a>

                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-sm transition-colors min-h-[48px]"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>WhatsApp {WHATSAPP_DISPLAY}</span>
                </a>
              </div>

              {/* Clean unboxed trust metadata row */}
              <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-stone-600">
                <span>MTN Mobile Money &amp; Celtis Money</span>
                <span aria-hidden="true">·</span>
                <span>Livraison rapide au Bénin</span>
                <span aria-hidden="true">·</span>
                <span>Commande sans inscription</span>
              </div>
            </div>

            {/* Official Original Campaign Banner (object-contain, untouched) */}
            <div className="lg:col-span-7">
              <div className="relative bg-stone-50 border border-stone-200 rounded-2xl overflow-hidden p-2 sm:p-3">
                <div className="aspect-[16/9] w-full flex items-center justify-center bg-white rounded-xl overflow-hidden">
                  {isSafeAssetUrl(currentBanner.image_url) ? (
                    <img
                      src={currentBanner.image_url}
                      alt={currentBanner.title || 'Bannière officielle CRÊTE ROYAL'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="text-center p-8 text-stone-500 text-sm">
                      {currentBanner.title}
                    </div>
                  )}
                </div>

                {activeBanners.length > 1 && (
                  <div className="mt-2.5 flex items-center justify-between px-2">
                    <span className="text-xs font-medium text-stone-600 truncate">
                      {currentBanner.title}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label="Bannière précédente"
                        onClick={() =>
                          setBannerIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length)
                        }
                        className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-xs font-mono tabular-nums text-stone-500 px-1">
                        {(bannerIndex % activeBanners.length) + 1}/{activeBanners.length}
                      </span>
                      <button
                        type="button"
                        aria-label="Bannière suivante"
                        onClick={() => setBannerIndex((prev) => (prev + 1) % activeBanners.length)}
                        className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: NOS PRODUITS */}
      <section id="produits" className="py-14 lg:py-20 bg-[#FAF9F6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-bold tracking-wider text-[#C8102E] uppercase mb-1.5">
                Catalogue officiel
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-900 text-balance">
                Nos produits fermiers &amp; œufs frais
              </h2>
            </div>

            {/* Category filter tabs */}
            <div className="inline-flex items-center gap-1 p-1 bg-stone-200/70 rounded-xl self-start">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-white text-[#C8102E] shadow-sm'
                      : 'text-stone-700 hover:text-stone-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
              {[1, 2, 3, 4].map((skeleton) => (
                <div
                  key={skeleton}
                  className="bg-white border border-stone-200 rounded-2xl p-5 animate-pulse space-y-4"
                >
                  <div className="aspect-[3/2] bg-stone-100 rounded-xl" />
                  <div className="h-5 w-1/2 bg-stone-200 rounded" />
                  <div className="h-4 w-full bg-stone-100 rounded" />
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center text-stone-600">
              Aucun produit disponible dans cette catégorie pour le moment.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
              {filteredProducts.map((product) => {
                const inStock = product.stock > 0;
                const justAdded = addedProductId === product.id;

                return (
                  <article
                    key={product.id}
                    className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    {/* Original Product Poster Image — strictly object-contain */}
                    <div className="bg-stone-50 border-b border-stone-100 p-3">
                      <div className="aspect-[3/2] w-full flex items-center justify-center bg-white rounded-xl overflow-hidden">
                        {isSafeAssetUrl(product.image_url) ? (
                          <img
                            src={product.image_url}
                            alt={`${product.name} CRÊTE ROYAL - ${formatFcfa(product.price_fcfa)}`}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="text-stone-400 text-sm">{product.name}</div>
                        )}
                      </div>
                    </div>

                    {/* Product Details */}
                    <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-medium text-stone-500">
                          <span>{product.category}</span>
                          <span className={inStock ? 'text-[#15803D] font-semibold' : 'text-[#C8102E] font-semibold'}>
                            {inStock ? `En stock (${product.stock})` : 'Rupture de stock'}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between gap-4">
                          <h3 className="font-display text-xl font-extrabold text-stone-900">
                            {product.name}
                          </h3>
                          <p className="font-mono tabular-nums text-lg font-bold text-[#C8102E] whitespace-nowrap shrink-0">
                            {formatFcfa(product.price_fcfa)}
                          </p>
                        </div>

                        <p className="text-sm text-stone-600 leading-relaxed">
                          {product.description}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                        <button
                          type="button"
                          disabled={!inStock}
                          onClick={() => handleQuickAdd(product, false)}
                          className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold border transition-colors cursor-pointer min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed ${
                            justAdded
                              ? 'bg-[#15803D] border-[#15803D] text-white'
                              : 'bg-white border-stone-300 text-stone-900 hover:border-[#C8102E] hover:text-[#C8102E]'
                          }`}
                        >
                          {justAdded ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>Ajouté au panier</span>
                            </>
                          ) : (
                            <>
                              <ShoppingBag className="w-4 h-4 shrink-0" />
                              <span>Ajouter au panier</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={!inStock}
                          onClick={() => handleQuickAdd(product, true)}
                          className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#C8102E] hover:bg-[#9F0B24] text-white text-sm font-bold transition-colors cursor-pointer min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <span>Commander</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3: À PROPOS & NOS ENGAGEMENTS */}
      <section id="a-propos" className="py-14 lg:py-20 bg-white border-y border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div>
                <p className="text-xs font-bold tracking-wider text-[#15803D] uppercase mb-1.5">
                  À propos &amp; Nos engagements
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-900 text-balance">
                  Une ferme avicole dédiée à la fraîcheur et à votre confiance
                </h2>
              </div>

              <p className="text-base text-stone-600 leading-relaxed">
                Chez CRÊTE ROYAL, chaque volaille et chaque plateau d’œufs bénéficient d’un suivi
                rigoureux de l’alimentation, de l’hygiène et de la chaîne de fraîcheur. Notre
                mission est d’offrir aux familles, restaurateurs et revendeurs du Bénin des
                produits sains au juste prix.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-stone-200 space-y-1.5">
                  <div className="flex items-center gap-2 text-[#C8102E] font-bold text-sm">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Qualité garantie</span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Élevage suivi et alimentation équilibrée pour une chair ferme et savoureuse.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-stone-200 space-y-1.5">
                  <div className="flex items-center gap-2 text-[#15803D] font-bold text-sm">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Fraîcheur assurée</span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Œufs ramassés quotidiennement et poulets préparés à la commande.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-stone-200 space-y-1.5">
                  <div className="flex items-center gap-2 text-stone-900 font-bold text-sm">
                    <CheckCircle2 className="w-4 h-4 text-[#F5B700] shrink-0" />
                    <span>Confiance totale</span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Prix transparents en FCFA et suivi direct de votre commande sur WhatsApp.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-stone-200 space-y-1.5">
                  <div className="flex items-center gap-2 text-[#C8102E] font-bold text-sm">
                    <Truck className="w-4 h-4 shrink-0" />
                    <span>Distribution maîtrisée</span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Livraison directe depuis notre centre de distribution ou retrait sur place.
                  </p>
                </div>
              </div>
            </div>

            {/* Official Farm & Trust Gallery (object-contain, untouched) */}
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-stone-50 border border-stone-200 rounded-2xl p-3">
                <div className="aspect-[3/2] w-full flex items-center justify-center bg-white rounded-xl overflow-hidden">
                  <img
                    src={ABOUT_IMAGE_URL}
                    alt="Produits fermiers CRÊTE ROYAL : poulets frais et œufs"
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <figure className="bg-stone-50 border border-stone-200 rounded-xl p-2 space-y-1.5">
                  <div className="aspect-[3/2] w-full flex items-center justify-center bg-white rounded-lg overflow-hidden">
                    <img
                      src={FARM_CARE_IMAGE_URL}
                      alt="Élevage avicole CRÊTE ROYAL et collecte d'œufs frais"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <figcaption className="text-[11px] font-medium text-stone-600 text-center">
                    Élevage &amp; œufs frais
                  </figcaption>
                </figure>

                <figure className="bg-stone-50 border border-stone-200 rounded-xl p-2 space-y-1.5">
                  <div className="aspect-[3/2] w-full flex items-center justify-center bg-white rounded-lg overflow-hidden">
                    <img
                      src={FAMILY_MEAL_IMAGE_URL}
                      alt="Famille dégustant les produits CRÊTE ROYAL"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <figcaption className="text-[11px] font-medium text-stone-600 text-center">
                    Pour toute la famille
                  </figcaption>
                </figure>

                <figure className="bg-stone-50 border border-stone-200 rounded-xl p-2 space-y-1.5">
                  <div className="aspect-[3/2] w-full flex items-center justify-center bg-white rounded-lg overflow-hidden">
                    <img
                      src={DIRECT_SALE_IMAGE_URL}
                      alt="Achat direct de volaille fraîche au point de vente CRÊTE ROYAL"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <figcaption className="text-[11px] font-medium text-stone-600 text-center">
                    Accueil &amp; vente directe
                  </figcaption>
                </figure>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: LIVRAISON */}
      <section id="livraison" className="py-14 lg:py-20 bg-[#FAF9F6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Official Delivery & Distribution Gallery (object-contain, untouched) */}
            <div className="lg:col-span-6 order-2 lg:order-1 space-y-4">
              <div className="bg-white border border-stone-200 rounded-2xl p-3">
                <div className="aspect-[3/2] w-full flex items-center justify-center bg-stone-50 rounded-xl overflow-hidden">
                  <img
                    src={DELIVERY_MOTO_IMAGE_URL}
                    alt="Livraison à domicile à moto CRÊTE ROYAL"
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <figure className="bg-white border border-stone-200 rounded-xl p-2 space-y-1.5">
                  <div className="aspect-[3/2] w-full flex items-center justify-center bg-stone-50 rounded-lg overflow-hidden">
                    <img
                      src={DELIVERY_SMILES_IMAGE_URL}
                      alt="Clientes satisfaites après livraison à domicile CRÊTE ROYAL"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <figcaption className="text-[11px] font-medium text-stone-600 text-center">
                    Livraison à domicile
                  </figcaption>
                </figure>

                <figure className="bg-white border border-stone-200 rounded-xl p-2 space-y-1.5">
                  <div className="aspect-[3/2] w-full flex items-center justify-center bg-stone-50 rounded-lg overflow-hidden">
                    <img
                      src={DISTRIBUTION_TRUCK_IMAGE_URL}
                      alt="Camion et Centre de Distribution CRÊTE ROYAL"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <figcaption className="text-[11px] font-medium text-stone-600 text-center">
                    Centre de Distribution
                  </figcaption>
                </figure>

                <figure className="bg-white border border-stone-200 rounded-xl p-2 space-y-1.5">
                  <div className="aspect-[3/2] w-full flex items-center justify-center bg-stone-50 rounded-lg overflow-hidden">
                    <img
                      src={DELIVERY_TEAM_IMAGE_URL}
                      alt="Équipe CRÊTE ROYAL préparant les volailles pour la livraison"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <figcaption className="text-[11px] font-medium text-stone-600 text-center">
                    Préparation soignée
                  </figcaption>
                </figure>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-6 order-1 lg:order-2">
              <div>
                <p className="text-xs font-bold tracking-wider text-[#C8102E] uppercase mb-1.5">
                  Livraison &amp; Retrait
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-900 text-balance">
                  Livraison rapide à domicile ou retrait au Centre de Distribution
                </h2>
              </div>

              <p className="text-base text-stone-600 leading-relaxed">
                Nous livrons à Cotonou, Abomey-Calavi, Sèmè-Podji, Porto-Novo et environs.
                La livraison est <strong className="text-[#15803D]">offerte dès {formatFcfa(FREE_DELIVERY_THRESHOLD_FCFA)}</strong> d’achat.
              </p>

              <div className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100 overflow-hidden">
                {DELIVERY_ZONES.map((zone) => (
                  <div
                    key={zone.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-stone-900">{zone.label}</p>
                      <p className="text-xs text-stone-500">{zone.eta}</p>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-stone-900 whitespace-nowrap shrink-0">
                      {zone.fee_fcfa === 0 ? 'Gratuit' : formatFcfa(zone.fee_fcfa)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: CONTACT & FOOTER */}
      <section id="contact" className="bg-stone-900 text-stone-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <img
                  src={LOGO_URL}
                  alt="CRÊTE ROYAL"
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 object-contain bg-white rounded-full p-0.5 shrink-0"
                />
                <div>
                  <h3 className="font-display text-lg font-extrabold text-white">CRÊTE ROYAL</h3>
                  <p className="text-xs text-[#F5B700]">La qualité au service de votre alimentation</p>
                </div>
              </div>
              <p className="text-sm text-stone-300 leading-relaxed">
                Centre de Distribution avicole : poulets de chair, poulets Goliath, pondeuses et
                plateaux d’œufs frais au Bénin.
              </p>
            </div>

            <div className="space-y-3 text-sm">
              <h4 className="font-display font-bold text-white text-base">Contact &amp; Horaires</h4>
              <p className="flex items-center gap-2.5 text-stone-300">
                <Phone className="w-4 h-4 text-[#F5B700] shrink-0" />
                <a href={`tel:+${WHATSAPP_NUMBER}`} className="hover:text-white font-mono tabular-nums">
                  {WHATSAPP_DISPLAY}
                </a>
              </p>
              <p className="flex items-center gap-2.5 text-stone-300">
                <MapPin className="w-4 h-4 text-[#F5B700] shrink-0" />
                <span>Centre de Distribution CRÊTE ROYAL, Bénin</span>
              </p>
              <p className="flex items-center gap-2.5 text-stone-300">
                <Clock className="w-4 h-4 text-[#F5B700] shrink-0" />
                <span>Lun – Sam : 07h30 – 19h30 · Dim : 08h00 – 14h00</span>
              </p>
            </div>

            <div className="space-y-4">
              <h4 className="font-display font-bold text-white text-base">Service client WhatsApp</h4>
              <p className="text-sm text-stone-300">
                Besoin d’un devis en gros ou d’un suivi de livraison ? Écrivez-nous directement.
              </p>
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-bold transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Discuter sur WhatsApp</span>
              </a>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-stone-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-400">
            <p>© {new Date().getFullYear()} CRÊTE ROYAL. Tous droits réservés.</p>
            <div className="flex flex-wrap items-center gap-6">
              <a href="#produits" className="hover:text-white">Nos Produits</a>
              <a href="#livraison" className="hover:text-white">Livraison</a>
              <button
                type="button"
                onClick={onOpenTracking}
                className="text-stone-300 hover:text-[#F5B700] cursor-pointer"
              >
                Suivre ma commande
              </button>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 text-stone-300 hover:text-[#F5B700] cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Espace Administrateur</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Floating WhatsApp Button (compact, non-obtrusive) */}
      <a
        href={`https://wa.me/${WHATSAPP_NUMBER}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Contacter CRÊTE ROYAL sur WhatsApp"
        className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#15803D] hover:bg-[#166534] text-white font-bold text-sm shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]"
      >
        <MessageCircle className="w-5 h-5 shrink-0" />
        <span className="hidden sm:inline">WhatsApp</span>
      </a>
    </main>
  );
}
