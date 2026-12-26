// Reads the directory's opening hours. Anything it cannot read in full stays
// unknown, so a card never claims a clinic is open on a guess.
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_GROUPS: Record<string, number[]> = { daily: [0, 1, 2, 3, 4, 5, 6], weekdays: [0, 1, 2, 3, 4], weekends: [5, 6] };
const DAY_MINUTES = 1440;
/** Mongolia keeps UTC+8 all year, wherever the visitor's own clock is set. */
const MONGOLIA_OFFSET = 8 * 60;
// Minute 0 of the epoch was a Thursday.
const EPOCH_DAY = 3;

interface Shift { opens: number; closes: number; }
/** Monday first; null means closed that day. */
export type WeekHours = (Shift | null)[];
export type ClinicOpening =
  | { state: 'open'; closes: string }
  | { state: 'closed'; opens: string; inDays: number; day: number };

function parseDays(text: string, taken: Set<number>): number[] | null {
  if (text.toLowerCase() === 'other days') return DAY_GROUPS.daily.filter((day) => !taken.has(day));
  const days: number[] = [];
  for (const part of text.split(/\s*,\s*/)) {
    const group = DAY_GROUPS[part.toLowerCase()];
    if (group) { days.push(...group); continue; }
    const [from, to = from, extra] = part.split('–').map((name) => DAYS.indexOf(name));
    if (extra !== undefined || from < 0 || to < from) return null;
    for (let day = from; day <= to; day++) days.push(day);
  }
  return days;
}

/** Accepts the `hoursEn` wording, for example "Mon–Fri 09:00–18:00, Sat 10:00–16:00, Sun closed". */
export function parseClinicHours(text: string | undefined): WeekHours | null {
  if (!text) return null;
  const week: WeekHours = Array(7).fill(null);
  const taken = new Set<number>();
  const entry = /\s*([A-Za-z][A-Za-z–, ]*?)\s+(?:(\d{2}):(\d{2})–(\d{2}):(\d{2})|closed)\s*(?:[,;]|$)/y;
  while (entry.lastIndex < text.length) {
    const match = entry.exec(text);
    const days = match && parseDays(match[1], taken);
    if (!match || !days?.length || days.some((day) => taken.has(day))) return null;
    let shift: Shift | null = null;
    if (match[2]) {
      shift = { opens: Number(match[2]) * 60 + Number(match[3]), closes: Number(match[4]) * 60 + Number(match[5]) };
      if (shift.closes <= shift.opens || shift.closes > DAY_MINUTES) return null;
    }
    for (const day of days) { week[day] = shift; taken.add(day); }
  }
  return week.some(Boolean) ? week : null;
}

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** `epochMinute` is Date.now() / 60000, rounded down. */
export function clinicOpening(hours: string | undefined, epochMinute: number): ClinicOpening | null {
  const week = parseClinicHours(hours);
  if (!week) return null;
  const local = epochMinute + MONGOLIA_OFFSET;
  const minute = local % DAY_MINUTES;
  const today = (Math.floor(local / DAY_MINUTES) + EPOCH_DAY) % 7;
  const shift = week[today];
  if (shift && minute >= shift.opens && minute < shift.closes) return { state: 'open', closes: clock(shift.closes) };
  for (let inDays = 0; inDays <= 7; inDays++) {
    const day = (today + inDays) % 7, next = week[day];
    if (next && (inDays > 0 || minute < next.opens)) return { state: 'closed', opens: clock(next.opens), inDays, day };
  }
  return null;
}
