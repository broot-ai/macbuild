// Общая работа с кодом для бота и приложения: задача для ИИ, разбор ответа, загрузка ZIP
import { Oops, gh } from './github.js';
import { listFiles, readFile, importFiles } from './code.js';
import { unzip } from './mcp.js';
import { arrange } from '../web/lib/plan.js';
import { makeTask, readAnswer, suspicious } from '../web/lib/ai.ts';

export async function taskText(env, me, p, s, want = '') {
  const { files } = await listFiles(env, me, p.repo), errs = (s?.issues || []).filter(i => i.level === 'error');
  let pick = [...new Set(errs.map(i => i.path))].map(x => files.find(f => f.path === x && f.text)).filter(Boolean).slice(0, 6);
  if (!pick.length) pick = files.filter(f => f.text && /(^|\/)(project\.yml|\w*App\.swift|ContentView\.swift|package\.json|index\.html)$/.test(f.path)).slice(0, 4);
  const src = await Promise.all(pick.map(async f => ({ path: f.path, text: (await readFile(env, me, p.repo, f.sha)).text })));
  return makeTask({ name: p.name, mode: p.mode, want: want || (errs.length || !s ? '' : `Сборка упала: ${s.why?.title || ''}. ${s.why?.text || ''} Исправь причину.`), issues: errs, files: src, all: files.filter(f => f.text).map(f => f.path), fixed: false });
}
/** Что изменится, если сохранить. Ничего не пишет */
export async function plan(env, me, p, { changes, answer, open = '' }) {
  const { files } = await listFiles(env, me, p.repo), has = new Map(files.map(f => [f.path, f])), warn = [];
  const list = (changes ?? readAnswer(answer, open, files.map(f => f.path))).filter(x => x.text !== null || has.has(x.path));
  if (!list.length) throw new Oops(400, 'Не нашли в ответе файлов. Попросите ИИ прислать каждый файл целиком со строкой === FILE: путь === перед кодом.');
  if (list.length > 40 || JSON.stringify(list).length > 6e5) throw new Oops(400, 'Слишком много кода за один раз. Вставьте ответ в студии по частям.');
  for (const x of list) { const f = has.get(x.path); if (x.text !== null && f?.text) { const w = suspicious(x.text, (await readFile(env, me, p.repo, f.sha)).text); if (w) warn.push({ path: x.path, text: w }); } }
  return { warn, files: list.map(x => ({ path: x.path, text: x.text, was: has.get(x.path)?.sha ?? null })) };
}
export async function importZip(env, me, repo, buf, name) {
  const box = await unzip(buf).catch(() => { throw new Oops(400, 'Архив не читается. Нужен обычный ZIP.'); }), { files, skipped, secrets } = arrange(Object.keys(box).map(n => ({ name: n })));
  if (!files.length) throw new Oops(400, 'В архиве нет подходящих файлов.');
  const text = [], heavy = [], dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  for (const f of files) { const d = box[f.e.name]; let t = null; if (d.byteLength < 5e5) try { t = dec.decode(d); if (t.includes('\0')) t = null; } catch {} t === null ? heavy.push([f.path, d]) : text.push({ path: f.path, text: t }); }
  if (files.length > 400 || heavy.length > 25) throw new Oops(400, `В архиве ${files.length} файлов, картинок и других нетекстовых: ${heavy.length}. Здесь это много, загрузите его на сайте в студии: «Код», «Загрузить ZIP».`);
  for (const [path, d] of heavy) { const r = await gh(env, me.t, `/repos/${repo}/git/blobs`, { method: 'POST', body: { encoding: 'base64', content: Buffer.from(d).toString('base64') } }); if (!r.ok) throw new Oops(502, 'GitHub не принял файл из архива. Попробуйте через минуту.'); text.push({ path, sha: (await r.json()).sha }); }
  await importFiles(env, me, { repo, files: text, last: true, name });
  return { count: files.length, skipped, secrets };
}
