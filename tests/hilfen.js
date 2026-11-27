// Gemeinsame Test-Hilfen.
export function fakeSpeicher() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
    key: i => [...m.keys()][i] ?? null,
    get length() { return m.size; },
  };
}
export const warte = () => new Promise(r => setTimeout(r, 0));
