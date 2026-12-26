import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { AREA_NAMES_EN, areaName } from '../../lib/areaNames';
import { CLINIC_AREAS, searchClinics } from '../../lib/clinicService';
import { DISTRICTS } from '../../lib/districts';

it('every district and clinic area has a Latin name in English only', () => {
  for (const area of [...DISTRICTS, ...CLINIC_AREAS]) {
    expect(areaName(area, 'en'), area).toMatch(/^[A-Z][a-z]+(-[A-Z][a-z]+)?$/);
    expect(areaName(area, 'mn')).toBe(area);
  }
  expect(new Set(Object.values(AREA_NAMES_EN)).size).toBe(Object.keys(AREA_NAMES_EN).length);
});

it('finds clinics by the Latin district name', () => {
  expect(searchClinics({ query: 'khan-uul' }).map(clinic => clinic.id)).toEqual(expect.arrayContaining(searchClinics({ district: 'Хан-Уул' }).map(clinic => clinic.id)));
});

it('an option that shows a translated area keeps the Mongolian value', () => {
  const options = ['app', 'components'].flatMap(root => readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter(file => file.endsWith('.tsx'))
    .flatMap(file => readFileSync(join(root, file), 'utf8').match(/<option[^>]*>\{[^<]*areaName\([^<]*<\/option>/g) ?? []));
  expect(options.length).toBeGreaterThanOrEqual(10);
  for (const option of options) {
    const shown = option.match(/areaName\((\w+), lang\)/)?.[1];
    expect(option).toContain(`value={${shown}}`);
  }
});
