import { formatDecimalIt, getDayStats, getDayStatusLabel, getLocalIsoDate } from './metrics';
import type { WorkoutDay } from '../types/workout';

export interface CalendarWorkoutEntry {
  cycleId: string;
  cycleTitle: string;
  shortTag: string;
  isArchived: boolean;
  weekNumber: number;
  phase: string;
  bodyweightKg: number | null;
  day: WorkoutDay;
  logged: boolean;
}

export interface CalendarGridCell {
  isoDate: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export const WEEKDAY_LABELS_IT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'] as const;

const MONTH_NAMES_IT = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
] as const;

const WEEKDAY_FULL_IT = [
  'Domenica',
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
] as const;

export function isValidIsoDate(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function parseIsoDateParts(isoDate: string): { year: number; month: number; day: number } | null {
  if (!isValidIsoDate(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  return { year: y, month: m - 1, day: d };
}

export function formatIsoDateParts(year: number, monthIndex: number, day: number): string {
  const dt = new Date(year, monthIndex, day);
  return getLocalIsoDate(dt);
}

export function formatMonthYearIt(year: number, monthIndex: number): string {
  const monthName = MONTH_NAMES_IT[((monthIndex % 12) + 12) % 12];
  return `${monthName} ${year}`;
}

export function formatFullDateIt(isoDate: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate;
  const dt = new Date(parts.year, parts.month, parts.day);
  const weekday = WEEKDAY_FULL_IT[dt.getDay()];
  const month = MONTH_NAMES_IT[parts.month];
  return `${weekday} ${parts.day} ${month} ${parts.year}`;
}

/**
 * Generates a Monday-first calendar grid (35 or 42 cells) for a given year & 0-indexed month.
 */
export function buildMonthGrid(year: number, monthIndex: number, todayIso = getLocalIsoDate()): CalendarGridCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const dt = new Date(year, monthIndex, 1 - startOffset + i);
    const isoDate = getLocalIsoDate(dt);
    cells.push({
      isoDate,
      dayOfMonth: dt.getDate(),
      inCurrentMonth: dt.getMonth() === monthIndex && dt.getFullYear() === year,
      isToday: isoDate === todayIso,
    });
  }
  return cells;
}

function toCompactYmd(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function nextIsoDate(isoDate: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate;
  const dt = new Date(parts.year, parts.month, parts.day + 1);
  return getLocalIsoDate(dt);
}

export function buildCalendarEventTitle(entry: CalendarWorkoutEntry): string {
  return `Workout · Seduta ${entry.day.sessionCode} (S${entry.weekNumber}·G${entry.day.dayNumber})`;
}

export function buildCalendarEventDescription(entry: CalendarWorkoutEntry): string {
  const { day, cycleTitle, weekNumber, bodyweightKg } = entry;
  const stats = getDayStats(day);

  const lines: string[] = [
    `${cycleTitle} · Sett. ${weekNumber} G${day.dayNumber} (${day.sessionCode})`,
    `${day.title}`,
    `Stato: ${getDayStatusLabel(day.status)} · Semaforo LCA: ${day.lcaStatus}`,
    `Serie completate: ${stats.completedSets}/${stats.totalSets}${stats.totalVolumeKg > 0 ? ` · Volume: ${stats.totalVolumeKg} kg` : ''}${bodyweightKg !== null ? ` · Peso: ${formatDecimalIt(bodyweightKg)} kg` : ''}`,
  ];

  if (day.sessionNote.trim()) {
    lines.push(`Nota seduta: ${day.sessionNote.trim()}`);
  }

  const exerciseSummaries: string[] = [];
  for (const ex of day.exercises) {
    const completed = ex.sets.filter((s) => s.completed);
    if (completed.length === 0) continue;
    const setText = completed
      .map((s) => {
        if (ex.loadType === 'bodyweight') {
          return `${s.reps ?? '-'}r`;
        }
        return `${s.kg !== null ? formatDecimalIt(s.kg) : '-'}kg×${s.reps ?? '-'}`;
      })
      .join(', ');
    exerciseSummaries.push(`• ${ex.name}: ${setText}`);
  }

  if (exerciseSummaries.length > 0) {
    lines.push('', 'Esercizi:', ...exerciseSummaries);
  }

  return lines.join('\n');
}

/**
 * Builds a pre-filled Google Calendar Web URL to add a single workout as an all-day event.
 */
export function buildGoogleCalendarUrl(entry: CalendarWorkoutEntry): string | null {
  if (!isValidIsoDate(entry.day.date)) return null;
  const start = toCompactYmd(entry.day.date);
  const end = toCompactYmd(nextIsoDate(entry.day.date));
  const title = buildCalendarEventTitle(entry);
  const details = buildCalendarEventDescription(entry);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${start}/${end}`,
    details,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsUtcStamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Generates an RFC 5545 .ics calendar string for one or more dated workout entries.
 */
export function buildIcsCalendar(entries: CalendarWorkoutEntry[]): string {
  const stamp = formatIcsUtcStamp();
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Workout PWA//Calendario Sedute//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Workout',
  ];

  for (const entry of entries) {
    if (!isValidIsoDate(entry.day.date)) continue;
    const start = toCompactYmd(entry.day.date);
    const end = toCompactYmd(nextIsoDate(entry.day.date));
    const safeCycle = entry.cycleId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const uid = `workout-${safeCycle}-w${entry.weekNumber}-d${entry.day.dayNumber}@workout-pwa`;
    const summary = escapeIcsText(buildCalendarEventTitle(entry));
    const description = escapeIcsText(buildCalendarEventDescription(entry));

    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${description}`,
      'STATUS:CONFIRMED',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function downloadIcsFile(entries: CalendarWorkoutEntry[], filename: string): boolean {
  const dated = entries.filter((e) => isValidIsoDate(e.day.date));
  if (dated.length === 0) return false;
  const content = buildIcsCalendar(dated);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}
