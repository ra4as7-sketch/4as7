import './reportViewer.css';
import { formatDigits } from './utils/bengali';
import { buildLocalizedAtPageCss, buildReportDocumentFromPayload } from './utils/pdfReports';
import {
  canShareReportImageFiles,
  detectDeviceRenderProfile,
  downloadAllPagesZip,
  downloadBlobViaAnchor,
  downloadPagesIndividually,
  ImageFormatKey,
  ImageQualityKey,
  normalizeHisabFilePrefix,
  RenderedReportImage,
  renderReportImages,
  revokeRenderedImageUrls,
  shareRenderedReportImages,
  waitForReportAssetsAndFonts,
} from './utils/reportImageExporter';
import { A4_PAGE_HEIGHT, A4_PAGE_WIDTH, paginateReportHtml } from './utils/reportPaginator';
import { decompressBase64UrlToPayload, extractHashDataToken } from './utils/reportPayload';

const DYNAMIC_STYLE_ID = 'viewer-dynamic-page-style';

let activeImages: RenderedReportImage[] = [];
let activeResizeCleanup: (() => void) | null = null;

function registerOfflineServiceWorker(): void {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
        // Ignore if registration is unavailable in dev or restricted context
      });
    });
  }
}

function escapeText(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function applyLocalizedPageStyle(lang: 'bn' | 'en'): void {
  let styleEl = document.getElementById(DYNAMIC_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = DYNAMIC_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = buildLocalizedAtPageCss(lang);
}

function formatBytesLabel(bytes: number, lang: 'bn' | 'en'): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  if (kb >= 1024) {
    const mb = (kb / 1024).toFixed(1);
    return lang === 'en' ? `${mb} MB` : `${formatDigits(mb, 'bn')} MB`;
  }
  return lang === 'en' ? `${kb} KB` : `${formatDigits(kb, 'bn')} KB`;
}

function renderEmptyError(root: HTMLElement): void {
  if (activeResizeCleanup) {
    activeResizeCleanup();
    activeResizeCleanup = null;
  }
  revokeRenderedImageUrls(activeImages);
  activeImages = [];

  document.documentElement.lang = 'bn';
  document.title = 'হিসাব — রিপোর্ট পাওয়া যায়নি';
  root.innerHTML = `
    <div class="report-empty-card">
      <div class="hisab-logo-badge"><span class="hisab-logo-text">হিসাব</span></div>
      <h1>রিপোর্টের ডেটা পাওয়া যায়নি, অ্যাপ থেকে আবার চেষ্টা করুন।</h1>
      <p>Report data could not be loaded from this link. Please generate the report again from the Hisab app.</p>
    </div>
  `;
}

function mountScaledPagesPreview(
  container: HTMLElement,
  pages: HTMLElement[]
): () => void {
  container.innerHTML = '';
  const frames: { frame: HTMLDivElement; inner: HTMLDivElement }[] = [];

  for (const pageEl of pages) {
    const frame = document.createElement('div');
    frame.className = 'report-page-scale-frame';

    const inner = document.createElement('div');
    inner.className = 'report-page-scale-inner';
    inner.appendChild(pageEl);

    frame.appendChild(inner);
    container.appendChild(frame);
    frames.push({ frame, inner });
  }

  const updateScale = () => {
    const availW = Math.max(260, container.clientWidth || window.innerWidth - 24);
    const scale = Math.min(1, availW / A4_PAGE_WIDTH);
    const scaledW = Math.floor(A4_PAGE_WIDTH * scale);
    const scaledH = Math.ceil(A4_PAGE_HEIGHT * scale);

    for (const { frame, inner } of frames) {
      frame.style.width = `${scaledW}px`;
      frame.style.height = `${scaledH}px`;
      inner.style.transform = `scale(${scale})`;
    }
  };

  updateScale();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScale) : null;
  ro?.observe(container);
  window.addEventListener('resize', updateScale);

  return () => {
    ro?.disconnect();
    window.removeEventListener('resize', updateScale);
  };
}

