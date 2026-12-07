import {
  CategoryDef,
  CategoryGroupId,
  CustomCategory,
  Language,
} from '../types';

export interface CategoryGroupMeta {
  id: CategoryGroupId;
  nameBn: string;
  nameEn: string;
  color: string;
}

export const CATEGORY_GROUPS: CategoryGroupMeta[] = [
  { id: 'food', nameBn: 'খাবার', nameEn: 'Food', color: '#0F766E' },
  { id: 'stay', nameBn: 'থাকা', nameEn: 'Stay', color: '#0D9488' },
  { id: 'transport', nameBn: 'যাতায়াত', nameEn: 'Transport', color: '#0284C7' },
  { id: 'education', nameBn: 'শিক্ষা', nameEn: 'Education', color: '#2563EB' },
  { id: 'health', nameBn: 'স্বাস্থ্য', nameEn: 'Health', color: '#E11D48' },
  { id: 'bills', nameBn: 'বিল ও যোগাযোগ', nameEn: 'Bills & Communication', color: '#D97706' },
  { id: 'personal', nameBn: 'ব্যক্তিগত', nameEn: 'Personal', color: '#7C3AED' },
  { id: 'social', nameBn: 'সামাজিক ও বিনোদন', nameEn: 'Social & Entertainment', color: '#EC4899' },
  { id: 'tech', nameBn: 'প্রযুক্তি', nameEn: 'Tech', color: '#4F46E5' },
  { id: 'others', nameBn: 'অন্যান্য', nameEn: 'Others', color: '#64748B' },
  { id: 'savings', nameBn: 'সঞ্চয়', nameEn: 'Savings', color: '#059669' },
  { id: 'system', nameBn: 'ঋণ ও দেনা', nameEn: 'Debt & Loan', color: '#DC2626' },
];

