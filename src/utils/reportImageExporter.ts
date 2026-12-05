import { toCanvas } from 'html-to-image';
import html2canvas from 'html2canvas';
import JSZip from 'jszip';
import { Language } from '../types';
import { formatDigits } from './bengali';
import { A4_PAGE_HEIGHT, A4_PAGE_WIDTH } from './reportPaginator';

export type ImageQualityKey = 'standard' | 'high' | 'ultra';
export type ImageFormatKey = 'png' | 'jpeg';

export interface DeviceRenderProfile {
  deviceMemoryGb: number | null;
  isMobile: boolean;
  isLowMemory: boolean;
  defaultQuality: ImageQualityKey;
  allowUltra: boolean;
}

export interface RenderedReportImage {
  pageIndex: number; // 1-based
  totalPages: number;
  width: number;
  height: number;
  scaleUsed: number;
  format: ImageFormatKey;
  mimeType: 'image/png' | 'image/jpeg';
  blob: Blob;
  objectUrl: string;
  fileName: string;
  zipEntryName: string;
}

export interface RenderReportImagesOptions {
  pages: HTMLElement[];
  filenameBase: string;
  lang: Language;
  quality: ImageQualityKey;
  format: ImageFormatKey;
  singleLongImage: boolean;
  onProgress?: (message: string, current: number, total: number) => void;
  onRetryWarning?: (message: string) => void;
}

const MAX_CANVAS_SIDE = 8000;
const MAX_CANVAS_PIXELS = 16_000_000;

