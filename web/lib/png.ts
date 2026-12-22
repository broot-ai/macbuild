import { inflate } from './zip';
// Xcode сжимает PNG в свой вариант (CgBI), который браузеры не открывают. Возвращаем обычную картинку.
export async function normalPng(b: Uint8Array<ArrayBuffer>): Promise<Blob> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), chunks: Uint8Array<ArrayBuffer>[] = [];
  let p = 8, apple = false, w = 0, h = 0, type = 0, depth = 0, lace = 0;
  while (p + 12 <= b.length) {
    const n = v.getUint32(p), t = String.fromCharCode(...b.subarray(p + 4, p + 8));
    if (t === 'CgBI') apple = true;
    if (t === 'IHDR') { w = v.getUint32(p + 8); h = v.getUint32(p + 12); depth = b[p + 16]; type = b[p + 17]; lace = b[p + 20]; }
    if (t === 'IDAT') chunks.push(b.slice(p + 8, p + 8 + n));
    p += 12 + n;
  }
  if (!apple) return new Blob([b], { type: 'image/png' });
  if (depth !== 8 || lace || (type !== 6 && type !== 2) || w * h > 4e7) throw new Error('Неизвестный вид PNG.');
  const raw = await inflate(await new Blob(chunks).arrayBuffer()), bpp = type === 6 ? 4 : 3, row = w * bpp, out = new ImageData(w, h);
  let prev = new Uint8Array(row);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], line = raw.slice(y * (row + 1) + 1, (y + 1) * (row + 1));
    for (let x = 0; x < row; x++) {
      const a = x >= bpp ? line[x - bpp] : 0, u = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      let add = 0;
      if (f === 1) add = a; else if (f === 2) add = u; else if (f === 3) add = (a + u) >> 1;
      else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      line[x] += add;
    }
    for (let x = 0; x < w; x++) {
      const i = x * bpp, o = (y * w + x) * 4, al = bpp === 4 ? line[i + 3] : 255, k = al ? 255 / al : 0;
      out.data[o] = line[i + 2] * k; out.data[o + 1] = line[i + 1] * k; out.data[o + 2] = line[i] * k; out.data[o + 3] = al;
    }
    prev = line;
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.putImageData(out, 0, 0);
  return new Promise((ok, no) => c.toBlob(x => (x ? ok(x) : no(new Error('Не удалось прочитать иконку.'))), 'image/png'));
}