export const BUILTIN_CATEGORIES: CategoryDef[] = [
  // খাবার (Food)
  { id: 'food', groupId: 'food', nameBn: 'খাবার', nameEn: 'Food', color: '#0F766E' },
  { id: 'tea_coffee', groupId: 'food', nameBn: 'চা কফি', nameEn: 'Tea & Coffee', color: '#B45309' },
  { id: 'fast_food', groupId: 'food', nameBn: 'ফাস্টফুড', nameEn: 'Fast Food', color: '#EA580C' },
  { id: 'kids_tiffin', groupId: 'food', nameBn: 'বাচ্চাদের টিফিন', nameEn: "Kids' Tiffin", color: '#14B8A6' },
  { id: 'groceries', groupId: 'food', nameBn: 'খুচরা বাজার', nameEn: 'Groceries', color: '#15803D' },
  { id: 'breakfast_snacks', groupId: 'food', nameBn: 'ডিম-রুটি/নাস্তা', nameEn: 'Breakfast/Snacks', color: '#D97706' },
  { id: 'canteen', groupId: 'food', nameBn: 'ক্যান্টিন', nameEn: 'Canteen', color: '#0D9488' },

  // থাকা (Stay)
  { id: 'mess_bill', groupId: 'stay', nameBn: 'মেস বিল', nameEn: 'Mess Bill', color: '#0F766E' },
  { id: 'hostel_rent', groupId: 'stay', nameBn: 'হোস্টেল ভাড়া', nameEn: 'Hostel Rent', color: '#115E59' },
  { id: 'gas_cylinder', groupId: 'stay', nameBn: 'গ্যাস সিলিন্ডার', nameEn: 'Gas Cylinder', color: '#EA580C' },

  // যাতায়াত (Transport)
  { id: 'transport', groupId: 'transport', nameBn: 'যাতায়াত', nameEn: 'Transport', color: '#0284C7' },
  { id: 'auto_fare', groupId: 'transport', nameBn: 'অটো ভাড়া', nameEn: 'Auto Fare', color: '#0369A1' },
  { id: 'cng_fare', groupId: 'transport', nameBn: 'CNG ভাড়া', nameEn: 'CNG Fare', color: '#0EA5E9' },
  { id: 'bus_fare', groupId: 'transport', nameBn: 'বাস ভাড়া', nameEn: 'Bus Fare', color: '#0284C7' },
  { id: 'rickshaw_fare', groupId: 'transport', nameBn: 'রিকশা ভাড়া', nameEn: 'Rickshaw Fare', color: '#38BDF8' },
  { id: 'train_fare', groupId: 'transport', nameBn: 'ট্রেন ভাড়া', nameEn: 'Train Fare', color: '#1D4ED8' },
  { id: 'launch_fare', groupId: 'transport', nameBn: 'লঞ্চ ভাড়া', nameEn: 'Launch Fare', color: '#0E7490' },
  { id: 'trip_home', groupId: 'transport', nameBn: 'বাড়ি যাওয়া-আসা', nameEn: 'Trip Home', color: '#0369A1' },

  // শিক্ষা (Education)
  { id: 'books', groupId: 'education', nameBn: 'বই', nameEn: 'Books', color: '#2563EB' },
  { id: 'stationery', groupId: 'education', nameBn: 'স্টেশনারি', nameEn: 'Stationery', color: '#3B82F6' },
  { id: 'tuition_fee', groupId: 'education', nameBn: 'টিউশন ফি', nameEn: 'Tuition Fee', color: '#1D4ED8' },
  { id: 'coaching_fee', groupId: 'education', nameBn: 'কোচিং ফি', nameEn: 'Coaching Fee', color: '#1E40AF' },
  { id: 'exam_fee', groupId: 'education', nameBn: 'পরীক্ষার ফি', nameEn: 'Exam Fee', color: '#4338CA' },
  { id: 'admission_form_fee', groupId: 'education', nameBn: 'ভর্তি ও ফর্ম ফিলাপ', nameEn: 'Admission & Form Fee', color: '#6366F1' },
  { id: 'photocopy_print', groupId: 'education', nameBn: 'ফটোকপি ও প্রিন্ট', nameEn: 'Photocopy & Print', color: '#4F46E5' },
  { id: 'notes_guides', groupId: 'education', nameBn: 'নোট ও গাইড', nameEn: 'Notes & Guides', color: '#0284C7' },
  { id: 'online_course', groupId: 'education', nameBn: 'অনলাইন কোর্স', nameEn: 'Online Course', color: '#0891B2' },
  { id: 'project_assignment', groupId: 'education', nameBn: 'প্রজেক্ট ও অ্যাসাইনমেন্ট', nameEn: 'Project & Assignment', color: '#2563EB' },

  // স্বাস্থ্য (Health)
  { id: 'medicine', groupId: 'health', nameBn: 'মেডিসিন', nameEn: 'Medicine', color: '#E11D48' },
  { id: 'treatment', groupId: 'health', nameBn: 'চিকিৎসা', nameEn: 'Treatment', color: '#BE123C' },

  // বিল ও যোগাযোগ (Bills & Communication)
  { id: 'bills', groupId: 'bills', nameBn: 'বিল', nameEn: 'Bills', color: '#D97706' },
  { id: 'internet_talktime', groupId: 'bills', nameBn: 'ইন্টারনেট ও টকটাইম', nameEn: 'Internet & Talktime', color: '#F59E0B' },

  // ব্যক্তিগত (Personal)
  { id: 'toiletries', groupId: 'personal', nameBn: 'প্রসাধনী', nameEn: 'Toiletries', color: '#8B5CF6' },
  { id: 'shopping', groupId: 'personal', nameBn: 'কেনাকাটা', nameEn: 'Shopping', color: '#7C3AED' },
  { id: 'clothes', groupId: 'personal', nameBn: 'কাপড়চোপড়', nameEn: 'Clothes', color: '#6D28D9' },
  { id: 'laundry', groupId: 'personal', nameBn: 'লন্ড্রি ও ইস্ত্রি', nameEn: 'Laundry & Ironing', color: '#9333EA' },
  { id: 'salon', groupId: 'personal', nameBn: 'সেলুন ও চুল কাটা', nameEn: 'Salon & Haircut', color: '#A855F7' },

  // সামাজিক ও বিনোদন (Social & Entertainment)
  { id: 'treating_friends', groupId: 'social', nameBn: 'বন্ধুদের ট্রিট', nameEn: 'Treating Friends', color: '#EC4899' },
  { id: 'hangouts', groupId: 'social', nameBn: 'আড্ডা ও ঘোরাঘুরি', nameEn: 'Hangouts & Outings', color: '#DB2777' },
  { id: 'movies', groupId: 'social', nameBn: 'মুভি ও বিনোদন', nameEn: 'Movies & Entertainment', color: '#BE185D' },
  { id: 'gifts', groupId: 'social', nameBn: 'উপহার', nameEn: 'Gifts', color: '#F43F5E' },
  { id: 'charity', groupId: 'social', nameBn: 'দান ও সদকা', nameEn: 'Charity & Sadaqah', color: '#10B981' },

  // প্রযুক্তি (Tech)
  { id: 'gadgets', groupId: 'tech', nameBn: 'গ্যাজেট ও অ্যাক্সেসরিজ', nameEn: 'Gadgets & Accessories', color: '#4F46E5' },
  { id: 'software', groupId: 'tech', nameBn: 'সফটওয়্যার ও সাবস্ক্রিপশন', nameEn: 'Software & Subscriptions', color: '#6366F1' },

  // অন্যান্য (Others)
  { id: 'missing_money', groupId: 'others', nameBn: 'মিসিং মানি', nameEn: 'Missing Money', color: '#475569' },
  { id: 'emergency', groupId: 'others', nameBn: 'জরুরি খরচ', nameEn: 'Emergency', color: '#DC2626' },
  { id: 'others', groupId: 'others', nameBn: 'অন্যান্য', nameEn: 'Others', color: '#64748B' },

  // সঞ্চয় (Savings)
  { id: 'savings', groupId: 'savings', nameBn: 'সঞ্চয়', nameEn: 'Savings', color: '#059669' },

  // System linked repayment categories
  { id: 'debt_repayment', groupId: 'system', nameBn: 'দেনা পরিশোধ', nameEn: 'Debt Repayment', color: '#DB2777', isSystem: true },
  { id: 'loan_repayment', groupId: 'system', nameBn: 'ঋণ পরিশোধ', nameEn: 'Loan Repayment', color: '#DC2626', isSystem: true },
];

