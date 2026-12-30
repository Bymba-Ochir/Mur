import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const files = ['app', 'components'].flatMap(root =>
  readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(file => /\.(tsx|css)$/.test(file)).map(file => join(root, file)));

it('no page gives the shared button its own corner radius', () => {
  const wrong = files.flatMap(file => [...readFileSync(file, 'utf8').matchAll(/([^{}]*\.btn-base[^{}]*)\{([^{}]*)\}/g)]
    // The tick box drawn inside a filter button is not the button's own corner.
    .filter(([, selector, body]) => !/::before\s*$/.test(selector) && /border-radius:/.test(body) && !/border-radius: ?var\(--r-sm\)/.test(body))
    .map(([, selector]) => `${file}: ${selector.trim()}`));
  expect(wrong).toEqual([]);
});

it('the buttons on the error and not-found pages use the same corner', () => {
  const css = readFileSync('app/recovery.module.css', 'utf8');
  expect(css.match(/\.panel \.action \{[^}]*\}/)?.[0]).toContain('border-radius: var(--r-sm, 10px)');
});

it('only fields have an outline: no button kind draws one of its own', () => {
  const css = readFileSync('components/ui/Button.module.css', 'utf8');
  expect(css).toContain('border:1px solid var(--btn-edge,transparent)');
  expect(css).not.toContain('--field-border');
});

it('the four lists share one filter', () => {
  for (const file of ['app/listings/ListingsPage.tsx', 'app/adoptions/AdoptionsPage.tsx', 'app/sitting/SittingPage.tsx', 'components/VetClinicList.tsx']) {
    const page = readFileSync(file, 'utf8');
    expect(page, file).toContain('<FilterBar title=');
    expect(page, file).not.toMatch(/<select|filter-grid|\.filters-panel ?\{/);
  }
});
