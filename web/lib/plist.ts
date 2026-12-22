export type Plist = string | number | boolean | null | Date | Uint8Array | Plist[] | { [k: string]: Plist };
export type Dict = { [k: string]: Plist };

function binary(b: Uint8Array): Plist {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), t = b.length - 32;
  const int = (at: number, n: number) => { let x = 0; for (let i = 0; i < n; i++) x = x * 256 + b[at + i]; return x; };
  const os = b[t + 6], rs = b[t + 7], count = int(t + 8, 8), top = int(t + 16, 8), table = int(t + 24, 8);
  if (!os || !rs || count > 1e6 || table + count * os > b.length) throw new Error('Повреждённый plist.');
  const read = (ref: number, depth: number): Plist => {
    if (depth > 60 || ref >= count) throw new Error('Повреждённый plist.');
    let p = int(table + ref * os, os);
    const kind = b[p] >> 4; let n = b[p] & 15; p++;
    if (kind === 0) return n === 8 ? false : n === 9 ? true : null;
    if (kind === 1) { const w = 1 << n; return w === 8 ? Number(v.getBigInt64(p)) : w > 8 ? Number(v.getBigInt64(p + w - 8)) : int(p, w); }
    if (kind === 2) return n === 2 ? v.getFloat32(p) : v.getFloat64(p);
    if (kind === 3) return new Date(Date.UTC(2001, 0, 1) + v.getFloat64(p) * 1000);
    if (kind === 8) return int(p, n + 1);
    if (n === 15) { const w = 1 << (b[p] & 15); n = int(p + 1, w); p += 1 + w; }
    if (n > b.length) throw new Error('Повреждённый plist.');
    if (kind === 4) return b.slice(p, p + n);
    if (kind === 5 || kind === 7) return new TextDecoder().decode(b.subarray(p, p + n));
    if (kind === 6) return new TextDecoder('utf-16be').decode(b.subarray(p, p + n * 2));
    if (kind === 10 || kind === 12) return Array.from({ length: n }, (_, i) => read(int(p + i * rs, rs), depth + 1));
    if (kind === 13) return Object.fromEntries(Array.from({ length: n }, (_, i) => [String(read(int(p + i * rs, rs), depth + 1)), read(int(p + (n + i) * rs, rs), depth + 1)]));
    throw new Error('Повреждённый plist.');
  };
  return read(top, 0);
}
function xml(text: string): Plist {
  const doc = new DOMParser().parseFromString(text.replace(/<!DOCTYPE[^>]*>/, ''), 'application/xml');
  if (doc.querySelector('parsererror') || doc.documentElement.nodeName !== 'plist') throw new Error('Это не plist: проверьте закрывающие теги.');
  const read = (e: Element): Plist => {
    const s = e.textContent ?? '';
    switch (e.nodeName) {
      case 'dict': { const out: Dict = {}, c = [...e.children]; for (let i = 0; i + 1 < c.length; i += 2) out[c[i].textContent ?? ''] = read(c[i + 1]); return out; }
      case 'array': return [...e.children].map(read);
      case 'true': return true;
      case 'false': return false;
      case 'integer': case 'real': return Number(s);
      case 'date': return new Date(s);
      case 'data': return Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0));
      default: return s;
    }
  };
  const root = doc.documentElement.firstElementChild;
  if (!root) throw new Error('Plist пустой.');
  return read(root);
}
export function parsePlist(b: Uint8Array): Plist {
  return new TextDecoder().decode(b.subarray(0, 8)) === 'bplist00' ? binary(b) : xml(new TextDecoder().decode(b).replace(/^\uFEFF/, '').trim());
}
export const isDict = (x: Plist | undefined): x is Dict => !!x && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Date) && !(x instanceof Uint8Array);
export const plain = (x: Plist): unknown => x instanceof Uint8Array ? `<данные, ${x.length} байт>` : x instanceof Date ? x.toISOString() : Array.isArray(x) ? x.map(plain) : isDict(x) ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plain(v)])) : x;
