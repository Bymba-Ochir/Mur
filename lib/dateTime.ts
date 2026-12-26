export interface DateTimeInputValue {
  date: string;
  time: string;
}

export const EMPTY_DATE_TIME: DateTimeInputValue = { date: '', time: '' };

/** Interpret the two native inputs in the user's device time zone. */
export function parseDateTimeInput({ date, time }: DateTimeInputValue): Date | null {
  if (!date && !time) return null;
  return new Date(`${date}T${time}`);
}

export function dateTimeInputFromIso(value: string | null): DateTimeInputValue {
  if (!value) return EMPTY_DATE_TIME;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return EMPTY_DATE_TIME;
  const twoDigits = (part: number) => String(part).padStart(2, '0');
  return {
    date: `${String(date.getFullYear()).padStart(4, '0')}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`,
    time: `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`,
  };
}

/** The device's own date and time, a number of minutes before now. */
export function dateTimeInputMinutesAgo(minutes: number): DateTimeInputValue {
  return dateTimeInputFromIso(new Date(Date.now() - minutes * 60_000).toISOString());
}

export function dateTimeFormat(lang: 'mn' | 'en') {
  const formatter = new Intl.DateTimeFormat(lang === 'mn' ? 'en-GB' : 'en', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  if (lang === 'en') return formatter;

  // Numeric Mongolian dates stay consistent even when the browser lacks mn-MN.
  return {
    format(date: Date) {
      const parts = Object.fromEntries(formatter.formatToParts(date).map(part => [part.type, part.value]));
      return `${parts.year}.${parts.month}.${parts.day} ${parts.hour}:${parts.minute}`;
    },
  };
}

/** «2026 оны 12-р сарын 26». Written here because many browsers have no Mongolian month names and show «2026 M12 26».
 * The invisible joiner and spaces keep «12-р сарын 26» on one line. */
export function formatDate(value: string | Date, lang: 'mn' | 'en', { time = false, year = true } = {}) {
  const date = new Date(value);
  if (lang === 'en') return new Intl.DateTimeFormat('en-US', { year: year ? 'numeric' : undefined, month: 'short', day: 'numeric', ...(time && { hour: 'numeric', minute: '2-digit' }) }).format(date);
  if (!Number.isFinite(date.getTime())) return '';
  return `${year ? `${date.getFullYear()} оны ` : ''}${date.getMonth() + 1}-\u2060р\u00a0сарын\u00a0${date.getDate()}${time ? ` ${formatTime(date, lang)}` : ''}`;
}

export function formatTime(value: string | Date, lang: 'mn' | 'en') {
  const date = new Date(value);
  if (lang === 'en') return new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit' }).format(date);
  return [date.getHours(), date.getMinutes()].map(part => String(part).padStart(2, '0')).join(':');
}
