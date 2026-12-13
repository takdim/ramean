import { getRegisteredGames } from '@games/registry';
import { getRegisteredMabarMetas } from '@games-mabar/_core/registry';
import { FAQ_ITEMS } from '../pages/FaqPage';

export const DEFAULT_PUBLIC_URL = 'https://ramean.aaaiiimmm.dev';

export interface RouteSeoMeta {
  path: string;
  title: string;
  description: string;
  robots: string;
  ogType: 'website';
  changefreq?: 'daily' | 'weekly' | 'monthly';
  priority?: string;
}

export const PRERENDER_ROUTES = [
  '/',
  '/games',
  '/cara-main',
  '/faq',
  '/privasi',
  '/mabar',
] as const;

export const ROUTE_SEO: Record<string, RouteSeoMeta> = {
  '/': {
    path: '/',
    title: 'Ramean | Main Bareng, HP Jadi Controller!',
    description:
      'Platform party game browser gratis dengan 23 game lokal. Buka 1 layar di laptop atau TV lalu scan QR pakai HP jadi controller, atau main 4 game Mabar HP. Tanpa install, tanpa akun!',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '1.0',
  },
  '/games': {
    path: '/games',
    title: 'Katalog 23 Party Game Browser Gratis | Ramean',
    description:
      'Jelajahi 23 game lokal Ramean: 19 game Layar Bersama (Ubin Lava 3D, Tarkam Bola 3D, Oper Mercon 3D, Hujan Mortir 3D, Lomba 17-an 3D, Bom Kampung 3D, Tetris Battle 3D, Arung Jeram 3D, Maling Kosan 3D, Tali Jodoh 3D, Coret Cepat, Balap Liar, Dapur Rusuh 3D, Giring Bebek 3D, Pancing Rusuh 3D, Kuis Cepat, Dorong-dorongan 3D, Rebut Receh 3D, Rebut Petak) dan 4 game Mabar HP (Kartu Warna, Siapa Cepu?, Jinak Bom, Tebak Angka).',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9',
  },
  '/cara-main': {
    path: '/cara-main',
    title: 'Cara Main Ramean | Scan QR & HP Jadi Controller',
    description:
      'Panduan singkat 3 langkah main Ramean bareng teman di laptop/TV atau mode Mabar HP. Tanpa install aplikasi, tanpa daftar akun, langsung main di browser.',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'monthly',
    priority: '0.8',
  },
  '/faq': {
    path: '/faq',
    title: 'Tanya Jawab (FAQ) | Ramean',
    description:
      'Jawaban lengkap seputar Ramean: cara koneksi Wi-Fi atau paket data, jumlah pemain 2–8 orang, reconnect otomatis, audio Safari iOS, dan Mode Ringan untuk TV.',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'monthly',
    priority: '0.7',
  },
  '/privasi': {
    path: '/privasi',
    title: 'Kebijakan Privasi | Ramean',
    description:
      'Ramean tidak meminta akun, email, atau data pribadi. Room dan skor hanya tersimpan sementara di memori server selama sesi bermain berlangsung.',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'monthly',
    priority: '0.4',
  },
  '/mabar': {
    path: '/mabar',
    title: 'Mabar HP: Main Bareng Tanpa Layar TV | Ramean',
    description:
      'Main game pesta Kartu Warna, Siapa Cepu?, Jinak Bom, dan Tebak Angka langsung dari HP masing-masing, dekat atau jauh, tanpa install aplikasi dan bisa ditambah bot.',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.8',
  },
};

export function normalizeRoutePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

export function getPublicBaseUrl(override?: string): string {
  const envUrl =
    override ??
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_PUBLIC_URL
      ? String(import.meta.env.VITE_PUBLIC_URL)
      : undefined) ??
    (typeof process !== 'undefined' && process.env?.VITE_PUBLIC_URL
      ? process.env.VITE_PUBLIC_URL
      : undefined) ??
    DEFAULT_PUBLIC_URL;
  return envUrl.replace(/\/+$/, '');
}

export function getSeoForPath(pathname: string): RouteSeoMeta {
  const norm = normalizeRoutePath(pathname);
  if (ROUTE_SEO[norm]) return ROUTE_SEO[norm];

  if (norm.startsWith('/host/')) {
    return {
      path: norm,
      title: 'Ruang Host | Ramean',
      description: 'Layar host room Ramean untuk bermain bareng 2-8 pemain.',
      robots: 'noindex, nofollow',
      ogType: 'website',
    };
  }
  if (norm === '/join' || norm.startsWith('/join/')) {
    return {
      path: norm,
      title: 'Gabung Room | Ramean',
      description: 'Masukkan kode room 4 huruf dan pakai HP kamu jadi controller Ramean.',
      robots: 'noindex, nofollow',
      ogType: 'website',
    };
  }
  if (norm.startsWith('/mabar/')) {
    return {
      path: norm,
      title: 'Room Mabar HP | Ramean',
      description: 'Gabung room Mabar HP di Ramean untuk main bareng lewat ponsel.',
      robots: 'noindex, nofollow',
      ogType: 'website',
    };
  }
  return {
    path: norm,
    title: 'Halaman Tidak Ditemukan | Ramean',
    description: 'Halaman yang kamu cari tidak tersedia di Ramean.',
    robots: 'noindex, nofollow',
    ogType: 'website',
  };
}

