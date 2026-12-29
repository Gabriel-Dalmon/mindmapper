// Measuring text and breaking it into lines, as the map shows it.

const fonts = (family: string) => ({
  t: `700 18px ${family}`,
  l: `700 23px ${family}`,
  k: `500 13px ${family}`,
  n: `400 14px ${family}`,
  f: `500 14px ${family}`,
});
export const FONT = fonts('Figtree, system-ui, sans-serif');
export const ctx = document.createElement('canvas').getContext('2d')!;

const wrapped = new Map<string, string[]>(),
  shortened = new Map<string, string>(); // measuring text is slow on phones, so remember each result
export const forgetText = () => {
  wrapped.clear();
  shortened.clear();
  lengths.clear();
};
/** The theme's font, for measuring text. */
export function setFont(family: string) {
  Object.assign(FONT, fonts(family));
  forgetText();
}
export function wrap(text: string, font: string, max: number) {
  const key = font + max + '|' + text;
  let r = wrapped.get(key);
  if (!r) {
    if (wrapped.size > 5000) wrapped.clear();
    wrapped.set(key, (r = measure(text, font, max)));
  }
  return r;
}
// One line, shortened with an ellipsis when it does not fit.
export function cut(text: string, font: string, max: number) {
  const key = font + max + '|' + text;
  let r = shortened.get(key);
  if (r != null) return r;
  if (shortened.size > 5000) shortened.clear();
  ctx.font = font;
  r = text;
  if (ctx.measureText(text).width > max) {
    let lo = 0,
      hi = Math.min(text.length, 400);
    while (lo < hi) {
      const n = (lo + hi + 1) >> 1;
      if (ctx.measureText(text.slice(0, n).trimEnd() + '…').width <= max) lo = n;
      else hi = n - 1;
    }
    r = text.slice(0, lo).trimEnd() + '…';
  }
  shortened.set(key, r);
  return r;
}
const lengths = new Map<string, number>();
export function widest(lines: string[], font: string) {
  const key = font + lines.join('\n');
  let r = lengths.get(key);
  if (r == null) {
    if (lengths.size > 2000) lengths.clear();
    ctx.font = font;
    lengths.set(key, (r = Math.max(0, ...lines.map((l) => ctx.measureText(l).width))));
  }
  return r;
}
const LINES = 200; // the map shows this much of one text; the card always has all of it
function measure(text: string, font: string, max: number) {
  ctx.font = font;
  const fits = (s: string) => s.length <= 1000 && ctx.measureText(s).width <= max,
    out: string[] = []; // no line is that long, so do not measure it
  for (const para of String(text).split('\n')) {
    let line = '';
    for (let word of para.split(' ')) {
      if (out.length >= LINES) {
        out[LINES - 1] = '…';
        return out.slice(0, LINES);
      }
      const next = line ? line + ' ' + word : word;
      if (fits(next)) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      while (out.length <= LINES && !fits(word) && word.length > 1) {
        let n = 1,
          over = 2; // grow, then halve: a long link or pasted data must never be measured letter by letter
        while (over < word.length && fits(word.slice(0, over))) {
          n = over;
          over *= 2;
        }
        for (over = Math.min(over, word.length); over - n > 1;) {
          const mid = (n + over) >> 1;
          if (fits(word.slice(0, mid))) n = mid;
          else over = mid;
        }
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}
