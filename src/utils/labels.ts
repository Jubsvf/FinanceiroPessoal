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
