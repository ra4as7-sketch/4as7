import { deflateSync, inflateSync } from 'fflate';
import { AccountId, BazarUnit, CashAccountId, Language } from '../types';

export interface CompactPartInfo {
  i: number; // 1-based part index
  n: number; // total parts
  label: string;
}

export interface CompactResolvedCategory {
  bn: string;
  en: string;
  color: string;
}

export interface CompactExpenseRow {
  d: string; // YYYY-MM-DD
  ts: number; // createdAt epoch ms
  c: string; // normalized category id
  n?: string; // note
  a: AccountId;
  amt: number;
}

export interface CompactEstimatedItem {
  name: string;
  c: string;
  est: number;
  act?: number;
  done: boolean;
}

export interface CompactBazarActionLog {
  k: 'receive' | 'writeoff';
  d: string;
  ts: number;
  amt: number;
  acc?: CashAccountId;
  n?: string;
}

export interface CompactBazarItem {
  name: string;
  var?: string;
  l1: string;
  qty: number;
  unit: BazarUnit;
  rate?: number;
  amt: number;
  shop?: string;
  n?: string;
}

export interface CompactBazarTrip {
  id: string;
  d: string;
  ts: number;
  src: 'home_budget' | 'own_money';
  fw?: string;
  acc?: CashAccountId;
  b: number;
  tot: number;
  lRet?: number;
  lKept?: number;
  retAcc?: CashAccountId;
  exAmt?: number;
  exAcc?: CashAccountId;
  n?: string;
  debt?: {
    tot: number;
    rec: number;
    wo: number;
    rem: number;
    st: 'pending' | 'partial' | 'received' | 'written_off' | 'settled_mixed';
    acc?: CashAccountId;
    res: CompactBazarActionLog[];
  };
  items: CompactBazarItem[];
}

export interface DailyReportPayload {
  v: 1;
  k: 'daily';
  l: Language;
  t: string;
  p: string;
  g: string; // today ISO YYYY-MM-DD
  c: boolean; // includeCharts
  n: boolean; // includeNotes
  cf: string; // categoryFilter
  mode: 'single' | 'range';
  from: string;
  to: string;
  part?: CompactPartInfo;
  cats: Record<string, CompactResolvedCategory>;
  rows: CompactExpenseRow[];
}

export interface MonthlyReportPayload {
  v: 1;
  k: 'monthly';
  l: Language;
  t: string;
  p: string;
  g: string;
  c: boolean;
  n: boolean;
  cf: string;
  m: string; // YYYY-MM
  part?: CompactPartInfo;
  summary: {
    inc: number;
    exp: number;
    netChg: number;
    sav: number;
    noSpend: number;
    open?: number;
    close?: number;
  };

  budget: {
    b: number;
    est: number;
    act: number;
    rem: number;
    over: number;
    aPct: number;
    ePct: number;
    allExp: boolean;
  };
  estItems: CompactEstimatedItem[];
  cats: Record<string, CompactResolvedCategory>;
  rows: CompactExpenseRow[];
}

export interface BazarReportPayload {
  v: 1;
  k: 'bazar';
  l: Language;
  t: string;
  p: string;
  g: string;
  c: boolean;
  n: boolean;
  cf: string;
  bMode: 'trip' | 'range' | 'month';
  from?: string;
  to?: string;
  m?: string;
  part?: CompactPartInfo;
  monthTotal: number;
  l1: Record<string, { bn: string; en: string }>;
  trips: CompactBazarTrip[];
}

export interface CompactEstimatedReportRow {
  name: string;
  c: string; // normalized category id
  est: number;
  act?: number;
  done: boolean;
  d?: string; // paid date
  acc?: CashAccountId; // paid account
  n?: string; // note
}

export interface EstimatedReportPayload {
  v: 1;
  k: 'estimated';
  l: Language;
  t: string;
  p: string; // period label (month name)
  g: string; // generated today ISO
  c: boolean; // include charts
  n: boolean; // include notes
  cf: string; // category filter
  status: 'all' | 'pending' | 'completed';
  m: string; // monthKey YYYY-MM
  budget: number;
  catBudgets?: Record<string, number>;
  summary?: {
    est: number;
    act: number;
    doneEst: number;
    pendingEst: number;
    done: number;
    total: number;
    isFuture?: boolean;
  };
  prevMonth?: {
    m?: string;
    est: number;
    act: number;
  };
  cats: Record<string, CompactResolvedCategory>;
  rows: CompactEstimatedReportRow[];
  part?: CompactPartInfo;
}

export interface CompactErrandLine {
  t: string;
  amt: number;
  c: string;
  d: string;
  pf: 'home_budget' | 'own_money';
  acc?: CashAccountId;
  n?: string;
}

