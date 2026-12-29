// What may use what, so that each part can be read, changed and reused on its own.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { expect, test } from 'vitest';

const OURS = '@mindmapper/',
  read = (dir: string) =>
    readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => normalize(join(dir, f))),
  packages = readdirSync('packages', { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name),
  files = [...read('src'), ...packages.flatMap((p) => read(`packages/${p}/src`))],
  /** What a file imports, types apart, as it is written there. */
  wants = new Map(
    files.map((f) => [
      f,
      [...readFileSync(f, 'utf8').matchAll(/^(?:import|export) (?!type\b)[^;]*?from '([^']+)'/gm)].map((m) => m[1]),
    ]),
  ),
  uses = new Map(
    [...wants].map(([f, all]) => [
      f,
      all.flatMap((to) => {
        if (to.startsWith(OURS)) return [`packages/${to.slice(OURS.length)}/src/index.ts`];
        const at = normalize(join(dirname(f), to));
        return to.startsWith('.') ? files.filter((x) => x === at || x === at + '.ts' || x === at + '.tsx') : [];
      }),
    ]),
  );
test('the core knows nothing of the screen', () => {
  const out = [...uses].filter(([f]) => f.startsWith('src/core')).flatMap(([f, to]) => to.map((t) => [f, t]));
  expect(out.filter(([, t]) => !/^(src\/core|packages)\//.test(t))).toEqual([]);
  expect(out.length).toBeGreaterThan(50);
});
test('a package uses only what it says it does, and never the app', () => {
  for (const p of packages) {
    const { dependencies = {} } = JSON.parse(readFileSync(`packages/${p}/package.json`, 'utf8')) as {
        dependencies?: Record<string, string>;
      },
      mine = [...wants].filter(([f]) => f.startsWith(`packages/${p}/`)).flatMap(([, to]) => to);
    expect(mine.length, p).toBeGreaterThan(2);
    expect(
      mine.filter(
        (to) =>
          !/^\.\/[\w-]+\.ts$/.test(to) && !Object.hasOwn(dependencies, to) && !(p === 'cli' && to.startsWith('node:')),
      ),
      p,
    ).toEqual([]);
  }
});
test('nothing needs itself', () => {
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
