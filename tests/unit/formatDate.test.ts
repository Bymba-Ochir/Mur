import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { formatDate, formatTime } from '../../lib/dateTime';
import { relativeTime } from '../../lib/relativeTime';

const day = new Date(2024, 11, 5, 9, 4);

it('writes Mongolian dates without asking the browser for month names', () => {
  expect(formatDate(day, 'mn')).toBe('2024 оны 12-\u2060р\u00a0сарын\u00a05');
  expect(formatDate(day, 'mn', { time: true })).toBe('2024 оны 12-\u2060р\u00a0сарын\u00a05 09:04');
  expect(formatDate(day, 'mn', { year: false })).toBe('12-\u2060р\u00a0сарын\u00a05');
  expect(formatTime(day, 'mn')).toBe('09:04');
  expect(relativeTime(day.toISOString(), 'mn')).toBe('2024 оны 12-\u2060р\u00a0сарын\u00a05');
  expect(formatDate(day, 'en')).toBe('Dec 5, 2024');
});

it('no screen leaves a Mongolian date to the browser', () => {
  const files = ['app', 'components', 'lib'].flatMap(root => readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter(file => /\.tsx?$/.test(file)).map(file => join(root, file)));
  expect(files.filter(file => /(DateTimeFormat|toLocaleDateString|toLocaleTimeString)\([^)]*mn-MN/.test(readFileSync(file, 'utf8')))).toEqual([]);
});
