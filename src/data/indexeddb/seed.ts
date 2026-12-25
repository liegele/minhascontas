import type { CategoryIconName } from '@/domain/types';

export interface DefaultCategorySeed {
  name: string;
  color: string;
  icon: CategoryIconName;
}

export const CATEGORY_COLORS = [
  '#3b82f6', // blue
  '#0ea5e9', // sky
  '#06b6d4', // cyan
  '#14b8a6', // teal
  '#10b981', // emerald
  '#84cc16', // lime
  '#eab308', // yellow
  '#f59e0b', // amber
  '#f97316', // orange
  '#f43f5e', // rose
  '#ec4899', // pink
  '#a855f7', // purple
  '#6366f1', // indigo
  '#71717a', // zinc
] as const;

export const DEFAULT_CATEGORIES: DefaultCategorySeed[] = [
  { name: 'Moradia', color: '#6366f1', icon: 'home' },
  { name: 'Energia', color: '#eab308', icon: 'zap' },
  { name: 'Água', color: '#0ea5e9', icon: 'droplets' },
  { name: 'Gás', color: '#f97316', icon: 'flame' },
  { name: 'Internet', color: '#a855f7', icon: 'wifi' },
  { name: 'Celular', color: '#14b8a6', icon: 'smartphone' },
  { name: 'Alimentação', color: '#f59e0b', icon: 'utensils' },
  { name: 'Mercado', color: '#10b981', icon: 'shopping-cart' },
  { name: 'Transporte', color: '#06b6d4', icon: 'car' },
  { name: 'Saúde', color: '#f43f5e', icon: 'heart-pulse' },
  { name: 'Educação', color: '#3b82f6', icon: 'graduation-cap' },
  { name: 'Assinaturas', color: '#ec4899', icon: 'repeat' },
  { name: 'Lazer', color: '#84cc16', icon: 'sparkles' },
  { name: 'Outros', color: '#71717a', icon: 'tag' },
];

export const SUGGESTED_CATEGORIES: DefaultCategorySeed[] = [
  ...DEFAULT_CATEGORIES,
  { name: 'Condomínio', color: '#6366f1', icon: 'building-2' },
  { name: 'Cartão de crédito', color: '#ec4899', icon: 'credit-card' },
  { name: 'Streaming', color: '#a855f7', icon: 'tv' },
  { name: 'Combustível', color: '#f97316', icon: 'fuel' },
  { name: 'Farmácia', color: '#f43f5e', icon: 'pill' },
  { name: 'Academia', color: '#10b981', icon: 'dumbbell' },
  { name: 'Pets', color: '#f59e0b', icon: 'paw-print' },
  { name: 'Seguros', color: '#3b82f6', icon: 'shield-check' },
  { name: 'Impostos', color: '#71717a', icon: 'landmark' },
  { name: 'Manutenção', color: '#14b8a6', icon: 'wrench' },
];
