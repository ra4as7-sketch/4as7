import { CustomCategory, ErrandCategory } from '../types';
import { getCategoryDef } from './categories';

// Unicode 12 (2019) or earlier emojis ONLY — no skin tones, no multi-person ZWJ sequences
export const CATEGORY_EMOJI_MAP: Record<string, string> = {
  // Food
  food: '🍽️',
  tea_coffee: '☕',
  fast_food: '🍔',
  kids_tiffin: '🍱',
  groceries: '🧺',
  breakfast_snacks: '🥐',
  canteen: '🍛',
  // Stay
  mess_bill: '🏠',
  hostel_rent: '🛏️',
  gas_cylinder: '🔥',
  // Transport
  transport: '🚌',
  auto_fare: '🛺',
  cng_fare: '🚕',
  bus_fare: '🚌',
  rickshaw_fare: '🚲',
  train_fare: '🚆',
  launch_fare: '⛴️',
  trip_home: '🏡',
  // Education
  books: '📚',
  stationery: '✏️',
  tuition_fee: '🎓',
  coaching_fee: '📖',
  exam_fee: '📝',
  admission_form_fee: '🗂️',
  photocopy_print: '🖨️',
  notes_guides: '📒',
  online_course: '💻',
  project_assignment: '📐',
  // Health
  medicine: '💊',
  treatment: '🏥',
  // Bills & Communication
  bills: '🧾',
  internet_talktime: '📶',
  // Personal
  toiletries: '🧴',
  shopping: '🛍️',
  clothes: '👕',
  laundry: '🧼',
  salon: '✂️',
  // Social & Entertainment
  treating_friends: '🍕',
  hangouts: '🎉',
  movies: '🎬',
  gifts: '🎁',
  charity: '🤝',
  // Tech
  gadgets: '🎧',
  software: '📱',
  // Others
  missing_money: '❓',
  emergency: '🚨',
  others: '📦',
  // Savings
  savings: '🐷',
  // System
  debt_repayment: '💸',
  loan_repayment: '💳',
  // Errand-only categories
  medicine_errand: '💊',
  gas_cylinder_errand: '🔥',
  bill_payment: '🧾',
  mobile_recharge: '📶',
  fee_payment: '🎓',
  repair_errand: '🔧',
};

export const GROUP_EMOJI_MAP: Record<string, string> = {
  food: '🍽️',
  stay: '🏠',
  transport: '🚌',
  education: '📚',
  health: '🏥',
  bills: '🧾',
  personal: '🛍️',
  social: '🎉',
  tech: '📱',
  others: '📦',
  savings: '🐷',
  system: '💸',
};

export const ACCOUNT_EMOJI_MAP: Record<string, string> = {
  bkash: '📱',
  bank: '🏛️',
  cash: '💵',
  loan: '💳',
  credit: '🧾',
};

export const INCOME_SOURCE_EMOJI_MAP: Record<string, string> = {
  pocket_money: '💵',
  tuition: '🎓',
  scholarship: '🏅',
  freelancing: '💻',
  from_home: '🏡',
  bazar_leftover: '🧺',
  errand_leftover: '🏠',
  debt_return: '🤝',
  others: '💰',
};

export const BAZAR_L1_EMOJI_MAP: Record<string, string> = {
  staples: '🍚',
  protein: '🐟',
  produce: '🥬',
  cooking: '🧂',
  dairy_breakfast: '🥛',
  household: '🧼',
  personal_care: '🧴',
  utilities_service: '🔥',
  snacks_drinks: '🧃',
  bazar_others: '🧺',
};

export const BAZAR_L2_EMOJI_MAP: Record<string, string> = {
  rice_grains: '🌾',
  lentils_pulses: '🫘',
  flour_suji: '🥣',
  noodles_vermicelli: '🍜',
  fish: '🐟',
  meat: '🍖',
  eggs: '🥚',
  vegetables: '🥬',
  roots_aromatics: '🧅',
  fruits: '🍎',
  edible_oil: '🫙',
  spices: '🌶️',
  condiments: '🧂',
  dairy: '🥛',
  breakfast_tea: '☕',
  cleaning_wash: '🧼',
  kitchen_supplies: '🧻',
  baby_pet: '🍼',
  toiletries: '🧴',
  gas_fuel: '🔥',
  errands_repair: '🔧',
  snacks: '🍪',
  drinks: '🥤',
  bazar_misc: '📦',
};

export const EMOJI_PICKER_OPTIONS: string[] = [
  '🍽️', '☕', '🍔', '🍱', '🧺', '🥐', '🍚', '🐟',
  '🍖', '🥬', '🍎', '🥚', '🏠', '🔥', '🔧', '💡',
  '🚌', '🛺', '🚕', '🚲', '🚆', '📚', '✏️', '🎓',
  '📝', '💻', '💊', '🏥', '🧾', '📶', '🧴', '🛍️',
  '👕', '🧼', '✂️', '🎉', '🎁', '🤝', '🎧', '📱',
  '💵', '💳', '🐷', '📦', '🚕', '🚨', '🌸', '⭐',
];

const supportCache = new Map<string, boolean>();
let missingGlyphSignature: Uint8ClampedArray | null = null;
let measureCanvas: HTMLCanvasElement | null = null;

function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
    measureCanvas.width = 24;
    measureCanvas.height = 24;
  }
  return measureCanvas.getContext('2d', { willReadFrequently: true });
}

