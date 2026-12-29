// What may use what, so that each part can be read and changed on its own.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { expect, test } from 'vitest';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => normalize(join('src', f))),
  uses = new Map(
    files.map((f) => {
      const found = readFileSync(f, 'utf8').matchAll(/^(?:import|export) (?!type\b)[^;]*?from '(\.[^']+)'/gm);
      return [
        f,
        [...found].flatMap(([, to]) => {
          const at = normalize(join(dirname(f), to));
          return files.filter((x) => x === at + '.ts' || x === at + '.tsx');
        }),
      ];
    }),
  );
test('the core knows nothing of the screen', () => {
  const out = [...uses].filter(([f]) => f.startsWith('src/core')).flatMap(([f, to]) => to.map((t) => [f, t]));
  expect(out.filter(([, t]) => !t.startsWith('src/core'))).toEqual([]);
  expect(out.length).toBeGreaterThan(100);
});
test('no part of the core needs itself', () => {
  const circles: string[] = [],
    done = new Set<string>();
  const visit = (f: string, path: string[]) => {
    if (path.includes(f)) circles.push([...path.slice(path.indexOf(f)), f].join(' > '));
    if (done.has(f)) return;
    done.add(f);
    for (const to of uses.get(f)!) visit(to, [...path, f]);
  };
  for (const f of files) visit(f, []);
  expect(circles).toEqual([]);
});
