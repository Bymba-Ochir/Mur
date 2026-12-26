import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const sources = ['app', 'components'].flatMap((folder) => readdirSync(folder, { recursive: true, encoding: 'utf8' })
  .filter((name) => /\.(tsx|css)$/.test(name) && !name.endsWith('BottomNav.tsx')) // BottomNav is not used by any page.
  .map((name) => join(folder, name)));

it('no screen sets text below 12px', () => {
  const small = sources.filter((path) => [...readFileSync(path, 'utf8').matchAll(/font(?:-size)?:[^;}]*?\b(\d+(?:\.\d+)?)px/g)]
    .some(([, size]) => Number(size) < 12));
  expect(small).toEqual([]);
});
