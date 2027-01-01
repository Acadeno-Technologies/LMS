/**
 * Normalizes user-entered external URLs (LinkedIn, GitHub, portfolio, resume, photo).
 * - Leaves empty strings empty
 * - Rejects unsafe protocols (javascript:, data:, vbscript:)
 * - Keeps http://, https://, and relative /paths as-is
 * - Prepends https:// when the user omits the scheme (e.g. "linkedin.com/in/name")
 */
export function normalizeExternalUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (/^(javascript|data|vbscript):/i.test(value)) {
    throw new Error('Please enter a valid web URL (http:// or https://).');
  }
  if (/^https?:\/\//i.test(value) || value.startsWith('/')) {
    return value;
  }
  return `https://${value}`;
}
