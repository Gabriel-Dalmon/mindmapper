import { readFileSync, writeFileSync } from 'node:fs';
import { Stop } from './files.ts';
import { run } from './index.ts';

const WHY: Record<string, string> = { ENOENT: 'is not there', EISDIR: 'is a folder', EACCES: 'may not be opened' };
const trying = <T>(name: string, fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    const { code = '', message } = e as NodeJS.ErrnoException;
    throw new Stop(`${name} ${WHY[code] ?? `cannot be used: ${message}`}.`);
  }
};
// a pipe that closes early, as to `head`, is no failure
process.stdout.on('error', (e: NodeJS.ErrnoException) => process.exit(e.code === 'EPIPE' ? 0 : 1));
process.exitCode = run(
  process.argv.slice(2),
  {
    read: (name) => trying(name, () => readFileSync(name === '-' ? 0 : name, 'utf8')),
    // what is piped in comes out again changed
    write: (name, text) =>
      name === '-' ? void process.stdout.write(text) : trying(name, () => writeFileSync(name, text)),
    print: (text) => console.log(text),
    tell: (text) => (process.argv.includes('-') ? console.error(text) : console.log(text)),
  },
  (text) => console.error(text),
);