async function renderReportFromHash(): Promise<void> {
  const root = document.getElementById('viewer-root');
  if (!root) return;

  if (activeResizeCleanup) {
    activeResizeCleanup();
    activeResizeCleanup = null;
  }
  revokeRenderedImageUrls(activeImages);
  activeImages = [];

  const token = extractHashDataToken(window.location.hash);
  if (!token) {
    renderEmptyError(root);
    return;
  }

  const payload = await decompressBase64UrlToPayload(token);
  if (!payload) {
    renderEmptyError(root);
    return;
  }

  const report = buildReportDocumentFromPayload(payload);
  if (!report.hasData || !report.bodyHtml) {
    renderEmptyError(root);
    return;
  }

  const isEn = report.lang === 'en';
  document.documentElement.lang = isEn ? 'en' : 'bn';
  document.title = report.documentTitle;
  applyLocalizedPageStyle(report.lang);

  const profile = detectDeviceRenderProfile();
  let selectedQuality: ImageQualityKey = profile.defaultQuality;
  let selectedFormat: ImageFormatKey = 'png';
  let singleLongImage = false;
  let lastRenderedSignature = '';

  const shareSupported = canShareReportImageFiles('image/png');
  const langText = isEn ? 'English' : 'বাংলা';

  root.innerHTML = `
    <div class="report-topbar no-print">
      <div class="report-topbar-inner">
        <div class="report-topbar-header">
          <div class="report-topbar-title-wrap">
            <span class="report-topbar-logo">হিসাব</span>
            <h1 class="report-topbar-title">${escapeText(report.title)}</h1>
            <span class="report-topbar-meta">
              ${escapeText(report.periodLabel)} · ${escapeText(langText)} · <span id="page-count-label">${escapeText(
                isEn ? 'Measuring pages...' : 'পেজ হিসাব হচ্ছে...'
              )}</span>
            </span>
          </div>
        </div>

        <div class="report-controls-grid">
          <div class="report-control-group">
            <span class="report-control-label">${escapeText(isEn ? 'কোয়ালিটি (Quality):' : 'কোয়ালিটি:')}</span>
            <div class="report-seg-group" role="group" aria-label="কোয়ালিটি">
              <button type="button" class="report-seg-btn" data-quality="standard">স্ট্যান্ডার্ড</button>
              <button type="button" class="report-seg-btn" data-quality="high">হাই</button>
              ${
                profile.allowUltra
                  ? '<button type="button" class="report-seg-btn" data-quality="ultra">আল্ট্রা</button>'
                  : ''
              }
            </div>
          </div>

          <div class="report-control-group">
            <span class="report-control-label">${escapeText(isEn ? 'ফরম্যাট (Format):' : 'ফরম্যাট:')}</span>
            <div class="report-seg-group" role="group" aria-label="ফরম্যাট">
              <button type="button" class="report-seg-btn active" data-format="png">PNG</button>
              <button type="button" class="report-seg-btn" data-format="jpeg">JPEG (ছোট ফাইল)</button>
            </div>
          </div>

          <div class="report-control-group" id="long-image-group">
            <label class="report-long-toggle" id="long-image-label">
              <input type="checkbox" id="long-image-checkbox" />
              <span>এক লম্বা ছবি</span>
            </label>
            <span class="report-long-note" id="long-image-note" hidden></span>
          </div>
        </div>

        <div class="report-topbar-actions">
          <button type="button" id="save-image-btn" class="report-save-btn" disabled>
            ফন্ট লোড হচ্ছে...
          </button>
          ${
            shareSupported
              ? `<button type="button" id="share-image-btn" class="report-share-btn" disabled>শেয়ার করুন</button>`
              : ''
          }
          <button type="button" id="print-pdf-btn" class="report-secondary-btn" disabled>
            PDF সেভ করুন
          </button>
        </div>

        <div id="render-status-box" class="report-status-box info" hidden></div>
      </div>
    </div>

    <main class="report-stage no-print">
      <section id="generated-gallery" class="generated-gallery" hidden></section>
      <section id="pages-preview-stack" class="report-pages-stack"></section>
    </main>

    <div class="print-only-document">
      ${report.bodyHtml}
    </div>
  `;

  const saveImageBtn = document.getElementById('save-image-btn') as HTMLButtonElement | null;
  const shareImageBtn = document.getElementById('share-image-btn') as HTMLButtonElement | null;
  const printPdfBtn = document.getElementById('print-pdf-btn') as HTMLButtonElement | null;
  const pageCountLabel = document.getElementById('page-count-label');
  const statusBox = document.getElementById('render-status-box');
  const pagesStack = document.getElementById('pages-preview-stack');
  const gallerySection = document.getElementById('generated-gallery');
  const longCheckbox = document.getElementById('long-image-checkbox') as HTMLInputElement | null;
  const longLabel = document.getElementById('long-image-label');
  const longNote = document.getElementById('long-image-note');

  const qualityBtns = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-quality]')
  );
  const formatBtns = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-format]')
  );

  // Wait for Bengali fonts and any SVG/images before DOM pagination measurement
  await waitForReportAssetsAndFonts();
  const paginated = paginateReportHtml(report.bodyHtml, report.lang);

  if (pageCountLabel) {
    pageCountLabel.textContent = isEn
      ? `${paginated.pageCount} ${paginated.pageCount === 1 ? 'page' : 'pages'}`
      : `${formatDigits(paginated.pageCount, 'bn')}টি পেজ`;
  }

  if (pagesStack) {
    activeResizeCleanup = mountScaledPagesPreview(pagesStack, paginated.pages);
  }

  // Configure "এক লম্বা ছবি" availability
  if (longCheckbox && longLabel && longNote) {
    if (!paginated.canSingleLongImage) {
      longCheckbox.checked = false;
      longCheckbox.disabled = true;
      longLabel.classList.add('disabled');
      longNote.hidden = false;
      longNote.textContent = 'রিপোর্ট বড়, পেজ ধরে ছবি হবে।';
    } else if (paginated.pageCount === 1) {
      longCheckbox.checked = false;
      longCheckbox.disabled = true;
      longLabel.classList.add('disabled');
      longNote.hidden = false;
      longNote.textContent = isEn ? '1 page (already single image)' : '১ পেজ (একটি ছবিই হবে)';
    } else {
      longCheckbox.disabled = false;
      longLabel.classList.remove('disabled');
      longNote.hidden = true;
    }
  }

  const getCurrentOptionsSignature = () =>
    `${selectedQuality}:${selectedFormat}:${singleLongImage ? 'long' : 'paged'}`;

  const syncControlVisuals = () => {
    for (const btn of qualityBtns) {
      const q = btn.dataset.quality as ImageQualityKey;
      btn.classList.toggle('active', q === selectedQuality);
      btn.disabled = singleLongImage;
    }
    for (const btn of formatBtns) {
      const f = btn.dataset.format as ImageFormatKey;
      btn.classList.toggle('active', f === selectedFormat);
    }
    if (saveImageBtn) {
      const extLabel = selectedFormat === 'jpeg' ? 'JPEG' : 'PNG';
      saveImageBtn.textContent = `ছবি সেভ করুন (${extLabel})`;
    }
  };

  const setStatus = (
    kind: 'info' | 'warn' | 'error' | 'success',
    html: string
  ) => {
    if (!statusBox) return;
    statusBox.hidden = false;
    statusBox.className = `report-status-box ${kind}`;
    statusBox.innerHTML = html;
  };

  const hideStatus = () => {
    if (!statusBox) return;
    statusBox.hidden = true;
    statusBox.innerHTML = '';
  };

  const clearGeneratedPreview = () => {
    revokeRenderedImageUrls(activeImages);
    activeImages = [];
    lastRenderedSignature = '';
    if (gallerySection) {
      gallerySection.hidden = true;
      gallerySection.innerHTML = '';
    }
    if (pagesStack) {
      pagesStack.hidden = false;
    }
  };

  const renderGalleryAndActions = (images: RenderedReportImage[]) => {
    if (!gallerySection || images.length === 0) return;

    const extLabel = selectedFormat === 'jpeg' ? 'JPEG' : 'PNG';
    const filePrefix = normalizeHisabFilePrefix(report.filenameBase);
    const totalCount = images.length;

    const isMultiPage = totalCount > 1;
    const summaryText = isMultiPage
      ? `${formatDigits(totalCount, 'bn')}টি পেজের ${extLabel} ছবি তৈরি হয়েছে।`
      : `ছবি তৈরি হয়েছে (${images[0].fileName})।`;

    if (isMultiPage) {
      setStatus(
        'success',
        `
          <div>${escapeText(summaryText)}</div>
          <div class="report-export-batch-actions">
            <button type="button" id="download-zip-btn" class="report-save-btn">
              সব পেজ ZIP হিসেবে
            </button>
            <button type="button" id="download-all-sep-btn" class="report-secondary-btn">
              প্রতিটি পেজ আলাদা
            </button>
          </div>
        `
      );
      const zipBtn = document.getElementById('download-zip-btn') as HTMLButtonElement | null;
      const sepBtn = document.getElementById('download-all-sep-btn') as HTMLButtonElement | null;

      zipBtn?.addEventListener('click', async () => {
        if (!zipBtn) return;
        zipBtn.disabled = true;
        const orig = zipBtn.textContent;
        zipBtn.textContent = 'ZIP তৈরি হচ্ছে...';
        try {
          await downloadAllPagesZip(images, report.filenameBase);
          zipBtn.textContent = `${filePrefix}.zip ডাউনলোড হয়েছে`;
          setTimeout(() => {
            zipBtn.textContent = orig || 'সব পেজ ZIP হিসেবে';
            zipBtn.disabled = false;
          }, 2000);
        } catch {
          zipBtn.disabled = false;
          zipBtn.textContent = orig || 'সব পেজ ZIP হিসেবে';
        }
      });

      sepBtn?.addEventListener('click', async () => {
        if (!sepBtn) return;
        sepBtn.disabled = true;
        await downloadPagesIndividually(images);
        sepBtn.disabled = false;
      });
    } else {
      setStatus('success', `<div>${escapeText(summaryText)}</div>`);
    }

    gallerySection.hidden = false;
    gallerySection.innerHTML = `
      <div class="generated-gallery-banner">
        <p class="generated-gallery-hint">ছবি চেপে ধরে 'Download image' দিয়েও সেভ করা যাবে।</p>
        <button type="button" id="back-to-pages-btn" class="report-secondary-btn">
          রিপোর্ট পেজ দেখুন
        </button>
      </div>
      ${images
        .map(
          (img, idx) => `
        <article class="generated-image-card">
          <div class="generated-image-card-head">
            <div>
              <div class="generated-image-meta">
                ${escapeText(
                  totalCount === 1
                    ? img.fileName
                    : `পেজ ${formatDigits(img.pageIndex, 'bn')} / ${formatDigits(totalCount, 'bn')} (${img.fileName})`
                )}
              </div>
              <div class="generated-image-sub">
                ${escapeText(
                  `${formatDigits(img.width, report.lang)} × ${formatDigits(img.height, report.lang)} px · স্কেল ${formatDigits(img.scaleUsed, report.lang)}x · ${formatBytesLabel(img.blob.size, report.lang)}`
                )}
              </div>
            </div>
            <button type="button" class="report-secondary-btn" data-dl-idx="${idx}">
              ডাউনলোড
            </button>
          </div>
          <img
            src="${img.objectUrl}"
            alt="${escapeText(`${report.title} - page ${img.pageIndex}`)}"
            class="generated-image-preview"
          />
        </article>
      `
        )
        .join('')}
    `;

    if (pagesStack) {
      pagesStack.hidden = true;
    }

    const backBtn = document.getElementById('back-to-pages-btn');
    backBtn?.addEventListener('click', () => {
      if (gallerySection) gallerySection.hidden = true;
      if (pagesStack) pagesStack.hidden = false;
    });

    gallerySection
      .querySelectorAll<HTMLButtonElement>('[data-dl-idx]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.dlIdx);
          const item = images[i];
          if (item) {
            downloadBlobViaAnchor(item.blob, item.fileName);
          }
        });
      });
  };

  let isBusy = false;
  const setControlsDisabled = (disabled: boolean) => {
    if (saveImageBtn) saveImageBtn.disabled = disabled;
    if (shareImageBtn) shareImageBtn.disabled = disabled;
    if (printPdfBtn) printPdfBtn.disabled = disabled;
  };

  const ensureImagesGenerated = async (
    autoDownloadSingle: boolean
  ): Promise<RenderedReportImage[] | null> => {
    const sig = getCurrentOptionsSignature();
    if (activeImages.length > 0 && lastRenderedSignature === sig) {
      if (autoDownloadSingle && activeImages.length === 1) {
        downloadBlobViaAnchor(activeImages[0].blob, activeImages[0].fileName);
      }
      if (gallerySection) {
        gallerySection.hidden = false;
      }
      if (pagesStack) {
        pagesStack.hidden = true;
      }
      return activeImages;
    }

    if (isBusy) return null;
    isBusy = true;
    setControlsDisabled(true);
    let retryWarnNotice = '';

    try {
      clearGeneratedPreview();
      const images = await renderReportImages({
        pages: paginated.pages,
        filenameBase: report.filenameBase,
        lang: report.lang,
        quality: selectedQuality,
        format: selectedFormat,
        singleLongImage: singleLongImage && paginated.canSingleLongImage && paginated.pageCount > 1,
        onProgress: (msg, curr, tot) => {
          const pct = Math.min(100, Math.round((curr / Math.max(1, tot)) * 100));
          const warnHtml = retryWarnNotice
            ? `<div style="color:#b45309;font-size:12px;">${escapeText(retryWarnNotice)}</div>`
            : '';
          setStatus(
            'info',
            `
              <div>${escapeText(msg)}</div>
              ${warnHtml}
              <div class="report-progress-track">
                <div class="report-progress-fill" style="width:${pct}%;"></div>
              </div>
            `
          );
        },
        onRetryWarning: (msg) => {
          retryWarnNotice = msg;
          setStatus('warn', `<div>${escapeText(msg)}</div>`);
        },
      });

      activeImages = images;
      lastRenderedSignature = sig;

      if (autoDownloadSingle && images.length === 1) {
        downloadBlobViaAnchor(images[0].blob, images[0].fileName);
      }

      renderGalleryAndActions(images);
      return images;
    } catch {
      setStatus(
        'error',
        '<div>ছবি তৈরি হয়নি। দয়া করে "স্ট্যান্ডার্ড" কোয়ালিটি বেছে আবার চেষ্টা করুন অথবা "PDF সেভ করুন" ব্যবহার করুন।</div>'
      );
      return null;
    } finally {
      isBusy = false;
      setControlsDisabled(false);
    }
  };

  qualityBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isBusy || singleLongImage) return;
      const q = btn.dataset.quality as ImageQualityKey;
      if (!q || q === selectedQuality) return;
      selectedQuality = q;
      clearGeneratedPreview();
      hideStatus();
      syncControlVisuals();
    });
  });

  formatBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isBusy) return;
      const f = btn.dataset.format as ImageFormatKey;
      if (!f || f === selectedFormat) return;
      selectedFormat = f;
      clearGeneratedPreview();
      hideStatus();
      syncControlVisuals();
    });
  });

  longCheckbox?.addEventListener('change', () => {
    if (isBusy || !paginated.canSingleLongImage || paginated.pageCount <= 1) return;
    singleLongImage = Boolean(longCheckbox.checked);
    clearGeneratedPreview();
    hideStatus();
    syncControlVisuals();
  });

  syncControlVisuals();
  setControlsDisabled(false);

  saveImageBtn?.addEventListener('click', () => {
    void ensureImagesGenerated(true);
  });

  shareImageBtn?.addEventListener('click', async () => {
    const imgs = await ensureImagesGenerated(false);
    if (!imgs || imgs.length === 0) return;
    try {
      const res = await shareRenderedReportImages(
        imgs,
        report.title,
        `${report.title} · ${report.periodLabel}`
      );
      if (res === 'unsupported') {
        setStatus(
          'warn',
          '<div>এই ব্রাউজারে সরাসরি ছবি শেয়ার সাপোর্ট করে না। "ছবি সেভ করুন" দিয়ে সেভ করে শেয়ার করুন।</div>'
        );
      }
    } catch {
      setStatus(
        'warn',
        '<div>শেয়ার চালু করা যায়নি। নিচের ছবি থেকে ডাউনলোড করে শেয়ার করুন।</div>'
      );
    }
  });

  printPdfBtn?.addEventListener('click', () => {
    document.title = report.documentTitle;
    window.print();
  });
}

registerOfflineServiceWorker();
void renderReportFromHash();
window.addEventListener('hashchange', () => {
  void renderReportFromHash();
});
