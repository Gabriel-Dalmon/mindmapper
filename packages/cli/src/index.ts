// The command line: what was typed in, what is printed out, and how it ended.
import { parseArgs } from 'node:util';
import { COMMANDS, type Command } from './commands.ts';
import { Stop, type World } from './files.ts';

export type { World } from './files.ts';

/** As in package.json. */
export const VERSION = '1.1.0';

const optionsOf = (c: Command) =>
  Object.entries(c.options ?? {}).map(([o, about]) => [o.replace('=', ''), o.endsWith('='), about] as const);
function helpOf(name: string, c: Command) {
  const all = optionsOf(c).map(([o, value, about]) => [`  --${o}${value ? ' ...' : ''}`, about]),
    wide = Math.max(0, ...all.map(([o]) => o.length));
  return [
    `mindmapper ${name} ${c.use}`.trimEnd(),
    c.about,
    ...all.map(([o, about]) => `${o.padEnd(wide)}  ${about}`),
  ].join('\n');
}
const help = () =>
  [
    'Works on Mindmapper boards in files, Markdown or JSON.',
    '',
    ...Object.entries(COMMANDS).map(([n, c]) => `  ${`${n} ${c.use}`.padEnd(34)}${c.about}`),
    '',
    'A BLOCK is an id, or a name that only one block has. "-" as a FILE reads what is piped in.',
    '"mindmapper help COMMAND" lists the options of a command, and "mindmapper --version" says which version this is.',
  ].join('\n');

/** Runs one command. Returns 0 when all is well, 1 when nothing was found or something is wrong, 2 for a wrong command. */
export function run(argv: string[], world: World, complain: (text: string) => void): 0 | 1 | 2 {
  const [name = 'help', ...rest] = argv,
    command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (/^(help|--help|-h)$/.test(name)) {
    const about = rest[0] && Object.hasOwn(COMMANDS, rest[0]) ? rest[0] : null;
    world.print(about ? helpOf(about, COMMANDS[about]) : help());
    return 0;
  }
  if (/^(version|--version|-v)$/.test(name)) {
    world.print(`Mindmapper command line ${VERSION}`);
    return 0;
  }
  if (!command) {
    complain(`There is no command "${name}". "mindmapper help" lists them.`);
    return 2;
  }
  let typed;
  try {
    typed = parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        help: { type: 'boolean', short: 'h' },
        ...Object.fromEntries(
          optionsOf(command).map(([o, value]) => [o, { type: value ? 'string' : 'boolean', multiple: true } as const]),
        ),
      },
    });
  } catch (e) {
    complain(`${(e as Error).message}\n\n${helpOf(name, command)}`);
    return 2;
  }
  const values = typed.values as Record<string, unknown>,
    words = typed.positionals,
    many = (o: string) => (values[o] ?? []) as string[];
  if (values.help) {
    world.print(helpOf(name, command));
    return 0;
  }
  if (words.length < command.words[0] || words.length > command.words[1]) {
    complain(helpOf(name, command));
    return 2;
  }
  try {
    const fine = command.run({ words, many, one: (o) => many(o).at(-1), has: (o) => o in values }, world);
    return fine === false ? 1 : 0;
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    complain(e.message);
    return 1;
  }
}
