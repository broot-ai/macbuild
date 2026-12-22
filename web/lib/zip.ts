// Чтение и запись ZIP прямо в браузере, без отправки файлов на сервер.
export type Entry = { name: string; size: number; packed: number; dir: boolean; data: () => Promise<Uint8Array<ArrayBuffer>> };
const MAX = 400 * 1024 * 1024;

export async function inflate(bytes: BlobPart, format: 'deflate-raw' | 'deflate' = 'deflate-raw') {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

export async function readZip(file: Blob): Promise<Entry[]> {
  const tailSize = Math.min(file.size, 65557), tail = new DataView(await file.slice(file.size - tailSize).arrayBuffer());
  let e = tailSize - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Это не ZIP-архив, или файл повреждён.');
  const count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), start = tail.getUint32(e + 16, true);
  if (start === 0xffffffff || count === 0xffff) throw new Error('Архив слишком большой: формат ZIP64 не поддерживается.');
  const buf = await file.slice(start, start + size).arrayBuffer(), v = new DataView(buf), out: Entry[] = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.byteLength || v.getUint32(p, true) !== 0x02014b50) throw new Error('Архив повреждён.');
    const method = v.getUint16(p + 10, true), packed = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
    out.push({
      name, size: full, packed, dir: name.endsWith('/'),
      data: async () => {
        if (full > MAX) throw new Error(`Файл ${name} слишком большой для просмотра.`);
        const h = new DataView(await file.slice(at, at + 30).arrayBuffer());
        const from = at + 30 + h.getUint16(26, true) + h.getUint16(28, true), part = await file.slice(from, from + packed).arrayBuffer();
        if (method === 0) return new Uint8Array(part);
        if (method === 8) return inflate(part);
        throw new Error(`Файл ${name} сжат способом, который браузер не умеет читать.`);
      },
    });
    p += 46 + nl + xl + cl;
  }
  return out;
}

const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b: Uint8Array) => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

export async function makeZip(files: { name: string; data: Blob | Uint8Array<ArrayBuffer> | string }[]) {
  const parts: BlobPart[] = [], central: BlobPart[] = [];
  let at = 0, dirSize = 0;
  for (const f of files) {
    const data = new Uint8Array(await new Blob([f.data as BlobPart]).arrayBuffer()), name = new TextEncoder().encode(f.name), sum = crc(data);
    const head = new DataView(new ArrayBuffer(30)), dir = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x800, true); head.setUint16(12, 0x21, true);
    head.setUint32(14, sum, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true); head.setUint16(26, name.length, true);
    dir.setUint32(0, 0x02014b50, true); dir.setUint16(4, 20, true); dir.setUint16(6, 20, true); dir.setUint16(8, 0x800, true); dir.setUint16(14, 0x21, true);
    dir.setUint32(16, sum, true); dir.setUint32(20, data.length, true); dir.setUint32(24, data.length, true); dir.setUint16(28, name.length, true); dir.setUint32(42, at, true);
    parts.push(head.buffer, name, data); central.push(dir.buffer, name);
    at += 30 + name.length + data.length; dirSize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, dirSize, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}