export interface CompactFamilyErrand {
  id: string;
  t: string;
  c: string;
  d: string;
  fw?: string;
  st: 'active' | 'completed';
  b: number;
  hs: number;
  os: number;
  lRet?: number;
  lKept?: number;
  exOwn?: number;
  exAcc?: CashAccountId;
  exRes?: 'receivable' | 'writeoff';
  debt?: {
    tot: number;
    rec: number;
    wo: number;
    rem: number;
    st: 'pending' | 'partial' | 'received' | 'written_off' | 'settled_mixed';
    acc?: CashAccountId;
    res: CompactBazarActionLog[];
  };
  n?: string;
  lines: CompactErrandLine[];
}

export interface FamilyReportPayload {
  v: 1;
  k: 'family';
  l: Language;
  t: string;
  p: string;
  g: string;
  c: boolean;
  n: boolean;
  cf: string;
  fMode: 'month' | 'range' | 'errand';
  fScope?: 'all' | 'bazar' | 'errands';
  from?: string;
  to?: string;
  m?: string;
  part?: CompactPartInfo;
  l1: Record<string, { bn: string; en: string }>;
  eCats: Record<string, { bn: string; en: string; color: string; emoji?: string }>;
  trips: CompactBazarTrip[];
  errands: CompactFamilyErrand[];
}

export type CompactReportPayload =
  | DailyReportPayload
  | MonthlyReportPayload
  | BazarReportPayload
  | EstimatedReportPayload
  | FamilyReportPayload;

function uint8ToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUint8(token: string): Uint8Array {
  const norm = token.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (norm.length % 4)) % 4;
  const padded = norm + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function streamTransform(
  input: Uint8Array,
  stream: CompressionStream | DecompressionStream
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  void writer.write(copy).then(() => writer.close());

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      totalLength += value.byteLength;
    }
  }
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export async function compressPayloadToBase64Url(
  payload: CompactReportPayload
): Promise<string> {
  const json = JSON.stringify(payload);
  const rawBytes = new TextEncoder().encode(json);

  if (typeof CompressionStream !== 'undefined') {
    try {
      const compressed = await streamTransform(
        rawBytes,
        new CompressionStream('deflate-raw')
      );
      return uint8ToBase64Url(compressed);
    } catch {
      // fall through to fflate raw deflate
    }
  }

  const compressed = deflateSync(rawBytes, { level: 9 });
  return uint8ToBase64Url(compressed);
}

function isValidPayload(obj: unknown): obj is CompactReportPayload {
  if (!obj || typeof obj !== 'object') return false;
  const rec = obj as Record<string, unknown>;
  if (rec.v !== 1) return false;
  if (rec.l !== 'bn' && rec.l !== 'en') return false;
  if (rec.k === 'daily') {
    return Array.isArray(rec.rows) && typeof rec.cats === 'object' && rec.cats !== null;
  }
  if (rec.k === 'monthly') {
    return (
      Array.isArray(rec.rows) &&
      typeof rec.m === 'string' &&
      typeof rec.summary === 'object' &&
      rec.summary !== null
    );
  }
  if (rec.k === 'bazar') {
    return Array.isArray(rec.trips) && typeof rec.l1 === 'object' && rec.l1 !== null;
  }
  if (rec.k === 'estimated') {
    return (
      Array.isArray(rec.rows) &&
      typeof rec.m === 'string' &&
      typeof rec.cats === 'object' &&
      rec.cats !== null
    );
  }
  if (rec.k === 'family') {
    return (
      Array.isArray(rec.trips) &&
      Array.isArray(rec.errands) &&
      typeof rec.l1 === 'object' &&
      rec.l1 !== null &&
      typeof rec.eCats === 'object' &&
      rec.eCats !== null
    );
  }
  return false;
}

export async function decompressBase64UrlToPayload(
  token?: string | null
): Promise<CompactReportPayload | null> {
  if (!token || typeof token !== 'string') return null;
  const clean = token.trim();
  if (!clean) return null;

  let compressedBytes: Uint8Array;
  try {
    compressedBytes = base64UrlToUint8(clean);
  } catch {
    return null;
  }

  let rawBytes: Uint8Array | null = null;

  if (typeof DecompressionStream !== 'undefined') {
    try {
      rawBytes = await streamTransform(
        compressedBytes,
        new DecompressionStream('deflate-raw')
      );
    } catch {
      rawBytes = null;
    }
  }

  if (!rawBytes) {
    try {
      rawBytes = inflateSync(compressedBytes);
    } catch {
      rawBytes = null;
    }
  }

  if (!rawBytes) return null;

  try {
    const json = new TextDecoder().decode(rawBytes);
    const parsed: unknown = JSON.parse(json);
    return isValidPayload(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function extractHashDataToken(hash: string): string | null {
  if (!hash) return null;
  const stripped = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!stripped) return null;

  const parts = stripped.split('&');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key === 'd' && val) {
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return null;
}
