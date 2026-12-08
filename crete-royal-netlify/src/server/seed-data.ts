import type { MediaAsset } from '../types.ts';

export const SEED_PRODUCTS = [
  {
    slug: 'poulet-de-chair',
    name: 'POULET DE CHAIR',
    category: 'Poulets',
    price_fcfa: 3500,
    description:
      'Poulet de chair fermier CRÊTE ROYAL, élevé dans des conditions d’hygiène strictes. Chair tendre, savoureuse et prête à cuisiner pour toute la famille.',
    image_url: '/assets/aistudio/Poulet_de_chair__fra_cheur_fermi_re_94c095aa.png',
    stock: 45,
    is_active: true,
    sort_order: 1,
  },
  {
    slug: 'poulet-goliath',
    name: 'POULET GOLIATH',
    category: 'Poulets',
    price_fcfa: 6000,
    description:
      'Poulet Goliath de grand gabarit, reconnu pour sa chair généreuse, ferme et authentique. Idéal pour les grands repas, cérémonies et réceptions.',
    image_url: '/assets/aistudio/Publicit__Poulet_Goliath___la_ferme_f2a25059.png',
    stock: 25,
    is_active: true,
    sort_order: 2,
  },
  {
    slug: 'poulet-pondeuse',
    name: 'POULET PONDEUSE',
    category: 'Poulets',
    price_fcfa: 3500,
    description:
      'Poule pondeuse sélectionnée CRÊTE ROYAL, élevée sainement à la ferme. Appréciée pour sa robustesse et sa saveur traditionnelle.',
    image_url: '/assets/aistudio/Affiche_color_e_de_poulet_fermier_c78a230a.png',
    stock: 30,
    is_active: true,
    sort_order: 3,
  },
  {
    slug: 'plateau-d-oeufs',
    name: "PLATEAU D'ŒUFS",
    category: 'Œufs',
    price_fcfa: 2600,
    description:
      'Plateau de 30 œufs frais de ferme, collectés chaque matin et triés avec soin. Fraîcheur garantie pour la cuisine quotidienne et la pâtisserie.',
    image_url: '/assets/aistudio/Plateau_d__ufs_frais___la_ferme_2f202134.png',
    stock: 60,
    is_active: true,
    sort_order: 4,
  },
];

export const SEED_MEDIA: Array<{
  title: string;
  category: MediaAsset['category'];
  url: string;
  filename: string;
}> = [
  {
    title: 'Logo officiel CRÊTE ROYAL',
    category: 'Logo & Identité',
    url: '/assets/aistudio/Embl_me_circulaire_Cr_te_Royal_75e2c597.png',
    filename: 'Embl_me_circulaire_Cr_te_Royal_75e2c597.png',
  },
  {
    title: 'Bannière Principale Famille CRÊTE ROYAL',
    category: 'Bannières',
    url: '/assets/aistudio/10_1097c210.png',
    filename: '10_1097c210.png',
  },
  {
    title: 'Affiche Ferme & Produits CRÊTE ROYAL',
    category: 'Bannières',
    url: '/assets/aistudio/4_9961a733.png',
    filename: '4_9961a733.png',
  },
  {
    title: 'Équipe & Camion de Livraison CRÊTE ROYAL',
    category: 'Ferme & Livraison',
    url: '/assets/aistudio/9a_43a0cdf7.png',
    filename: '9a_43a0cdf7.png',
  },
  {
    title: 'Affiche Poulet de Chair (3500F)',
    category: 'Produits',
    url: '/assets/aistudio/Poulet_de_chair__fra_cheur_fermi_re_94c095aa.png',
    filename: 'Poulet_de_chair__fra_cheur_fermi_re_94c095aa.png',
  },
  {
    title: 'Affiche Poulet Goliath (6000F)',
    category: 'Produits',
    url: '/assets/aistudio/Publicit__Poulet_Goliath___la_ferme_f2a25059.png',
    filename: 'Publicit__Poulet_Goliath___la_ferme_f2a25059.png',
  },
  {
    title: 'Affiche Poulet Pondeuse (3500F)',
    category: 'Produits',
    url: '/assets/aistudio/Affiche_color_e_de_poulet_fermier_c78a230a.png',
    filename: 'Affiche_color_e_de_poulet_fermier_c78a230a.png',
  },
  {
    title: "Affiche Plateau d'Œufs (2600F)",
    category: 'Produits',
    url: '/assets/aistudio/Plateau_d__ufs_frais___la_ferme_2f202134.png',
    filename: 'Plateau_d__ufs_frais___la_ferme_2f202134.png',
  },
  {
    title: 'Élevage avicole et collecte d’œufs frais',
    category: 'Ferme & Livraison',
    url: '/assets/aistudio/crete_royal_elevage_poule_oeufs_e6818ede.png',
    filename: 'crete_royal_elevage_poule_oeufs_e6818ede.png',
  },
  {
    title: 'Famille savourant les produits CRÊTE ROYAL',
    category: 'Bannières',
    url: '/assets/aistudio/crete_royal_famille_poulet_oeufs_2c5e0cc2.png',
    filename: 'crete_royal_famille_poulet_oeufs_2c5e0cc2.png',
  },
  {
    title: 'Vente directe et accueil client CRÊTE ROYAL',
    category: 'Ferme & Livraison',
    url: '/assets/aistudio/Achat_de_volaille_au_march__30699552.png',
    filename: 'Achat_de_volaille_au_march__30699552.png',
  },
  {
    title: 'Livraison à domicile à moto CRÊTE ROYAL',
    category: 'Ferme & Livraison',
    url: '/assets/aistudio/5_6de4fcf2.png',
    filename: '5_6de4fcf2.png',
  },
  {
    title: 'Clientes satisfaites après livraison CRÊTE ROYAL',
    category: 'Ferme & Livraison',
    url: '/assets/aistudio/Sourires_et_livraison_CR_TE_ROYAL_bcd560ca.png',
    filename: 'Sourires_et_livraison_CR_TE_ROYAL_bcd560ca.png',
  },
  {
    title: 'Camion et Centre de Distribution CRÊTE ROYAL',
    category: 'Ferme & Livraison',
    url: '/assets/aistudio/7_-_Copie_bb35517e.png',
    filename: '7_-_Copie_bb35517e.png',
  },
];

export const SEED_BANNERS = [
  {
    title: 'CRÊTE ROYAL — Centre de Distribution',
    subtitle: 'Ensemble pour une alimentation saine et de qualité !',
    image_url: '/assets/aistudio/10_1097c210.png',
    is_active: true,
    sort_order: 1,
  },
  {
    title: 'Élevage & Fraîcheur Fermière',
    subtitle: 'Poulets de chair, Goliath, pondeuses et plateaux d’œufs frais directement de notre ferme.',
    image_url: '/assets/aistudio/4_9961a733.png',
    is_active: true,
    sort_order: 2,
  },
];
