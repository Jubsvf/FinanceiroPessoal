import {
  Briefcase,
  Car,
  CreditCard,
  Film,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  PiggyBank,
  Repeat,
  ShoppingBag,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { AccountType, PaymentMethod } from '../types/finance';
import {
  ACCOUNT_TYPE_LABELS_I18N,
  ICON_LABELS_I18N,
  Language,
  PAYMENT_METHOD_LABELS_I18N,
} from '../i18n/translations';

export const ICON_MAP: Record<string, LucideIcon> = {
  Home,
  Utensils,
  Car,
  HeartPulse,
  GraduationCap,
  Film,
  ShoppingBag,
  Repeat,
  PiggyBank,
  Briefcase,
  Laptop,
  TrendingUp,
  CreditCard,
  Wallet,
  Tag,
};

export const ICON_OPTIONS = Object.keys(ICON_MAP);

export function getCategoryIcon(iconName?: string | null): LucideIcon {
  if (iconName && ICON_MAP[iconName]) {
    return ICON_MAP[iconName];
  }
  return Tag;
}

export function getIconLabel(iconName: string, lang: Language = 'pt'): string {
  return ICON_LABELS_I18N[lang][iconName] ?? iconName;
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> =
  ACCOUNT_TYPE_LABELS_I18N.pt;

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> =
  PAYMENT_METHOD_LABELS_I18N.pt;

export interface ColorPalettePreset {
  id: string;
  labelPt: string;
  labelEn: string;
  colors: string[];
}

export const MOSS_PALETTE_OPTIONS = [
  '#3F5A36', // Verde-musgo
  '#2E6F40', // Verde-folha
  '#4F6272', // Ardósia (Vale)
  '#8C6D46', // Ocre suave
  '#9A3412', // Terracota fechada
  '#6B4E71', // Ameixa fechada
  '#374151', // Grafite
  '#0F766E', // Petróleo suave
];

export const COLOR_PALETTES: ColorPalettePreset[] = [
  {
    id: 'moss',
    labelPt: 'Musgo & Creme',
    labelEn: 'Moss & Cream',
    colors: MOSS_PALETTE_OPTIONS,
  },
  {
    id: 'earth',
    labelPt: 'Terracota & Areia',
    labelEn: 'Earth & Sand',
    colors: [
      '#9A3412',
      '#B45309',
      '#C28B5B',
      '#8C6D46',
      '#785A4E',
      '#5C463B',
      '#A16207',
      '#6B5E4B',
    ],
  },
  {
    id: 'ocean',
    labelPt: 'Oceano & Névoa',
    labelEn: 'Ocean & Mist',
    colors: [
      '#0F766E',
      '#0E7490',
      '#1D4ED8',
      '#2563EB',
      '#4F6272',
      '#475569',
      '#334155',
      '#0D9488',
    ],
  },
  {
    id: 'berry',
    labelPt: 'Ameixa & Rosa',
    labelEn: 'Plum & Rose',
    colors: [
      '#6B4E71',
      '#7E22CE',
      '#9D174D',
      '#BE123C',
      '#B91C1C',
      '#C2410C',
      '#A21CAF',
      '#881337',
    ],
  },
  {
    id: 'garden',
    labelPt: 'Botânico Vivo',
    labelEn: 'Bright Garden',
    colors: [
      '#15803D',
      '#16A34A',
      '#4D7C0F',
      '#65A30D',
      '#059669',
      '#0284C7',
      '#D97706',
      '#DC2626',
    ],
  },
];

export const DISTINCT_CATEGORY_COLORS = [
  '#15803D', // Verde esmeralda
  '#2563EB', // Azul royal
  '#D97706', // Âmbar quente
  '#DC2626', // Vermelho carmim
  '#7C3AED', // Violeta
  '#0D9488', // Turquesa petróleo
  '#EA580C', // Laranja queimado
  '#BE185D', // Rosa framboesa
  '#0284C7', // Azul céu escuro
  '#4D7C0F', // Verde oliva vivo
  '#3F5A36', // Verde musgo
  '#475569', // Ardósia grafite
  '#A16207', // Ocre dourado
  '#9333EA', // Roxo ametista
  '#0891B2', // Ciano fechado
  '#4F46E5', // Índigo
  '#059669', // Verde menta escuro
  '#B45309', // Canela
  '#991B1B', // Vinho escuro
  '#334155', // Cinza azulado
];

function hslToHex(h: number, s: number, l: number): string {
  const sN = s / 100;
  const lN = l / 100;
  const c = (1 - Math.abs(2 * lN - 1)) * sN;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lN - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function pickNextUnusedColor(usedColors: string[]): string {
  const used = new Set(
    usedColors
      .filter((c) => typeof c === 'string')
      .map((c) => c.trim().toLowerCase())
  );
  for (const hex of DISTINCT_CATEGORY_COLORS) {
    if (!used.has(hex.toLowerCase())) {
      return hex;
    }
  }
  // Fallback determinístico caso existam mais de 20 categorias
  for (let i = 0; i < 60; i += 1) {
    const hue = (i * 137.508) % 360;
    const candidate = hslToHex(hue, 58, 42);
    if (!used.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return DISTINCT_CATEGORY_COLORS[0];
}

export function formatPercentage(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '0,0%';
  return `${value.toFixed(digits).replace('.', ',')}%`;
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
