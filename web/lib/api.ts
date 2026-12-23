export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }
export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch('/api' + path, body !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined); }
  catch { throw new ApiError('Нет связи с сервисом. Проверьте интернет.', 0); }
  const d = await r.json().catch(() => ({ error: 'Сервис ответил непонятно. Попробуйте ещё раз.' }));
  if (!r.ok) throw new ApiError(d.error, r.status);
  return d;
}
export type Status = 'queued' | 'running' | 'success' | 'failure' | 'cancelled';
export type Sim = { device?: string; time?: string; battery?: string; net?: string; place?: string; dark?: boolean; bigText?: boolean; fast?: boolean; live?: boolean };
export type Step = { tap?: string; type?: string; see?: string; gone?: string; swipe?: 'up' | 'down' | 'left' | 'right'; wait?: number; back?: boolean; shot?: boolean };
export type FlowResult = { ok: boolean; error?: string; shot?: string; end?: boolean };
export type Agent = { id: string; name: string; host: string; mode: 'read' | 'write'; created: number; used: number; calls: number };
export type Project = { id: string; repo: string; name: string; mode: 'xcode' | 'repo' | 'url'; url: string; root: string; bundle: string; scheme: string; configuration: string; sim: Sim; flow?: Step[]; archived: boolean; created: number; updated: number; last: { id: string; status: Status; created: number } | null };
export type Build = { id: string; num?: number; project: string; repo: string; name: string; mode: string; status: Status; error: string | null; created: number; finished: number | null; scheme?: string; configuration?: string; sim?: Sim; flow?: Step[]; agent?: string | null };
export type Issue = { path: string; line: number; col: number; level: 'error' | 'warning'; text: string };
export type BuildFull = Build & { steps: { name: string; status: string; result: string | null; from?: number | null; to?: number | null }[]; started?: string; attempt?: number; link?: string; files?: Record<string, number>; why?: { code: string; title: string; text: string }; log?: string; issues?: Issue[] };
export const STATUS: Record<Status, string> = { queued: 'В очереди', running: 'Собирается', success: 'Готово', failure: 'Ошибка', cancelled: 'Остановлена' };
export const MODE: Record<string, string> = { xcode: 'Xcode', repo: 'Сайт из репозитория', url: 'Сайт по адресу' };
export const ago = (t: number) => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'только что' : m < 60 ? `${m} мин назад` : m < 1440 ? `${Math.floor(m / 60)} ч назад` : new Date(t).toLocaleDateString('ru'); };
/** Сколько прошло времени. short: 7:05 вместо «7 мин 5 с» */
export const spent = (ms: number, short = false) => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), p = (n: number) => String(n).padStart(2, '0'); return short ? (h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`) : s < 60 ? `${s} с` : h ? `${h} ч ${m} мин` : `${m} мин ${s % 60} с`; };
export const size = (n: number) => n < 1024 ? `${n} Б` : n < 1048576 ? `${(n / 1024).toFixed(0)} КБ` : `${(n / 1048576).toFixed(1).replace('.', ',')} МБ`;
export function save(data: Blob, name: string) {
  const a = document.createElement('a'), u = URL.createObjectURL(data);
  a.href = u; a.download = name.replace(/[\\/:*?"<>|]/g, ''); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3e4);
}
export async function artifact(id: string, kind: 'ipa' | 'screens') {
  const { readZip } = await import('./zip');
  const r = await fetch(`/api/builds/${id}/${kind}`);
  if (!r.ok) throw new ApiError((await r.json().catch(() => ({}))).error || 'Файл не скачался. Попробуйте ещё раз.', r.status);
  return readZip(await r.blob());
}
export async function downloadIpa(id: string, name: string) { const e = (await artifact(id, 'ipa')).find(x => x.name.endsWith('.ipa')); if (!e) throw new Error('В архиве нет IPA.'); save(new Blob([await e.data()]), `${name}.ipa`); }
export type Shots = { images: { name: string; blob: Blob }[]; video: Blob | null; crash: Blob | null; info: { device: string; ios: string; matched: boolean; asked: string; crashed?: boolean; flowFailed?: boolean } | null; flow: FlowResult[] | null; screen: string };
export async function loadShots(id: string): Promise<Shots> {
  const z = await artifact(id, 'screens'), get = async (n: string, type: string) => { const e = z.find(x => x.name === n); return e ? new Blob([await e.data()], { type }) : null; };
  const images = await Promise.all(z.filter(e => /^\d+\.png$/.test(e.name)).sort((a, b) => parseInt(a.name) - parseInt(b.name)).map(async e => ({ name: e.name, blob: new Blob([await e.data()], { type: 'image/png' }) })));
  const info = await get('info.json', 'application/json'), flow = await get('flow.json', 'application/json'), screen = await get('screen.txt', 'text/plain');
  return { images, video: await get('video.mp4', 'video/mp4'), crash: await get('crash.ips', 'text/plain'), info: info ? JSON.parse(await info.text()) : null, flow: flow ? JSON.parse(await flow.text()) : null, screen: screen ? await screen.text() : '' };
}
export type CodeFile = { path: string; sha: string; size: number; text: boolean };
export type Code = { branch: string; head: string | null; cut: boolean; files: CodeFile[] };
export type Version = { sha: string; message: string; at: number; who: string };
