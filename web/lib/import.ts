// ZIP с кодом: распаковываем в браузере, раскладываем по папкам и отправляем в репозиторий одной версией.
import { api, ApiError } from './api';
import { readZip, type Entry } from './zip';
export type Plan = { name: string; files: { path: string; e: Entry }[]; size: number; skipped: number; secrets: string[] };
const JUNK = /(^|\/)(__MACOSX|\.git|node_modules|Pods|DerivedData|\.build|\.next|xcuserdata|\.idea|\.vscode)(\/|$)|(^|\/)(\.DS_Store|Thumbs\.db|\._[^/]*)$|^\.github\/workflows\//i;
const SECRET = /(^|\/)(\.env(\.(?!example|sample|template)[^/]*)?|[^/]*\.(p12|p8|pem|key|mobileprovision|cer|keystore|jks))$/i;
const ROOT = /^([^/]+\.xcodeproj\/|(project\.yml|package\.json|index\.html|Package\.swift|Podfile|README(\.md)?)$)/i;
const MB = 1048576;

export async function readPlan(file: File): Promise<Plan> {
  if (!/\.zip$/i.test(file.name)) throw new Error('Нужен файл .zip. Архивы RAR и 7z сначала перепакуйте в ZIP.');
  const all = (await readZip(file)).filter(e => !e.dir), secrets: string[] = []; let skipped = 0;
  let files = all.flatMap(e => { const path = e.name.normalize('NFC').replace(/\\/g, '/').replace(/^(\.?\/)+/, ''); return [{ path, e }]; });
  // Архив часто хранит всё в одной общей папке. Убираем её, если проект начинается внутри
  for (let i = 0; i < 3; i++) {
    const useful = files.filter(f => !JUNK.test(f.path)), dir = useful[0]?.path.split('/')[0] + '/';
    if (!useful.length || !useful.every(f => f.path.startsWith(dir)) || /\.(xcodeproj|xcassets)\/$/i.test(dir) || !useful.some(f => ROOT.test(f.path.slice(dir.length)))) break;
    files = useful.map(f => ({ ...f, path: f.path.slice(dir.length) }));
  }
  files = files.filter(f => {
    if (!f.path || f.path.split('/').some(x => !x || x === '.' || x === '..')) { skipped++; return false; }
    if (JUNK.test(f.path)) { skipped++; return false; }
    if (SECRET.test(f.path)) { secrets.push(f.path); return false; }
    return true;
  });
  const size = files.reduce((a, f) => a + f.e.size, 0), big = files.find(f => f.e.size > 20 * MB);
  if (!files.length) throw new Error('В архиве нет подходящих файлов.');
  if (files.length > 1500) throw new Error(`В архиве ${files.length} файлов, а можно до 1500. Уберите лишние папки и упакуйте снова.`);
  if (big) throw new Error(`Файл ${big.path} больше 20 МБ. Уберите его из архива.`);
  if (size > 80 * MB) throw new Error('Архив слишком большой: после распаковки можно до 80 МБ.');
  return { name: file.name, files, size, skipped, secrets };
}
const asText = (b: Uint8Array) => { if (b.length > 5e5) return null; try { const t = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b); return t.includes('\0') ? null : t; } catch { return null; } };
const asB64 = (b: Uint8Array<ArrayBuffer>) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1] ?? ''); r.onerror = no; r.readAsDataURL(new Blob([b])); });
const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms));

export async function sendPlan(repo: string, p: Plan, tell: (part: number) => void) {
  type Out = { path: string; text?: string; sha?: string };
  const out: Out[] = [], heavy: { path: string; data: Uint8Array<ArrayBuffer> }[] = [];
  for (const f of p.files) { const data = await f.e.data(), text = asText(data); if (text === null) heavy.push({ path: f.path, data }); else out.push({ path: f.path, text }); }
  // GitHub принимает не больше 80 таких файлов в минуту
  const gap = heavy.length > 60 ? 800 : 0;
  for (const [i, f] of heavy.entries()) {
    tell(i / (heavy.length + 2));
    const t = Date.now(), body = `{"encoding":"base64","content":"${await asB64(f.data)}"}`;
    for (let n = 0; ; n++) {
      const r = await fetch(`/api/code/blob?repo=${encodeURIComponent(repo)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body }).catch(() => null), d = await r?.json().catch(() => null);
      if (r?.ok && d?.sha) { out.push({ path: f.path, sha: d.sha }); break; }
      if (n >= 2 || (r && r.status !== 429 && r.status < 500)) throw new ApiError(d?.error ?? 'Связь оборвалась. Загрузите архив ещё раз.', r?.status ?? 0);
      await wait(r?.status === 429 ? 30000 : 1500);
    }
    const left = gap - (Date.now() - t); if (left > 0) await wait(left);
  }
  // Текст отправляем пачками до 1 МБ
  const packs: Out[][] = [[]]; let sum = 0;
  for (const f of out) { const n = f.text?.length ?? 60; if (packs[packs.length - 1].length && (sum + n > MB || packs[packs.length - 1].length >= 300)) { packs.push([]); sum = 0; } packs[packs.length - 1].push(f); sum += n; }
  let at: { head?: string; tree?: string } = {};
  for (const [i, files] of packs.entries()) { tell((heavy.length + (i + 1) / packs.length) / (heavy.length + 2)); at = await api('/code/import', { repo, files, ...at, last: i === packs.length - 1, name: p.name }); }
  tell(1);
}
