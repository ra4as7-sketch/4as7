import './reportViewer.css';
import { buildLocalizedAtPageCss, buildReportDocumentFromPayload } from './utils/pdfReports';
import { decompressBase64UrlToPayload, extractHashDataToken } from './utils/reportPayload';

const DYNAMIC_STYLE_ID = 'viewer-dynamic-page-style';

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

async function waitForBengaliFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('400 13px "Noto Sans Bengali"'),
        document.fonts.load('700 16px "Noto Sans Bengali"'),
        document.fonts.ready,
      ]),
      new Promise<void>((resolve) => setTimeout(resolve, 3500)),
    ]);
  } catch {
    // Fallback gracefully
  }
}

function renderEmptyError(root: HTMLElement): void {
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

async function renderReportFromHash(): Promise<void> {
  const root = document.getElementById('viewer-root');
  if (!root) return;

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

  const langBadge = isEn ? 'English' : 'বাংলা';
  const hintText = isEn
    ? 'প্রিন্ট স্ক্রিনে Save as PDF / PDF হিসেবে সেভ করুন বেছে নিন। Margins: Default, Headers and footers: বন্ধ। (Choose Save as PDF, Margins: Default, Headers & footers: Off)'
    : 'প্রিন্ট স্ক্রিনে Save as PDF / PDF হিসেবে সেভ করুন বেছে নিন। Margins: Default, Headers and footers: বন্ধ।';

  root.innerHTML = `
    <div class="report-topbar no-print">
      <div class="report-topbar-inner">
        <div class="report-topbar-row">
          <div class="report-topbar-title-wrap">
            <span class="report-topbar-logo">হিসাব</span>
            <h1 class="report-topbar-title">${escapeText(report.title)} · ${escapeText(report.periodLabel)}</h1>
            <span class="report-topbar-lang">${escapeText(langBadge)}</span>
          </div>
          <div class="report-topbar-actions">
            <button type="button" id="save-pdf-btn" class="report-save-btn" disabled>
              ফন্ট লোড হচ্ছে...
            </button>
          </div>
        </div>
        <p class="report-topbar-hint">${escapeText(hintText)}</p>
      </div>
    </div>
    <main class="report-stage">
      <div class="report-a4-sheet">
        ${report.bodyHtml}
      </div>
    </main>
  `;

  const saveBtn = document.getElementById('save-pdf-btn') as HTMLButtonElement | null;
  await waitForBengaliFonts();

  if (saveBtn) {
    saveBtn.disabled = false;
    saveBtn.textContent = isEn ? 'PDF সেভ করুন · Save PDF' : 'PDF সেভ করুন';
    saveBtn.addEventListener('click', () => {
      document.title = report.documentTitle;
      window.print();
    });
  }
}

registerOfflineServiceWorker();
void renderReportFromHash();
window.addEventListener('hashchange', () => {
  void renderReportFromHash();
});
