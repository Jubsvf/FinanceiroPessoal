/**
 * Utilitários de data (YYYY-MM-DD) e competência mensal (YYYY-MM) sem bugs de fuso horário.
 */

const MONTH_NAMES_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const MONTH_NAMES_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const lastDay = daysInMonth(y, m);
  return d <= lastDay;
}

export function isValidCompetenceMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentCompetenceMonth(): string {
  return todayISO().slice(0, 7);
}

export function addMonthsToCompetence(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

/**
 * Soma meses a uma data YYYY-MM-DD mantendo o dia desejado (com clamp para fim do mês).
 * Ex.: addMonthsClamped('2026-01-31', 1) => '2026-02-28'.
 */
export function addMonthsClamped(
  isoDate: string,
  monthsToAdd: number,
  preferredDay?: number
): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const targetDay = preferredDay ?? d;
  const targetMonthKey = addMonthsToCompetence(
    `${y}-${String(m).padStart(2, '0')}`,
    monthsToAdd
  );
  const [ty, tm] = targetMonthKey.split('-').map(Number);
  const maxDay = daysInMonth(ty, tm);
  const clampedDay = Math.min(Math.max(1, targetDay), maxDay);
  return `${ty}-${String(tm).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function formatISODateBR(isoDate: string | null | undefined): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function formatCompetenceFull(monthKey: string): string {
  if (!isValidCompetenceMonth(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  return `${MONTH_NAMES_FULL[m - 1]} de ${y}`;
}

export function formatCompetenceShort(monthKey: string): string {
  if (!isValidCompetenceMonth(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  return `${MONTH_NAMES_SHORT[m - 1]}/${String(y).slice(2)}`;
}

export function parseBRDateToISO(raw: string): string | null {
  const cleaned = raw.trim();
  if (isValidISODate(cleaned)) return cleaned;
  const match = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const d = match[1].padStart(2, '0');
  const m = match[2].padStart(2, '0');
  const y = match[3];
  const candidate = `${y}-${m}-${d}`;
  return isValidISODate(candidate) ? candidate : null;
}

export function compareMonthKeys(a: string, b: string): number {
  return a.localeCompare(b);
}

const MONTH_NAMES_FULL_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_NAMES_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatCompetenceFullLocalized(
  monthKey: string,
  lang: 'pt' | 'en'
): string {
  if (!isValidCompetenceMonth(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  return lang === 'en'
    ? `${MONTH_NAMES_FULL_EN[m - 1]} ${y}`
    : `${MONTH_NAMES_FULL[m - 1]} de ${y}`;
}

export function formatCompetenceShortLocalized(
  monthKey: string,
  lang: 'pt' | 'en'
): string {
  if (!isValidCompetenceMonth(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  const name = lang === 'en' ? MONTH_NAMES_SHORT_EN[m - 1] : MONTH_NAMES_SHORT[m - 1];
  return `${name}/${String(y).slice(2)}`;
}

export function addDaysISO(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

/**
 * Retorna segunda e domingo (YYYY-MM-DD) da semana contendo `isoDate`.
 */
export function getWeekBoundsISO(isoDate: string): { start: string; end: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay(); // 0=dom, 1=seg ... 6=sáb
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const start = addDaysISO(isoDate, diffToMonday);
  const end = addDaysISO(start, 6);
  return { start, end };
}

export function formatDayLabelLocalized(isoDate: string, lang: 'pt' | 'en'): string {
  if (!isValidISODate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const monthName = lang === 'en' ? MONTH_NAMES_SHORT_EN[m - 1] : MONTH_NAMES_SHORT[m - 1];
  return lang === 'en'
    ? `${monthName} ${d}, ${y}`
    : `${String(d).padStart(2, '0')} de ${monthName} de ${y}`;
}

export function formatWeekRangeLocalized(
  startISO: string,
  endISO: string,
  lang: 'pt' | 'en'
): string {
  const [, sm, sd] = startISO.split('-').map(Number);
  const [ey, em, ed] = endISO.split('-').map(Number);
  const sName = lang === 'en' ? MONTH_NAMES_SHORT_EN[sm - 1] : MONTH_NAMES_SHORT[sm - 1];
  const eName = lang === 'en' ? MONTH_NAMES_SHORT_EN[em - 1] : MONTH_NAMES_SHORT[em - 1];
  if (sm === em) {
    return lang === 'en'
      ? `${sName} ${sd}–${ed}, ${ey}`
      : `${String(sd).padStart(2, '0')}–${String(ed).padStart(2, '0')} ${sName} ${ey}`;
  }
  return lang === 'en'
    ? `${sName} ${sd} – ${eName} ${ed}, ${ey}`
    : `${String(sd).padStart(2, '0')} ${sName} – ${String(ed).padStart(2, '0')} ${eName} ${ey}`;
}