export const LEGACY_CATEGORY_ID_MAP: Record<string, string> = {
  খাবার: 'food',
  যাতায়াত: 'transport',
  বিল: 'bills',
  কেনাকাটা: 'shopping',
  অন্যান্য: 'others',
  'দেনা পরিশোধ': 'debt_repayment',
  'ঋণ পরিশোধ': 'loan_repayment',
};

// Primary categories used for monthly budget limits & top-level defaults
export const PRIMARY_BUDGET_CATEGORY_IDS: string[] = [
  'food',
  'groceries',
  'mess_bill',
  'transport',
  'bus_fare',
  'books',
  'tuition_fee',
  'medicine',
  'bills',
  'internet_talktime',
  'shopping',
  'others',
];

export function normalizeCategoryId(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return 'others';
  const trimmed = raw.trim();
  return LEGACY_CATEGORY_ID_MAP[trimmed] || trimmed;
}

const BUILTIN_MAP = new Map<string, CategoryDef>(
  BUILTIN_CATEGORIES.map((c) => [c.id, c])
);
const GROUP_MAP = new Map<CategoryGroupId, CategoryGroupMeta>(
  CATEGORY_GROUPS.map((g) => [g.id, g])
);

export function getCategoryDef(
  categoryId: string,
  customCategories: CustomCategory[] = []
): CategoryDef {
  const norm = normalizeCategoryId(categoryId);
  const builtin = BUILTIN_MAP.get(norm);
  if (builtin) return builtin;

  const custom = customCategories.find((c) => c.id === norm || c.id === categoryId);
  if (custom) {
    return {
      id: custom.id,
      groupId: custom.groupId || 'others',
      nameBn: custom.nameBn || custom.nameEn,
      nameEn: custom.nameEn || custom.nameBn,
      color: custom.color || '#0F766E',
    };
  }

  return {
    id: norm,
    groupId: 'others',
    nameBn: norm,
    nameEn: norm,
    color: '#64748B',
  };
}

export function getCategoryLabel(
  categoryId: string,
  lang: Language = 'bn',
  customCategories: CustomCategory[] = []
): string {
  const def = getCategoryDef(categoryId, customCategories);
  return lang === 'en' ? def.nameEn || def.nameBn : def.nameBn || def.nameEn;
}

export function getCategoryColor(
  categoryId: string,
  customCategories: CustomCategory[] = []
): string {
  return getCategoryDef(categoryId, customCategories).color;
}

export function getCategoryGroupLabel(groupId: CategoryGroupId, lang: Language = 'bn'): string {
  const g = GROUP_MAP.get(groupId);
  if (!g) return lang === 'en' ? 'Others' : 'অন্যান্য';
  return lang === 'en' ? g.nameEn : g.nameBn;
}