export function buildCanonicalUrl(pathname: string, baseUrl: string): string {
  const norm = normalizeRoutePath(pathname);
  return norm === '/' ? `${baseUrl}/` : `${baseUrl}${norm}`;
}

export function buildJsonLd(pathname: string, baseUrl: string): Record<string, unknown> | null {
  const norm = normalizeRoutePath(pathname);
  const meta = getSeoForPath(norm);
  const ogImage = `${baseUrl}/og-image.png`;

  if (norm === '/') {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          name: 'Ramean',
          url: `${baseUrl}/`,
          inLanguage: 'id-ID',
          description: meta.description,
        },
        {
          '@type': 'WebApplication',
          name: 'Ramean',
          url: `${baseUrl}/`,
          image: ogImage,
          applicationCategory: 'GameApplication',
          operatingSystem: 'Web',
          inLanguage: 'id-ID',
          description: meta.description,
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'IDR',
          },
        },
      ],
    };
  }

  if (norm === '/games') {
    const sharedGames = getRegisteredGames().map((g) => ({
      id: g.meta.id,
      name: g.meta.name,
      description: g.meta.description,
      minPlayers: g.meta.minPlayers,
      maxPlayers: g.meta.maxPlayers,
    }));
    const mabarGames = getRegisteredMabarMetas().map((g) => ({
      id: g.id,
      name: g.title,
      description: g.description,
      minPlayers: g.minPlayers,
      maxPlayers: g.maxPlayers,
    }));
    const allGames = [...sharedGames, ...mabarGames];

    return {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: meta.title,
      url: `${baseUrl}/games`,
      inLanguage: 'id-ID',
      description: meta.description,
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: allGames.length,
        itemListElement: allGames.map((game, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          item: {
            '@type': 'VideoGame',
            name: game.name,
            description: game.description,
            url: `${baseUrl}/games#${game.id}`,
            playMode: 'MultiPlayer',
            gamePlatform: 'Web Browser',
            inLanguage: 'id-ID',
            numberOfPlayers: {
              '@type': 'QuantitativeValue',
              minValue: game.minPlayers,
              maxValue: game.maxPlayers,
            },
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'IDR',
            },
          },
        })),
      },
    };
  }

  if (norm === '/faq') {
    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      name: meta.title,
      url: `${baseUrl}/faq`,
      inLanguage: 'id-ID',
      mainEntity: FAQ_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    };
  }

  if (norm === '/cara-main') {
    return {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: 'Cara Main Ramean Bareng Teman',
      description: meta.description,
      inLanguage: 'id-ID',
      step: [
        {
          '@type': 'HowToStep',
          position: 1,
          name: 'Buka Ramean di Laptop atau TV',
          text: 'Buka ramean.aaaiiimmm.dev di laptop atau TV lalu klik Bikin Room untuk memunculkan kode 4 huruf dan QR code.',
        },
        {
          '@type': 'HowToStep',
          position: 2,
          name: 'Scan QR dari HP Masing-masing',
          text: 'Teman-teman cukup scan QR atau ketik kode 4 huruf di browser HP untuk langsung berubah jadi stik controller tanpa install dan tanpa login.',
        },
        {
          '@type': 'HowToStep',
          position: 3,
          name: 'Pilih Game dan Main Bareng',
          text: 'Pilih salah satu dari 19 game Layar Bersama atau coba 4 game Mabar HP (Kartu Warna, Siapa Cepu?, Jinak Bom, Tebak Angka) dari mana saja.',
        },
      ],
    };
  }

  if (norm === '/mabar' || norm === '/privasi') {
    return {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: meta.title,
      url: `${baseUrl}${norm}`,
      inLanguage: 'id-ID',
      description: meta.description,
    };
  }

  return null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applyClientRouteSeo(pathname: string): void {
  if (typeof document === 'undefined') return;
  const baseUrl = getPublicBaseUrl();
  const meta = getSeoForPath(pathname);
  const canonical = buildCanonicalUrl(meta.path, baseUrl);
  const ogImage = `${baseUrl}/og-image.png`;

  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);
  upsertCanonical(canonical);

  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', canonical);
  upsertMeta('property', 'og:type', meta.ogType);
  upsertMeta('property', 'og:site_name', 'Ramean');
  upsertMeta('property', 'og:locale', 'id_ID');
  upsertMeta('property', 'og:image', ogImage);

  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', ogImage);

  const jsonLd = buildJsonLd(pathname, baseUrl);
  const existingScript = document.getElementById('ramean-jsonld');
  if (jsonLd) {
    const script = existingScript ?? document.createElement('script');
    script.id = 'ramean-jsonld';
    script.setAttribute('type', 'application/ld+json');
    script.textContent = JSON.stringify(jsonLd);
    if (!existingScript) document.head.appendChild(script);
  } else if (existingScript) {
    existingScript.remove();
  }
}
