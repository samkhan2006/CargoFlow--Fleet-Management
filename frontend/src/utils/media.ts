/**
 * Media and URL resolution utilities for CargoFlow.
 */

/**
 * Resolves a media path (avatar, company logo, document) to a fully qualified, loadable URL.
 * Handles:
 * - null, undefined, empty, or placeholder strings -> returns null
 * - Absolute URLs (http://, https://, blob:, data:) -> returns as is
 * - Relative paths (/media/...) -> prepends backend origin derived from VITE_API_BASE_URL or local dev host
 */
export const getMediaUrl = (path?: string | null): string | null => {
  if (!path || typeof path !== 'string') return null;
  const trimmed = path.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined' || trimmed === 'None') {
    return null;
  }

  // Absolute URLs or blob/data URIs
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }

  // Prepend backend origin if relative path
  const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL as string) || '';
  if (rawBaseUrl) {
    try {
      const url = new URL(rawBaseUrl, window.location.origin);
      const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
      return `${url.origin}${cleanPath}`;
    } catch {
      // Fall through to relative or local fallback
    }
  }

  // Local development fallback
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    // If running in Vite dev server with proxy, relative path is proxied; otherwise localhost:8000
    return cleanPath;
  }

  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
};

/**
 * Extracts 1-2 uppercase initials from a user's full name or email address.
 * E.g.:
 * - "Vikram Mehta" -> "VM"
 * - "admin@cargoflow.in" -> "A"
 * - "" -> "U"
 */
export const getInitials = (name?: string | null, email?: string | null): string => {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    if (parts.length === 1 && parts[0].length > 0) {
      return parts[0].slice(0, 2).toUpperCase();
    }
  }

  if (email && email.trim()) {
    return email.trim()[0].toUpperCase();
  }

  return 'U';
};
