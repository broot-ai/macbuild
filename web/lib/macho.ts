import { parsePlist, type Plist } from './plist';
export type Slice = { arch: string; platform: string; minOS: string; sdk: string; encrypted: boolean; signed: 'none' | 'adhoc' | 'cert'; team: string; entitlements: Plist | null };
const ver = (n: number) => `${n >>> 16}.${(n >>> 8) & 255}${n & 255 ? '.' + (n & 255) : ''}`;
const PLATFORM: Record<number, string> = { 1: 'macOS', 2: 'iOS', 3: 'tvOS', 4: 'watchOS', 6: 'Mac Catalyst', 7: 'iOS Simulator', 8: 'tvOS Simulator', 11: 'visionOS' };

function signature(b: Uint8Array, at: number, s: Slice) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (at + 12 > b.length || v.getUint32(at) !== 0xfade0cc0) return;
  let adhoc = false, cms = false;
  for (let i = 0; i < Math.min(v.getUint32(at + 8), 32); i++) {
    const type = v.getUint32(at + 12 + i * 8), p = at + v.getUint32(at + 16 + i * 8);
    const magic = v.getUint32(p), len = v.getUint32(p + 4);
    if (magic === 0xfade0c02 && type === 0) {
      adhoc = !!(v.getUint32(p + 12) & 2);
      const teamAt = v.getUint32(p + 8) >= 0x20200 ? v.getUint32(p + 48) : 0;
      if (teamAt) { let e = p + teamAt; while (e < p + len && b[e]) e++; s.team = new TextDecoder().decode(b.subarray(p + teamAt, e)); }
    }
    if (magic === 0xfade7171) { try { s.entitlements = parsePlist(b.subarray(p + 8, p + len)); } catch {} }
    if (magic === 0xfade0b01 && len > 8) cms = true;
  }
  s.signed = cms && !adhoc ? 'cert' : 'adhoc';
}
function slice(b: Uint8Array): Slice {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), magic = v.getUint32(0, true);
  if (magic !== 0xfeedfacf && magic !== 0xfeedface) throw new Error('Исполняемый файл не в формате Mach-O.');
  const cpu = v.getUint32(4, true), sub = v.getUint32(8, true) & 0xffffff;
  const s: Slice = { arch: cpu === 0x100000c ? (sub === 2 ? 'arm64e' : 'arm64') : cpu === 0x1000007 ? 'x86_64' : cpu === 12 ? 'armv7' : `cpu ${cpu}`, platform: '', minOS: '', sdk: '', encrypted: false, signed: 'none', team: '', entitlements: null };
  let p = magic === 0xfeedfacf ? 32 : 28;
  for (let i = v.getUint32(16, true); i-- && p + 8 <= b.length;) {
    const cmd = v.getUint32(p, true), size = v.getUint32(p + 4, true);
    if (size < 8) break;
    if (cmd === 0x32) { s.platform = PLATFORM[v.getUint32(p + 8, true)] ?? 'неизвестно'; s.minOS = ver(v.getUint32(p + 12, true)); s.sdk = ver(v.getUint32(p + 16, true)); }
    if (cmd === 0x25) { s.platform = 'iOS'; s.minOS = ver(v.getUint32(p + 8, true)); s.sdk = ver(v.getUint32(p + 12, true)); }
    if (cmd === 0x21 || cmd === 0x2c) s.encrypted = v.getUint32(p + 16, true) !== 0;
    if (cmd === 0x1d) { try { signature(b, v.getUint32(p + 8, true), s); } catch {} }
    p += size;
  }
  return s;
}
export function readMachO(b: Uint8Array): Slice[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 32) throw new Error('Исполняемый файл пустой.');
  if (v.getUint32(0) !== 0xcafebabe) return [slice(b)];
  return Array.from({ length: Math.min(v.getUint32(4), 8) }, (_, i) => { const at = v.getUint32(8 + i * 20 + 8), n = v.getUint32(8 + i * 20 + 12); return slice(b.subarray(at, at + n)); });
}
