// Reading dates the way people write them.

export interface When {
  /** Only comparable within one scale: 'date', 'time', or the word before a number, as in "Day 12". */
  scale: string;
  at: number;
  /** For dates. */
  year?: number;
  month?: number;
}
const bare = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f.]/g, '')
    .toLowerCase();
const locale = () => (typeof navigator === 'undefined' ? 'en' : navigator.language) || 'en';
/** Month names in English and in the browser's language, long and short. */
const MONTHS = new Map<string, number>();
for (const lang of ['en', locale()])
  for (const month of ['long', 'short'] as const)
    for (let m = 0; m < 12; m++)
      MONTHS.set(
        bare(
          new Intl.DateTimeFormat(lang, { month, day: 'numeric' })
            .formatToParts(new Date(2024, m, 1))
            .find((p) => p.type === 'month')!.value,
        ),
        m,
      );
MONTHS.set('sept', 8);

function date(year: number, month?: number, day?: number, minutes = 0): When | null {
  if ((month !== undefined && (month < 0 || month > 11)) || (day !== undefined && (day < 1 || day > 31))) return null;
  const d = new Date(0);
  d.setUTCFullYear(year, month ?? 0, day ?? 1);
  if (month !== undefined && d.getUTCMonth() !== month) return null; // 31 June
  return { scale: 'date', at: d.getTime() + minutes * 6e4, year, ...(month === undefined ? {} : { month }) };
}
/** Null for what is no point in time. A day without a year is in the year `now`. */
export function whenOf(text: string, now = new Date().getFullYear()): When | null {
  const t = bare(text.trim())
    .replace(/,/g, ' ')
    .replace(/\b(\d{1,2})(st|nd|rd|th|er)\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  let m = text.trim().match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?)?$/);
  if (m) return date(+m[1], +m[2] - 1, m[3] ? +m[3] : undefined, m[4] ? +m[4] * 60 + +m[5] : 0);
  if ((m = text.trim().match(/^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/))) {
    const [a, b] = [+m[1], +m[3]],
      monthFirst = b > 12 || (a <= 12 && locale() === 'en-US');
    return monthFirst ? date(+m[4], a - 1, b) : date(+m[4], b - 1, a);
  }
  if (
    (m = t.match(/^(?:(\d{1,2}) )?(\p{L}+)(?: (\d{1,2}))?(?: (\d{3,4}))?$/u)) &&
    MONTHS.has(m[2]) &&
    !(m[1] && m[3])
  ) {
    const day = m[1] ?? m[3];
    if (day || m[4]) return date(m[4] ? +m[4] : now, MONTHS.get(m[2]), day ? +day : undefined);
  }
  if ((m = t.match(/^(\d{1,5}) ?(bce?|ad|ce)$/))) return date(m[2].startsWith('b') ? 1 - +m[1] : +m[1]);
  if (/^[12]\d{3}$/.test(t)) return date(+t);
  if ((m = t.match(/^(\d{1,2}):(\d{2})$/)) && +m[1] < 25 && +m[2] < 60)
    return { scale: 'time', at: +m[1] * 60 + +m[2] };
  if ((m = t.match(/^(\p{L}+) (\d{1,6})$/u))) return { scale: m[1], at: +m[2] };
  return null;
}
