import React from 'react';
import {
  Banknote,
  BookOpen,
  Bus,
  Coffee,
  Cpu,
  Flame,
  Gift,
  GraduationCap,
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
  Wrench,
} from 'lucide-react';
import { CustomCategory, ErrandCategory } from '../types';
import { getCategoryDef } from '../utils/categories';
import { getCategoryEmoji, isEmojiSupported } from '../utils/emoji';

interface CategoryIconProps {
  categoryId: string;
  customCategories?: CustomCategory[];
  errandCategories?: ErrandCategory[];
  className?: string;
  tile?: boolean;
  tileSize?: 'sm' | 'md' | 'lg';
  useSvgOnly?: boolean;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  categoryId,
  customCategories = [],
  errandCategories = [],
  className = 'w-4 h-4',
  tile = false,
  tileSize = 'md',
  useSvgOnly = false,
}) => {
  const errDef = errandCategories.find((c) => c.id === categoryId);
  const def = getCategoryDef(errDef?.sourceCategoryId || categoryId, customCategories);
  const color = errDef?.color || def.color;
  const emoji = getCategoryEmoji(categoryId, customCategories, errandCategories);
  const emojiReady = !useSvgOnly && isEmojiSupported(emoji);

  const renderFallbackIcon = () => {
    const id = errDef?.id || def.id;
    switch (id) {
      case 'tea_coffee':
        return <Coffee className={className} />;
      case 'gas_cylinder':
      case 'err_gas_cylinder':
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
      case 'err_mobile_recharge':
        return <Wifi className={className} />;
      case 'medicine':
      case 'err_medicine':
        return <Pill className={className} />;
      case 'treatment':
        return <Stethoscope className={className} />;
      case 'err_bill_payment':
      case 'bills':
        return <Receipt className={className} />;
      case 'err_fee_payment':
      case 'tuition_fee':
        return <GraduationCap className={className} />;
      case 'err_repair':
        return <Wrench className={className} />;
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

  if (tile) {
    const dim =
      tileSize === 'sm'
        ? 'w-9 h-9 text-base rounded-xl'
        : tileSize === 'lg'
          ? 'w-12 h-12 text-xl rounded-2xl'
          : 'w-11 h-11 text-lg rounded-[14px]';
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 ${dim}`}
        style={{
          backgroundColor: `${color}16`,
          color,
        }}
        aria-hidden="true"
      >
        {emojiReady ? <span className="leading-none select-none">{emoji}</span> : renderFallbackIcon()}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center justify-center rounded-lg shrink-0"
      style={{ color }}
      aria-hidden="true"
    >
      {emojiReady ? (
        <span className="text-[15px] leading-none select-none">{emoji}</span>
      ) : (
        renderFallbackIcon()
      )}
    </span>
  );
};
