export type CoretCategoryId = 'campuran' | 'kuliner' | 'hewan' | 'tongkrongan' | 'aktivitas';

export type CoretSpeedId = 'kilat' | 'normal' | 'santai';

export type WordDifficulty = 'mudah' | 'sedang' | 'susah';

export interface CoretCategoryMeta {
  id: CoretCategoryId;
  label: string;
  badge: string;
  description: string;
}

export interface CoretSpeedMeta {
  id: CoretSpeedId;
  label: string;
  badge: string;
  drawSeconds: number;
  description: string;
}

export const CORET_CATEGORIES: Record<CoretCategoryId, CoretCategoryMeta> = {
  campuran: {
    id: 'campuran',
    label: 'Campuran Lokal',
    badge: '🎲 Campuran',
    description: 'Semua kategori: kuliner, hewan, tongkrongan, dan aktivitas',
  },
  kuliner: {
    id: 'kuliner',
    label: 'Kuliner & Jajanan',
    badge: '🍜 Kuliner',
    description: 'Makanan, minuman, dan jajanan favorit sehari-hari',
  },
  hewan: {
    id: 'hewan',
    label: 'Hewan & Alam',
    badge: '🐊 Hewan',
    description: 'Binatang lucu, unik, dan satwa khas Nusantara',
  },
  tongkrongan: {
    id: 'tongkrongan',
    label: 'Benda & Tongkrongan',
    badge: '🛵 Tongkrongan',
    description: 'Benda sehari-hari, kendaraan, dan suasana sekitar kita',
  },
  aktivitas: {
    id: 'aktivitas',
    label: 'Aktivitas & Aksi',
    badge: '🏃 Aktivitas',
    description: 'Kegiatan kocak yang menantang buat digambar cepat',
  },
};

export const CORET_SPEEDS: Record<CoretSpeedId, CoretSpeedMeta> = {
  kilat: {
    id: 'kilat',
    label: 'Kilat',
    badge: '⚡ Kilat (45d)',
    drawSeconds: 45,
    description: 'Tempo cepat, gambar seadanya asal ketebak!',
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    badge: '🎨 Normal (60d)',
    drawSeconds: 60,
    description: 'Pas buat detail gambar & tebak-tebakan seru',
  },
  santai: {
    id: 'santai',
    label: 'Santai',
    badge: '☕ Santai (75d)',
    drawSeconds: 75,
    description: 'Waktu lega buat bikin mahakarya kocak',
  },
};

export interface DrawPaletteColor {
  id: string;
  hex: string;
  label: string;
  isEraser?: boolean;
}

export const DRAW_PALETTE: readonly DrawPaletteColor[] = [
  { id: 'ink', hex: '#111111', label: 'Hitam' },
  { id: 'red', hex: '#EF4444', label: 'Merah' },
  { id: 'coral', hex: '#FF6B4A', label: 'Oranye' },
  { id: 'yellow', hex: '#F59E0B', label: 'Kuning' },
  { id: 'green', hex: '#22C55E', label: 'Hijau' },
  { id: 'sky', hex: '#0EA5E9', label: 'Biru' },
  { id: 'purple', hex: '#8B5CF6', label: 'Ungu' },
  { id: 'pink', hex: '#EC4899', label: 'Pink' },
  { id: 'brown', hex: '#8B5E3C', label: 'Cokelat' },
  { id: 'eraser', hex: '#FFFFFF', label: 'Hapus', isEraser: true },
] as const;

export const DRAW_BRUSH_SIZES = [
  { id: 'sm', label: 'Tipis', value: 0.007, previewPx: 6 },
  { id: 'md', label: 'Sedang', value: 0.015, previewPx: 12 },
  { id: 'lg', label: 'Tebal', value: 0.032, previewPx: 20 },
] as const;

export const DRAW_REACTIONS = ['😂', '🔥', '👏', '🤯'] as const;

export const CORET_TIMINGS = {
  countdownSeconds: 3,
  chooseWordSeconds: 10,
  revealSeconds: 5,
  earlyRevealDelaySeconds: 0.7,
} as const;

let selectedCategory: CoretCategoryId = 'campuran';
let selectedSpeed: CoretSpeedId = 'normal';

export function getSelectedCoretCategory(): CoretCategoryId {
  return selectedCategory;
}

export function setSelectedCoretCategory(category: CoretCategoryId): void {
  selectedCategory = category;
}

export function getSelectedCoretSpeed(): CoretSpeedId {
  return selectedSpeed;
}

export function setSelectedCoretSpeed(speed: CoretSpeedId): void {
  selectedSpeed = speed;
}