const FONT_EMBED_SPECS = [
  {
    url: './fonts/noto-sans-bengali-bengali-400.woff2',
    weight: 400,
    range:
      'U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0, U+1CD2, U+1CD5-1CD6, U+1CD8, U+1CE1, U+1CEA, U+1CED, U+1CF2, U+1CF5-1CF7, U+200C-200D, U+20B9, U+25CC, U+A8F1',
  },
  {
    url: './fonts/noto-sans-bengali-latin-400.woff2',
    weight: 400,
    range:
      'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  },
  {
    url: './fonts/noto-sans-bengali-bengali-500.woff2',
    weight: 500,
    range:
      'U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0, U+1CD2, U+1CD5-1CD6, U+1CD8, U+1CE1, U+1CEA, U+1CED, U+1CF2, U+1CF5-1CF7, U+200C-200D, U+20B9, U+25CC, U+A8F1',
  },
  {
    url: './fonts/noto-sans-bengali-latin-500.woff2',
    weight: 500,
    range:
      'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  },
  {
    url: './fonts/noto-sans-bengali-bengali-600.woff2',
    weight: 600,
    range:
      'U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0, U+1CD2, U+1CD5-1CD6, U+1CD8, U+1CE1, U+1CEA, U+1CED, U+1CF2, U+1CF5-1CF7, U+200C-200D, U+20B9, U+25CC, U+A8F1',
  },
  {
    url: './fonts/noto-sans-bengali-latin-600.woff2',
    weight: 600,
    range:
      'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  },
  {
    url: './fonts/noto-sans-bengali-bengali-700.woff2',
    weight: 700,
    range:
      'U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0, U+1CD2, U+1CD5-1CD6, U+1CD8, U+1CE1, U+1CEA, U+1CED, U+1CF2, U+1CF5-1CF7, U+200C-200D, U+20B9, U+25CC, U+A8F1',
  },
  {
    url: './fonts/noto-sans-bengali-latin-700.woff2',
    weight: 700,
    range:
      'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  },
];

let cachedFontEmbedCssPromise: Promise<string> | null = null;

async function fetchAsDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load bundled font: ${url}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Font FileReader error'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Loads all bundled Noto Sans Bengali WOFF2 files locally and encodes them
 * as base64 data URLs inside @font-face rules so SVG <foreignObject> inside
 * html-to-image always renders authentic Bengali glyphs offline/online.
 */
export function getEmbeddedNotoBengaliFontCss(): Promise<string> {
  if (!cachedFontEmbedCssPromise) {
    cachedFontEmbedCssPromise = (async () => {
      const settled = await Promise.allSettled(
        FONT_EMBED_SPECS.map(async (spec) => ({
          ...spec,
          dataUrl: await fetchAsDataUrl(spec.url),
        }))
      );
      return settled
        .filter(
          (r): r is PromiseFulfilledResult<(typeof FONT_EMBED_SPECS)[number] & { dataUrl: string }> =>
            r.status === 'fulfilled' && Boolean(r.value.dataUrl)
        )
        .map(
          ({ value }) => `@font-face {
  font-family: "Noto Sans Bengali";
  font-style: normal;
  font-weight: ${value.weight};
  font-display: block;
  src: url("${value.dataUrl}") format("woff2");
  unicode-range: ${value.range};
}`
        )
        .join('\n');
    })();
  }
  return cachedFontEmbedCssPromise;
}

export function detectDeviceRenderProfile(): DeviceRenderProfile {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null;
  const deviceMemoryGb =
    nav && typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0
      ? nav.deviceMemory
      : null;
  const ua = nav?.userAgent || '';
  const isMobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (typeof window !== 'undefined' && window.innerWidth <= 768);
  const isLowMemory =
    (deviceMemoryGb !== null && deviceMemoryGb <= 2) ||
    (isMobile && deviceMemoryGb !== null && deviceMemoryGb < 4);

  return {
    deviceMemoryGb,
    isMobile,
    isLowMemory,
    defaultQuality: isLowMemory ? 'standard' : 'high',
    allowUltra: !isMobile || (deviceMemoryGb !== null && deviceMemoryGb >= 4),
  };
}

export function normalizeHisabFilePrefix(filenameBase: string): string {
  const cleaned = String(filenameBase || 'Hisab-report')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-');
  if (cleaned.toLowerCase().startsWith('hisab-')) {
    return `Hisab-${cleaned.slice(6)}`;
  }
  if (cleaned.toLowerCase() === 'hisab') return 'Hisab';
  return `Hisab-${cleaned}`;
}

export function getScaleChainForQuality(quality: ImageQualityKey): number[] {
  if (quality === 'ultra') return [4, 3, 2, 1.5];
  if (quality === 'high') return [3, 2, 1.5];
  return [2, 1.5];
}

export async function waitForReportAssetsAndFonts(container?: HTMLElement): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('400 13px "Noto Sans Bengali"'),
          document.fonts.load('500 13px "Noto Sans Bengali"'),
          document.fonts.load('600 14px "Noto Sans Bengali"'),
          document.fonts.load('700 16px "Noto Sans Bengali"'),
          document.fonts.ready,
        ]),
        new Promise<void>((resolve) => setTimeout(resolve, 4000)),
      ]);
    } catch {
      // Ignore font API rejection
    }
  }

  if (container) {
    const imgs = Array.from(container.querySelectorAll('img'));
    if (imgs.length > 0) {
      await Promise.all(
        imgs.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                img.addEventListener('load', () => resolve(), { once: true });
                img.addEventListener('error', () => resolve(), { once: true });
              })
        )
      );
    }
  }

  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );
}

function yieldForPaint(delayMs = 16): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}

function releaseCanvasMemory(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // Ignore
  }
}

function isCanvasWithinLimits(width: number, height: number): boolean {
  if (width <= 0 || height <= 0) return false;
  if (width > MAX_CANVAS_SIDE || height > MAX_CANVAS_SIDE) return false;
  if (width * height > MAX_CANVAS_PIXELS) return false;
  return true;
}

function isCanvasMostlyBlank(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return true;
  const w = canvas.width;
  const h = canvas.height;
  if (w <= 0 || h <= 0) return true;

  const cols = 32;
  const rows = 40;
  let nonWhiteCount = 0;

  for (let r = 0; r < rows; r++) {
    const y = Math.min(h - 1, Math.floor(((r + 0.5) / rows) * h));
    for (let c = 0; c < cols; c++) {
      const x = Math.min(w - 1, Math.floor(((c + 0.5) / cols) * w));
      const data = ctx.getImageData(x, y, 1, 1).data;
      if (data[3] > 20 && (data[0] < 246 || data[1] < 246 || data[2] < 246)) {
        nonWhiteCount++;
        if (nonWhiteCount >= 4) return false;
      }
    }
  }
  return true;
}

function canvasToVerifiedBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg'
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size < 512) {
            reject(new Error('Generated image blob was empty'));
            return;
          }
          resolve(blob);
        },
        mimeType,
        mimeType === 'image/jpeg' ? 0.92 : undefined
      );
    } catch (err) {
      reject(err);
    }
  });
}

function mountUnscaledRenderHost(pageEl: HTMLElement): {
  host: HTMLDivElement;
  clone: HTMLElement;
} {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = [
    'position: fixed',
    'left: -20000px',
    'top: 0',
    `width: ${A4_PAGE_WIDTH}px`,
    `height: ${A4_PAGE_HEIGHT}px`,
    'background: #ffffff',
    'margin: 0',
    'padding: 0',
    'pointer-events: none',
    'z-index: -1',
  ].join(';');

  const clone = pageEl.cloneNode(true) as HTMLElement;
  clone.style.margin = '0';
  clone.style.boxShadow = 'none';
  clone.style.border = 'none';
  clone.style.borderRadius = '0';
  clone.style.transform = 'none';
  host.appendChild(clone);
  document.body.appendChild(host);
  return { host, clone };
}

async function renderSinglePageToCanvasWithFallback(
  pageEl: HTMLElement,
  scaleChain: number[],
  fontEmbedCSS: string,
  lang: Language,
  onRetryWarning?: (message: string) => void
): Promise<{ canvas: HTMLCanvasElement; scaleUsed: number }> {
  const { host, clone } = mountUnscaledRenderHost(pageEl);
  let warningEmitted = false;

  const notifyRetry = () => {
    if (!warningEmitted && onRetryWarning) {
      warningEmitted = true;
      onRetryWarning(
        lang === 'en'
          ? 'ছবি তৈরি হয়নি, কোয়ালিটি কমিয়ে আবার চেষ্টা করছি... (Retrying lower scale)'
          : 'ছবি তৈরি হয়নি, কোয়ালিটি কমিয়ে আবার চেষ্টা করছি...'
      );
    }
  };

  try {
    await waitForReportAssetsAndFonts(clone);

    for (let i = 0; i < scaleChain.length; i++) {
      const scale = scaleChain[i];
      const targetW = Math.round(A4_PAGE_WIDTH * scale);
      const targetH = Math.round(A4_PAGE_HEIGHT * scale);
      if (!isCanvasWithinLimits(targetW, targetH)) {
        continue;
      }

      let canvas: HTMLCanvasElement | null = null;
      try {
        canvas = await toCanvas(clone, {
          width: A4_PAGE_WIDTH,
          height: A4_PAGE_HEIGHT,
          pixelRatio: scale,
          backgroundColor: '#ffffff',
          cacheBust: false,
          fontEmbedCSS,
          style: {
            margin: '0',
            transform: 'none',
            boxShadow: 'none',
            border: 'none',
            borderRadius: '0',
          },
        });

        if (!isCanvasWithinLimits(canvas.width, canvas.height)) {
          throw new Error('Rendered canvas exceeded browser safety bounds');
        }
        if (isCanvasMostlyBlank(canvas)) {
          throw new Error('Rendered canvas appears blank');
        }
        return { canvas, scaleUsed: scale };
      } catch {
        releaseCanvasMemory(canvas);
        if (i < scaleChain.length - 1) {
          notifyRetry();
          await yieldForPaint(40);
        }
      }
    }

    // Final safety fallback via html2canvas at scale 1.5
    notifyRetry();
    await yieldForPaint(40);
    let fallbackCanvas: HTMLCanvasElement | null = null;
    try {
      fallbackCanvas = await html2canvas(clone, {
        scale: 1.5,
        width: A4_PAGE_WIDTH,
        height: A4_PAGE_HEIGHT,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
      });
      if (!isCanvasWithinLimits(fallbackCanvas.width, fallbackCanvas.height)) {
        throw new Error('Fallback canvas exceeded limits');
      }
      if (isCanvasMostlyBlank(fallbackCanvas)) {
        throw new Error('Fallback canvas appears blank');
      }
      return { canvas: fallbackCanvas, scaleUsed: 1.5 };
    } catch (err) {
      releaseCanvasMemory(fallbackCanvas);
      throw err instanceof Error ? err : new Error('Image rendering failed');
    }
  } finally {
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}

export async function renderReportImages(
  opts: RenderReportImagesOptions
): Promise<RenderedReportImage[]> {
  const {
    pages,
    filenameBase,
    lang,
    quality,
    format,
    singleLongImage,
    onProgress,
    onRetryWarning,
  } = opts;

  if (pages.length === 0) {
    throw new Error(lang === 'en' ? 'No report pages to export' : 'রপ্তানি করার মতো কোনো পেজ নেই');
  }

  const mimeType: 'image/png' | 'image/jpeg' =
    format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  const filePrefix = normalizeHisabFilePrefix(filenameBase);
  const fontEmbedCSS = await getEmbeddedNotoBengaliFontCss();
  await waitForReportAssetsAndFonts();

  const total = pages.length;

  // Single long image flow (only allowed for <= 3 pages and height < 8000 at 1x)
  if (singleLongImage && total <= 3 && total * A4_PAGE_HEIGHT < MAX_CANVAS_SIDE) {
    const longScaleCandidates = [2, 1.5];
    let lastError: unknown = null;

    for (let sIdx = 0; sIdx < longScaleCandidates.length; sIdx++) {
      const targetScale = longScaleCandidates[sIdx];
      const outW = Math.round(A4_PAGE_WIDTH * targetScale);
      const outH = Math.round(total * A4_PAGE_HEIGHT * targetScale);
      if (!isCanvasWithinLimits(outW, outH)) {
        continue;
      }

      const stitchedCanvas = document.createElement('canvas');
      stitchedCanvas.width = outW;
      stitchedCanvas.height = outH;
      const outCtx = stitchedCanvas.getContext('2d');
      if (!outCtx) {
        releaseCanvasMemory(stitchedCanvas);
        continue;
      }
      outCtx.fillStyle = '#ffffff';
      outCtx.fillRect(0, 0, outW, outH);

      try {
        for (let i = 0; i < total; i++) {
          const progressText =
            lang === 'en'
              ? `Generating page ${i + 1}/${total}...`
              : `পেজ ${formatDigits(i + 1, 'bn')}/${formatDigits(total, 'bn')} তৈরি হচ্ছে...`;
          onProgress?.(progressText, i + 1, total);
          await yieldForPaint(16);

          const { canvas: pageCanvas } = await renderSinglePageToCanvasWithFallback(
            pages[i],
            [targetScale, 1.5],
            fontEmbedCSS,
            lang,
            onRetryWarning
          );
          try {
            outCtx.drawImage(
              pageCanvas,
              0,
              Math.round(i * A4_PAGE_HEIGHT * targetScale),
              outW,
              Math.round(A4_PAGE_HEIGHT * targetScale)
            );
          } finally {
            releaseCanvasMemory(pageCanvas);
          }
        }

        const blob = await canvasToVerifiedBlob(stitchedCanvas, mimeType);
        const objectUrl = URL.createObjectURL(blob);
        releaseCanvasMemory(stitchedCanvas);

        return [
          {
            pageIndex: 1,
            totalPages: 1,
            width: outW,
            height: outH,
            scaleUsed: targetScale,
            format,
            mimeType,
            blob,
            objectUrl,
            fileName: `${filePrefix}.${ext}`,
            zipEntryName: `page-1.${ext}`,
          },
        ];
      } catch (err) {
        lastError = err;
        releaseCanvasMemory(stitchedCanvas);
        if (sIdx < longScaleCandidates.length - 1) {
          onRetryWarning?.('ছবি তৈরি হয়নি, কোয়ালিটি কমিয়ে আবার চেষ্টা করছি...');
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Long image export failed');
  }

  // Standard page-by-page sequential rendering (releases every canvas immediately)
  const scaleChain = getScaleChainForQuality(quality);
  const results: RenderedReportImage[] = [];

  try {
    for (let i = 0; i < total; i++) {
      const progressText =
        lang === 'en'
          ? `Generating page ${i + 1}/${total}...`
          : `পেজ ${formatDigits(i + 1, 'bn')}/${formatDigits(total, 'bn')} তৈরি হচ্ছে...`;
      onProgress?.(progressText, i + 1, total);
      await yieldForPaint(16);

      const { canvas, scaleUsed } = await renderSinglePageToCanvasWithFallback(
        pages[i],
        scaleChain,
        fontEmbedCSS,
        lang,
        onRetryWarning
      );

      const width = canvas.width;
      const height = canvas.height;
      let blob: Blob;
      try {
        blob = await canvasToVerifiedBlob(canvas, mimeType);
      } finally {
        releaseCanvasMemory(canvas);
      }

      const objectUrl = URL.createObjectURL(blob);
      const fileName =
        total === 1 ? `${filePrefix}.${ext}` : `page-${i + 1}.${ext}`;

      results.push({
        pageIndex: i + 1,
        totalPages: total,
        width,
        height,
        scaleUsed,
        format,
        mimeType,
        blob,
        objectUrl,
        fileName,
        zipEntryName: `page-${i + 1}.${ext}`,
      });
    }
    return results;
  } catch (err) {
    // Clean up any partial object URLs on failure
    revokeRenderedImageUrls(results);
    throw err;
  }
}

export function revokeRenderedImageUrls(images: RenderedReportImage[]): void {
  for (const img of images) {
    try {
      URL.revokeObjectURL(img.objectUrl);
    } catch {
      // Ignore
    }
  }
}

export function downloadBlobViaAnchor(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore
    }
  }, 2500);
}

export async function downloadAllPagesZip(
  images: RenderedReportImage[],
  filenameBase: string
): Promise<string> {
  const zip = new JSZip();
  for (const img of images) {
    zip.file(img.zipEntryName, img.blob);
  }
  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  if (!zipBlob || zipBlob.size === 0) {
    throw new Error('Generated ZIP file was empty');
  }
  const zipName = `${normalizeHisabFilePrefix(filenameBase)}.zip`;
  downloadBlobViaAnchor(zipBlob, zipName);
  return zipName;
}

export async function downloadPagesIndividually(
  images: RenderedReportImage[]
): Promise<void> {
  for (let i = 0; i < images.length; i++) {
    downloadBlobViaAnchor(images[i].blob, images[i].fileName);
    if (i < images.length - 1) {
      await yieldForPaint(350);
    }
  }
}

export function canShareReportImageFiles(mimeType: 'image/png' | 'image/jpeg' = 'image/png'): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const ext = mimeType === 'image/jpeg' ? 'jpg' : 'png';
    const probeFile = new File([new Blob(['hisab'], { type: mimeType })], `probe.${ext}`, {
      type: mimeType,
    });
    return navigator.canShare({ files: [probeFile] });
  } catch {
    return false;
  }
}

export async function shareRenderedReportImages(
  images: RenderedReportImage[],
  title: string,
  text: string
): Promise<'shared' | 'aborted' | 'unsupported'> {
  if (images.length === 0 || !canShareReportImageFiles(images[0].mimeType)) {
    return 'unsupported';
  }
  const files = images.map(
    (img) => new File([img.blob], img.fileName, { type: img.mimeType })
  );
  if (!navigator.canShare({ files })) {
    return 'unsupported';
  }
  try {
    await navigator.share({
      files,
      title,
      text,
    });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'aborted';
    }
    throw err;
  }
}
