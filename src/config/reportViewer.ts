/**
 * Base URL of the hosted standalone report viewer site on GitHub Pages.
 * Update this single constant if the GitHub username or repository name changes.
 */
export const REPORT_BASE_URL =
  'https://ra4as7-sketch.github.io/daily-expense-guide-apk/';

export const REPORT_VIEWER_BASE_URL = `${REPORT_BASE_URL}report.html`;

/**
 * Maximum safe URL length for passing compressed report data in location.hash.
 * Reports exceeding this limit are split cleanly into multiple parts (never truncated).
 */
export const REPORT_MAX_URL_LENGTH = 200_000;

export function resolveReportViewerBaseUrl(isNative: boolean): string {
  if (isNative || typeof window === 'undefined') {
    return REPORT_VIEWER_BASE_URL;
  }
  try {
    return new URL('./report.html', window.location.href).toString();
  } catch {
    return REPORT_VIEWER_BASE_URL;
  }
}
