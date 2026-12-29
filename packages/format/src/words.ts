// Text on one line, and names that are the same whatever their capitals.

export const one = (s: unknown) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
export const fieldName = (s: unknown) => one(s).replace(/:/g, '').trim();
/** The same for names that differ only in capitals and the space around them. */
export const low = (s: unknown) =>
  String(s ?? '')
    .trim()
    .toLowerCase();