function getMissingSignature(ctx: CanvasRenderingContext2D): Uint8ClampedArray {
  if (missingGlyphSignature) return missingGlyphSignature;
  ctx.clearRect(0, 0, 24, 24);
  ctx.textBaseline = 'middle';
  ctx.font = '18px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  ctx.fillText('\uFFFF', 2, 12);
  missingGlyphSignature = new Uint8ClampedArray(ctx.getImageData(0, 0, 24, 24).data);
  return missingGlyphSignature;
}

export function isEmojiSupported(emoji: string): boolean {
  if (!emoji) return false;
  const cached = supportCache.get(emoji);
  if (cached !== undefined) return cached;

  if (typeof document === 'undefined') {
    supportCache.set(emoji, true);
    return true;
  }

  try {
    const ctx = getMeasureCtx();
    if (!ctx) {
      supportCache.set(emoji, true);
      return true;
    }
    const missing = getMissingSignature(ctx);
    ctx.clearRect(0, 0, 24, 24);
    ctx.textBaseline = 'middle';
    ctx.font = '18px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    ctx.fillText(emoji, 2, 12);
    const data = ctx.getImageData(0, 0, 24, 24).data;

    let nonEmpty = false;
    let differsFromTofu = false;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 10) nonEmpty = true;
      if (
        Math.abs(data[i] - missing[i]) > 12 ||
        Math.abs(data[i + 1] - missing[i + 1]) > 12 ||
        Math.abs(data[i + 2] - missing[i + 2]) > 12 ||
        Math.abs(data[i + 3] - missing[i + 3]) > 12
      ) {
        differsFromTofu = true;
        break;
      }
    }
    const ok = nonEmpty && differsFromTofu;
    supportCache.set(emoji, ok);
    return ok;
  } catch {
    supportCache.set(emoji, true);
    return true;
  }
}

export function getCategoryEmoji(
  categoryId: string,
  customCategories: CustomCategory[] = [],
  errandCategories: ErrandCategory[] = []
): string {
  const errMatch = errandCategories.find((c) => c.id === categoryId);
  if (errMatch?.emoji && isEmojiSupported(errMatch.emoji)) return errMatch.emoji;

  const customMatch = customCategories.find((c) => c.id === categoryId);
  if (customMatch?.emoji && isEmojiSupported(customMatch.emoji)) return customMatch.emoji;

  const direct = CATEGORY_EMOJI_MAP[categoryId];
  if (direct && isEmojiSupported(direct)) return direct;

  if (errMatch?.sourceCategoryId && CATEGORY_EMOJI_MAP[errMatch.sourceCategoryId]) {
    const srcEmoji = CATEGORY_EMOJI_MAP[errMatch.sourceCategoryId];
    if (isEmojiSupported(srcEmoji)) return srcEmoji;
  }

  const def = getCategoryDef(categoryId, customCategories);
  if (def.emoji && isEmojiSupported(def.emoji)) return def.emoji;
  if (CATEGORY_EMOJI_MAP[def.id] && isEmojiSupported(CATEGORY_EMOJI_MAP[def.id])) {
    return CATEGORY_EMOJI_MAP[def.id];
  }
  const grpEmoji = GROUP_EMOJI_MAP[def.groupId] || '📦';
  return isEmojiSupported(grpEmoji) ? grpEmoji : '📦';
}

export function getAccountEmoji(accountId: string): string {
  return ACCOUNT_EMOJI_MAP[accountId] || '💵';
}

export function getIncomeSourceEmoji(sourceId?: string): string {
  if (!sourceId) return '💵';
  return INCOME_SOURCE_EMOJI_MAP[sourceId] || '💰';
}

export function getBazarNodeEmoji(l1Id: string, l2Id?: string, catalogId?: string): string {
  if (catalogId) {
    const cid = catalogId.toLowerCase();
    if (cid.includes('potato') || cid.includes('alu')) return '🥔';
    if (cid.includes('onion') || cid.includes('piaj')) return '🧅';
    if (cid.includes('tomato')) return '🍅';
    if (cid.includes('chili') || cid.includes('morich')) return '🌶️';
    if (cid.includes('egg') || cid.includes('dim')) return '🥚';
    if (cid.includes('milk') || cid.includes('dudh')) return '🥛';
    if (cid.includes('chicken') || cid.includes('murgi')) return '🍗';
    if (cid.includes('beef') || cid.includes('goru') || cid.includes('mutton')) return '🥩';
    if (cid.includes('oil') || cid.includes('tel')) return '🫙';
    if (cid.includes('rice') || cid.includes('chal')) return '🍚';
    if (cid.includes('gas') || cid.includes('cylinder')) return '🔥';
    if (cid.includes('medicine') || cid.includes('oshudh')) return '💊';
    if (cid.includes('fish') || cid.includes('mach') || cid.includes('rui') || cid.includes('ilish')) return '🐟';
    if (cid.includes('tea') || cid.includes('cha')) return '☕';
    if (cid.includes('bread') || cid.includes('ruti') || cid.includes('biscuit')) return '🥐';
  }
  if (l2Id && BAZAR_L2_EMOJI_MAP[l2Id]) return BAZAR_L2_EMOJI_MAP[l2Id];
  return BAZAR_L1_EMOJI_MAP[l1Id] || '🧺';
}
