import React from 'react';
import {
  Banknote,
  BookOpen,
  Bus,
  Coffee,
  Cpu,
  Flame,
  Gift,
  HeartHandshake,
  Home,
  Laptop,
  PiggyBank,
  Pill,
  Receipt,
  Scissors,
  Shirt,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Tag,
  Train,
  Utensils,
  Wifi,
} from 'lucide-react';
import { CustomCategory } from '../types';
import { getCategoryDef } from '../utils/categories';

interface CategoryIconProps {
  categoryId: string;
  customCategories?: CustomCategory[];
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  categoryId,
  customCategories = [],
  className = 'w-4 h-4',
}) => {
  const def = getCategoryDef(categoryId, customCategories);

  const renderIcon = () => {
    switch (def.id) {
      case 'tea_coffee':
        return <Coffee className={className} />;
      case 'gas_cylinder':
        return <Flame className={className} />;
      case 'bus_fare':
      case 'auto_fare':
      case 'cng_fare':
      case 'rickshaw_fare':
      case 'transport':
        return <Bus className={className} />;
      case 'train_fare':
      case 'launch_fare':
      case 'trip_home':
        return <Train className={className} />;
      case 'internet_talktime':
        return <Wifi className={className} />;
      case 'medicine':
        return <Pill className={className} />;
      case 'treatment':
        return <Stethoscope className={className} />;
      case 'clothes':
      case 'laundry':
        return <Shirt className={className} />;
      case 'salon':
        return <Scissors className={className} />;
      case 'gifts':
        return <Gift className={className} />;
      case 'charity':
      case 'treating_friends':
      case 'hangouts':
      case 'movies':
        return <HeartHandshake className={className} />;
      case 'gadgets':
        return <Cpu className={className} />;
      case 'software':
        return <Laptop className={className} />;
      case 'savings':
        return <PiggyBank className={className} />;
      case 'debt_repayment':
      case 'loan_repayment':
        return <Banknote className={className} />;
      default:
        break;
    }

    switch (def.groupId) {
      case 'food':
        return <Utensils className={className} />;
      case 'stay':
        return <Home className={className} />;
      case 'transport':
        return <Bus className={className} />;
      case 'education':
        return <BookOpen className={className} />;
      case 'health':
        return <Stethoscope className={className} />;
      case 'bills':
        return <Receipt className={className} />;
      case 'personal':
        return <ShoppingBag className={className} />;
      case 'social':
        return <Sparkles className={className} />;
      case 'tech':
        return <Cpu className={className} />;
      case 'savings':
        return <PiggyBank className={className} />;
      case 'system':
        return <Banknote className={className} />;
      default:
        return <Tag className={className} />;
    }
  };

  return (
    <span
      className="inline-flex items-center justify-center rounded-lg shrink-0"
      style={{ color: def.color }}
    >
      {renderIcon()}
    </span>
  );
};
