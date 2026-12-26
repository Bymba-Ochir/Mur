import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const sources = ['app', 'components'].flatMap((folder) => readdirSync(folder, { recursive: true, encoding: 'utf8' })
  .filter((name) => name.endsWith('.tsx') && !name.endsWith('BottomNav.tsx')) // BottomNav is not used by any page.
  .map((name) => join(folder, name)));

// styled-jsx never reaches a class handed to Link or Icon unless the selector says :global(...).
it('styles for links and icons use :global so that they apply', () => {
  const unreachable = sources.flatMap((path) => {
    const source = readFileSync(path, 'utf8');
    const styles = [...source.matchAll(/<style jsx>\{`([\s\S]*?)`\}<\/style>/g)].map((match) => match[1]).join('\n')
      .replace(/:global\((?:[^()]|\([^()]*\))*\)/g, '');
    const classes = [...source.matchAll(/<(?:Link|Icon)\b[^<>]*?className=(?:"([^"]+)"|\{`([\w-]+))/g)].flatMap((match) => (match[1] ?? match[2]).split(' '));
    return [...new Set(classes)].filter((name) => new RegExp(`\\.${name}(?![\\w-])`).test(styles)).map((name) => `${path} .${name}`);
  });
  expect(unreachable).toEqual([]);
});
