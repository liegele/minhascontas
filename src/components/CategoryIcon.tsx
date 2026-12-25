import {
  Car,
  GraduationCap,
  HeartPulse,
  Home,
  Plane,
  Repeat,
  Shirt,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryIconName } from '@/domain/types';

export const ICON_MAP: Record<CategoryIconName, LucideIcon> = {
  utensils: Utensils,
  home: Home,
  car: Car,
  'shopping-cart': ShoppingCart,
  'heart-pulse': HeartPulse,
  sparkles: Sparkles,
  repeat: Repeat,
  'graduation-cap': GraduationCap,
  shirt: Shirt,
  plane: Plane,
  smartphone: Smartphone,
  tag: Tag,
};

export const CATEGORY_ICON_OPTIONS: { name: CategoryIconName; label: string }[] = [
  { name: 'utensils', label: 'Alimentação' },
  { name: 'shopping-cart', label: 'Mercado' },
  { name: 'home', label: 'Moradia' },
  { name: 'car', label: 'Transporte' },
  { name: 'heart-pulse', label: 'Saúde' },
  { name: 'sparkles', label: 'Lazer' },
  { name: 'repeat', label: 'Assinaturas' },
  { name: 'graduation-cap', label: 'Educação' },
  { name: 'shirt', label: 'Vestuário' },
  { name: 'plane', label: 'Viagem' },
  { name: 'smartphone', label: 'Tecnologia' },
  { name: 'tag', label: 'Outros' },
];

interface CategoryIconProps {
  name: CategoryIconName;
  className?: string;
}

export function CategoryIcon({ name, className = 'h-4 w-4' }: CategoryIconProps) {
  const Icon = ICON_MAP[name] ?? Tag;
  return <Icon className={className} />;
}
