// Puts the command line into dist as one package without dependencies, so that `npm install -g` takes it from where the app is.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rolldown } from 'rolldown';

const from = join('packages', 'cli'),
  { name, version, description, type, engines, bin } = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8')),
  dir = mkdtempSync(join(tmpdir(), 'mindmapper-'));
try {
  // from the sources, so that the packages need not be built first
  const bundle = await rolldown({
    input: join(from, 'src', 'main.ts'),
    platform: 'node',
    resolve: { conditionNames: ['source', 'import', 'node'] },
  });
  await bundle.write({ file: join(dir, 'dist', 'main.js'), format: 'esm' });
  cpSync(join(from, 'bin'), join(dir, 'bin'), { recursive: true });
  cpSync(join(from, 'README.md'), join(dir, 'README.md'));
  const homepage = 'https://gabriel-dalmon.github.io/mindmapper/';
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ name, version, description, homepage, type, engines, bin, files: ['bin', 'dist'] }, null, 2) +
      '\n',
  );
  // npm runs this script, and says where it is itself; its name alone does not start it on Windows
  const [made] = JSON.parse(
    execFileSync(process.execPath, [process.env.npm_execpath, 'pack', '--json'], { cwd: dir, encoding: 'utf8' }),
  );
  mkdirSync('dist', { recursive: true });
  cpSync(join(dir, made.filename), join('dist', 'mindmapper-cli.tgz'));
  console.log(`dist/mindmapper-cli.tgz, version ${version}, ${Math.round(made.size / 1000)} kB`);
} finally {
  rmSync(dir, { recursive: true });
}