export function getAllCategories(
  customCategories: CustomCategory[] = [],
  includeSystem = false
): CategoryDef[] {
  const base = includeSystem
    ? BUILTIN_CATEGORIES
    : BUILTIN_CATEGORIES.filter((c) => !c.isSystem);
  const mappedCustom: CategoryDef[] = customCategories.map((c) => ({
    id: c.id,
    groupId: c.groupId || 'others',
    nameBn: c.nameBn || c.nameEn,
    nameEn: c.nameEn || c.nameBn,
    color: c.color || '#0F766E',
  }));
  return [...base, ...mappedCustom];
}

export function searchCategoriesList(
  query: string,
  customCategories: CustomCategory[] = [],
  includeSystem = false
): CategoryDef[] {
  const all = getAllCategories(customCategories, includeSystem);
  const q = query.trim().toLowerCase();
  if (!q) return all;
  return all.filter((cat) => {
    const grp = GROUP_MAP.get(cat.groupId);
    return (
      cat.nameBn.toLowerCase().includes(q) ||
      cat.nameEn.toLowerCase().includes(q) ||
      cat.id.toLowerCase().includes(q) ||
      (grp && (grp.nameBn.toLowerCase().includes(q) || grp.nameEn.toLowerCase().includes(q)))
    );
  });
}

// Legacy compatibility constants for quick lookups where needed
export const CATEGORIES: string[] = ['food', 'transport', 'bills', 'shopping', 'others'];
export const ALL_CATEGORIES: string[] = BUILTIN_CATEGORIES.map((c) => c.id);

export const CATEGORY_COLORS: Record<string, string> = Object.fromEntries(
  BUILTIN_CATEGORIES.map((c) => [c.id, c.color])
);

// Built-in Income Sources (stored by ID, custom string also supported)
export interface IncomeSourceDef {
  id: string;
  nameBn: string;
  nameEn: string;
  color: string;
}

export const INCOME_SOURCES: IncomeSourceDef[] = [
  { id: 'pocket_money', nameBn: 'পকেট মানি', nameEn: 'Pocket Money', color: '#0F766E' },
  { id: 'tuition', nameBn: 'টিউশনি', nameEn: 'Tuition', color: '#0284C7' },
  { id: 'scholarship', nameBn: 'স্কলারশিপ', nameEn: 'Scholarship', color: '#2563EB' },
  { id: 'freelancing', nameBn: 'ফ্রিল্যান্সিং', nameEn: 'Freelancing', color: '#7C3AED' },
  { id: 'from_home', nameBn: 'বাড়ি থেকে পাঠানো', nameEn: 'Sent from Home', color: '#D97706' },
  { id: 'bazar_leftover', nameBn: 'বাজারের বাকি টাকা', nameEn: 'Bazar Leftover', color: '#059669' },
  { id: 'debt_return', nameBn: 'দেনা ফেরত', nameEn: 'Debt Return', color: '#DB2777' },
  { id: 'others', nameBn: 'অন্যান্য', nameEn: 'Others', color: '#64748B' },
];

const INCOME_SOURCE_LEGACY_MAP: Record<string, string> = {
  'পকেট মানি': 'pocket_money',
  'হাতখরচ': 'pocket_money',
  'হাতখরচ / আয়': 'pocket_money',
  'Pocket money / Extra income': 'pocket_money',
  টিউশনি: 'tuition',
  'টিউশনি / হাতখরচ': 'tuition',
  'Tuition / Pocket money': 'tuition',
  স্কলারশিপ: 'scholarship',
  ফ্রিল্যান্সিং: 'freelancing',
  'বাড়ি থেকে পাঠানো': 'from_home',
  'বাজারের বাকি টাকা': 'bazar_leftover',
  'Bazar Leftover': 'bazar_leftover',
  'দেনা ফেরত': 'debt_return',
  'Debt Repayment': 'debt_return',
  অন্যান্য: 'others',
};

export function normalizeIncomeSource(raw?: string): string {
  if (!raw || !raw.trim()) return 'pocket_money';
  const trimmed = raw.trim();
  return INCOME_SOURCE_LEGACY_MAP[trimmed] || trimmed;
}

export function getIncomeSourceLabel(raw: string | undefined, lang: Language = 'bn'): string {
  const norm = normalizeIncomeSource(raw);
  const found = INCOME_SOURCES.find((s) => s.id === norm);
  if (found) return lang === 'en' ? found.nameEn : found.nameBn;
  return raw?.trim() || (lang === 'en' ? 'Pocket Money' : 'পকেট মানি');
}

export function getIncomeSourceColor(raw?: string): string {
  const norm = normalizeIncomeSource(raw);
  return INCOME_SOURCES.find((s) => s.id === norm)?.color || '#0F766E';
}
