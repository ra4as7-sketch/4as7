import { buildReportDocumentFromPayload } from './reportBuilder';
import {
  buildStandaloneReportPdfHtml,
  sanitizePdfDownloadFilename,
} from './reportPdfCss';
import { CompactReportPayload } from './reportPayload';

export { buildReportDocumentFromPayload, buildStandaloneReportPdfHtml, sanitizePdfDownloadFilename };

export function validateCompactReportPayload(obj: unknown): obj is CompactReportPayload {
  if (!obj || typeof obj !== 'object') return false;
  const rec = obj as Record<string, unknown>;
  if (rec.v !== 1) return false;
  if (rec.l !== 'bn' && rec.l !== 'en') return false;
  if (typeof rec.t !== 'string' || typeof rec.p !== 'string' || typeof rec.g !== 'string') {
    return false;
  }

  if (rec.k === 'daily') {
    return (
      Array.isArray(rec.rows) &&
      rec.rows.length <= 20000 &&
      typeof rec.cats === 'object' &&
      rec.cats !== null
    );
  }
  if (rec.k === 'monthly') {
    return (
      Array.isArray(rec.rows) &&
      rec.rows.length <= 20000 &&
      typeof rec.m === 'string' &&
      typeof rec.summary === 'object' &&
      rec.summary !== null
    );
  }
  if (rec.k === 'bazar') {
    return (
      Array.isArray(rec.trips) &&
      rec.trips.length <= 5000 &&
      typeof rec.l1 === 'object' &&
      rec.l1 !== null
    );
  }
  if (rec.k === 'estimated') {
    return (
      Array.isArray(rec.rows) &&
      rec.rows.length <= 10000 &&
      typeof rec.m === 'string' &&
      typeof rec.cats === 'object' &&
      rec.cats !== null
    );
  }
  if (rec.k === 'family') {
    return (
      Array.isArray(rec.trips) &&
      rec.trips.length <= 5000 &&
      Array.isArray(rec.errands) &&
      rec.errands.length <= 5000 &&
      typeof rec.l1 === 'object' &&
      rec.l1 !== null &&
      typeof rec.eCats === 'object' &&
      rec.eCats !== null
    );
  }
  return false;
}
