import type { CategoryIconName } from '@/domain/types';

export interface DefaultCategorySeed {
  name: string;
  color: string;
  icon: CategoryIconName;
}

export const CATEGORY_COLORS = [
  '#10b981', // emerald
  '#f59e0b', // amber
  '#6366f1', // indigo
  '#06b6d4', // cyan
  '#f43f5e', // rose
  '#a855f7', // purple
  '#3b82f6', // blue
  '#ec4899', // pink
  '#84cc16', // lime
  '#71717a', // zinc
] as const;

export const DEFAULT_CATEGORIES: DefaultCategorySeed[] = [
  { name: 'Alimentação', color: '#f59e0b', icon: 'utensils' },
  { name: 'Mercado', color: '#10b981', icon: 'shopping-cart' },
  { name: 'Moradia', color: '#6366f1', icon: 'home' },
  { name: 'Transporte', color: '#06b6d4', icon: 'car' },
  { name: 'Saúde', color: '#f43f5e', icon: 'heart-pulse' },
  { name: 'Lazer', color: '#a855f7', icon: 'sparkles' },
  { name: 'Assinaturas', color: '#3b82f6', icon: 'repeat' },
  { name: 'Outros', color: '#71717a', icon: 'tag' },
];
