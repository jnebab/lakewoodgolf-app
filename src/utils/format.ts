/** WHS shows plus handicaps (better than scratch) with a leading "+". */
export function formatIndex(index: number | null): string {
  if (index === null) return '—';
  if (index < 0) return `+${Math.abs(index).toFixed(1)}`;
  return index.toFixed(1);
}

export function formatCourseHandicap(ch: number | null): string {
  if (ch === null) return '—';
  return ch < 0 ? `+${Math.abs(ch)}` : String(ch);
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const fmt = (n: number | null, digits = 1, suffix = '') => (n === null ? '—' : `${n.toFixed(digits)}${suffix}`);
