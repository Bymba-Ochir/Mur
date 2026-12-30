import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sources = ['app', 'components'].flatMap(root => readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter(name => /\.(tsx|css)$/.test(name))
  .map(name => ({ name: join(root, name), css: readFileSync(join(root, name), 'utf8') })));
const outside = (pattern: RegExp, allowed: RegExp) => sources.flatMap(({ name, css }) =>
  [...css.matchAll(pattern)].map(match => match[1].trim()).filter(value => !allowed.test(value)).map(value => `${name}: ${value}`));

describe('one design scale', () => {
  it('uses the shared text sizes', () => {
    // 16px stays written out once, and the touch rule for fields uses !important: phones zoom into smaller fields.
    expect(outside(/font-size: ?([^;}"`]+)/g, /^(var\(--(text-(xs|base|lg|xl|2xl|display)|page-title)(, [\d.]+(px|rem))?\)|0|inherit|16px|var\(--text-lg\) !important)$/)).toEqual([]);
  });
  it('uses three text weights', () => {
    expect(outside(/font-weight: ?([^;}"`]+)/g, /^(400|600|700|inherit)$/)).toEqual([]);
    expect(outside(/font: ?(\d+) /g, /^(400|600|700)$/)).toEqual([]);
  });
  it('uses four corner sizes', () => {
    // 2px belongs to the three thin lines of the menu icon and the small tick box.
    expect(outside(/border-radius: ?([^;}"`]+)/g, /^((0|var\(--r-(sm|md|lg|pill)(, \d+px)?\)) ?)+$|^(50%|inherit|2px)$/)).toEqual([]);
  });
  it('gives every form field a border that can be seen', () => {
    const faint = sources.flatMap(({ name, css }) => [...css.matchAll(/([^{}`]*)\{([^{}]*)\}/g)]
      .filter(([, selector, body]) => /(^|[\s,])(input|select|textarea)(?=[\s,:.[]|$)|\.field(-base)?(?=[\s,]|$)/.test(selector.replace(/\/\*[^]*?\*\//g, '').trim())
        && !/:(hover|focus)|::picker/.test(selector) && /border: ?[\d.]+px solid var\(--(line|border-subtle|border-strong)\)/.test(body))
      .map(([, selector]) => `${name}: ${selector.trim()}`));
    expect(faint).toEqual([]);
  });
});

it('gives section titles one weight', () => {
  const light = sources.flatMap(({ name, css }) => [...css.matchAll(/([^{}`;]*)\{([^{}]*)\}/g)]
    .filter(([, selector, body]) => /(^|[\s,>])h[12]\s*(,|$)/.test(selector.trim()) && /font-weight: ?(400|600)/.test(body))
    .map(([, selector]) => `${name}: ${selector.trim()}`));
  expect(light).toEqual([]);
});

it('keeps the faint grey for icons and edges, not for words', () => {
  const faint = sources.flatMap(({ name, css }) => [...css.matchAll(/\{[^{}]*[ ;{]color: ?var\(--text-tertiary\)[^{}]*\}/g)]
    .filter(([rule]) => rule.includes('font-size')).map(() => name));
  expect(faint).toEqual([]);
});

it('keeps the button purple off words, where dark mode makes it hard to read', () => {
  const pale = sources.flatMap(({ name, css }) => [...css.matchAll(/\{[^{}]*[ ;{]color: ?var\(--primary\)[^{}]*\}/g)]
    .filter(([rule]) => /font-(size|weight)/.test(rule)).map(() => name));
  expect(pale).toEqual([]);
});
