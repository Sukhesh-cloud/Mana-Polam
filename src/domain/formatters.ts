/**
 * Formats numbers in Indian Rupee (en-IN) numbering system (lakhs/crores).
 * Whole rupee amounts omit trailing .00 for clean mobile readability.
 */
export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safe % 1) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(safe);
}

/**
 * Compact INR formatting for narrow chart axes (e.g., ₹45k, ₹1.2L).
 */
export function formatCompactINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (safe >= 100000) {
    return `₹${(safe / 100000).toFixed(safe % 100000 === 0 ? 0 : 1)}L`;
  }
  if (safe >= 1000) {
    return `₹${(safe / 1000).toFixed(safe % 1000 === 0 ? 0 : 1)}k`;
  }
  return `₹${Math.round(safe)}`;
}

export function formatNumberIN(value: number, maxDecimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: maxDecimals,
  }).format(safe);
}

/**
 * Formats YYYY-MM-DD into a clear farmer-friendly date like "12 Dec 2026".
 */
export function formatDateDisplay(isoDate?: string | null, locale = 'en-IN'): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const [year, month, day] = parts;
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Formats YYYY-MM into "Dec 2026".
 */
export function formatMonthLabel(monthKey: string, locale = 'en-IN'): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    year: '2-digit',
  }).format(new Date(y, m - 1, 1));
}

/**
 * Returns local calendar date in YYYY-MM-DD (avoids UTC off-by-one shifts in IST).
 */
export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Normalizes free-text activity descriptions so "Transplantation" and "transplantation "
 * roll up into one aggregate across fields, crops, and seasons.
 */
export function normalizeActivityText(description: string): string {
  return description.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
