import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const files = ['app', 'components'].flatMap(root =>
  readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(file => /\.(tsx|css)$/.test(file)).map(file => join(root, file)));

it('no page gives the shared button its own corner radius', () => {
  const wrong = files.flatMap(file => [...readFileSync(file, 'utf8').matchAll(/([^{}]*\.btn-base[^{}]*)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /border-radius:/.test(body) && !/border-radius: ?var\(--r-md\)/.test(body))
    .map(([, selector]) => `${file}: ${selector.trim()}`));
  expect(wrong).toEqual([]);
});

it('the buttons on the error and not-found pages use the same corner', () => {
  const css = readFileSync('app/recovery.module.css', 'utf8');
  expect(css.match(/\.panel \.action \{[^}]*\}/)?.[0]).toContain('border-radius: var(--r-md, 16px)');
});
