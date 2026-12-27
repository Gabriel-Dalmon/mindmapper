// The little of a browser that the data modules touch. Text is measured as 7 px a letter, so sizes are predictable.
const saved = new (class {
  getItem(k: string) {
    return Object.hasOwn(this, k) ? (this as unknown as Record<string, string>)[k] : null;
  }
  setItem(k: string, v: string) {
    Object.assign(this, { [k]: String(v) });
  }
  removeItem(k: string) {
    delete (this as unknown as Record<string, string>)[k];
  }
})();
const ctx = { font: '', measureText: (t: string) => ({ width: t.length * 7 }) };
Object.defineProperty(globalThis, 'localStorage', { value: saved, configurable: true });
Object.assign(globalThis, {
  document: { createElement: () => ({ getContext: () => ctx }) },
  addEventListener: () => {},
});
