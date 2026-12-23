// Приложение Coder Verifure для iPhone: вход, свой ключ устройства, раздача IPA.
import { Oops, gh, ghJson, web } from './github.js';
import { access, keepAccess } from './telegram.js';

export const APP_SQL = [
  `CREATE TABLE IF NOT EXISTS apps (id TEXT PRIMARY KEY, user_id INTEGER, name TEXT, created INTEGER, seen INTEGER)`,
  `CREATE TABLE IF NOT EXISTS appcode (id TEXT PRIMARY KEY, user_id INTEGER, challenge TEXT, exp INTEGER)`,
];
const SCHEME = 'coderverifure', FILES = env => `${web(env)}/${env.OWNER_GITHUB}/macbuild/releases/download/ios`;
const sha = async s => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const okAsk = c => /^[\w-]{43}$/.test(c || '');
export const askUrl = a => `/app/login?challenge=${a.challenge}&name=${encodeURIComponent(a.name)}`;

/** Страница «Войти в приложение». Человек сам нажимает кнопку: чужая ссылка не выдаст ключ молча */
export async function appLogin(env, K, me, url, req, { seal, drop }) {
  const f = req.method === 'POST' ? await req.formData() : url.searchParams, ask = { challenge: String(f.get('challenge') || ''), name: String(f.get('name') || 'iPhone').replace(/[\u0000-\u001f<>]/g, '').slice(0, 40) };
  if (!okAsk(ask.challenge)) throw new Oops(400, 'Откройте вход из приложения ещё раз.');
  if (!me) return new Response(null, { status: 302, headers: { location: '/login', 'cache-control': 'no-store', 'set-cookie': await seal(env.DB, 'toapp', ask, 900) } });
  if (req.method === 'POST') {
    if (req.headers.get('origin') !== url.origin) throw new Oops(403, 'Запрос с чужого сайта.');
    await keepAccess(env, K, me);
    const code = K.rand(24), now = Date.now();
    await env.DB.batch([env.DB.prepare('DELETE FROM appcode WHERE exp<?').bind(now), env.DB.prepare('INSERT INTO appcode (id,user_id,challenge,exp) VALUES (?,?,?,?)').bind(await sha(code), me.id, ask.challenge, now + 12e4)]);
    // Не каждый браузер сам переходит в приложение, поэтому на странице остаётся кнопка
    const back = `${SCHEME}://auth?code=${code}`;
    return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=${back}"><title>Возвращаемся в приложение</title><link rel="icon" href="/logo-32.png"><link rel="stylesheet" href="/plain.css"><main class="wrap narrow stack" style="align-content:center"><img src="/logo-96.png" alt="" width="64" height="64" style="border-radius:16px"><h1>Почти готово</h1><p>Если браузер спросит, открыть ли Coder Verifure, согласитесь.</p><a class="btn main" href="${back}">Открыть приложение</a><p>Кнопка работает 2 минуты.</p></main></html>`,
      { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'set-cookie': drop('toapp') } });
  }
  return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Вход в приложение</title><link rel="icon" href="/logo-32.png"><link rel="stylesheet" href="/plain.css"><main class="wrap narrow stack" style="align-content:center"><img src="/logo-96.png" alt="" width="64" height="64" style="border-radius:16px"><h1>Войти в приложение?</h1>
<p>Аккаунт GitHub: <b>${esc(me.login)}</b><br>Устройство: <b>${esc(ask.name)}</b></p><p>Приложение сможет собирать проекты и менять код. Отключить его можно в настройках сайта.</p>
<form method="post" action="/app/login"><input type="hidden" name="challenge" value="${esc(ask.challenge)}"><input type="hidden" name="name" value="${esc(ask.name)}"><button class="btn main">Войти в приложение</button></form><p>Если вы не открывали приложение, закройте эту страницу.</p></main></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'set-cookie': drop('toapp') } });
}
export async function appToken(env, K, body) {
  const id = await sha(String(body.code || '')), row = await env.DB.prepare('DELETE FROM appcode WHERE id=? RETURNING *').bind(id).first();
  if (!row || row.exp < Date.now() || await sha(String(body.verifier || '')) !== row.challenge) throw new Oops(400, 'Вход устарел. Нажмите «Войти» ещё раз.');
  const token = 'cva_' + K.rand(32), now = Date.now();
  await env.DB.prepare('INSERT INTO apps (id,user_id,name,created,seen) VALUES (?,?,?,?,?)').bind(await sha(token), row.user_id, String(body.name || 'iPhone').replace(/[\u0000-\u001f<>]/g, '').slice(0, 40), now, now).run();
  // Больше десяти устройств не бывает: самые старые отключаем
  await env.DB.prepare('DELETE FROM apps WHERE user_id=?1 AND id NOT IN (SELECT id FROM apps WHERE user_id=?1 ORDER BY seen DESC LIMIT 10)').bind(row.user_id).run();
  return { token };
}
export const bearer = req => /^Bearer (cva_[0-9a-f]{64})$/.exec(req.headers.get('authorization') || '')?.[1];
export async function device(env, K, token) {
  const id = await sha(token), d = await env.DB.prepare('SELECT * FROM apps WHERE id=?').bind(id).first();
  if (!d) throw new Oops(401, 'Приложение отключено. Войдите ещё раз.');
  if (Date.now() - d.seen > 36e5) await env.DB.prepare('UPDATE apps SET seen=? WHERE id=?').bind(Date.now(), id).run();
  return { ...await access(env, K, d.user_id), app: id };
}
/** Файлы приложения лежат в выпуске «ios» на GitHub. Отдаём их со своего адреса */
export async function appFile(env, path, req) {
  const name = { '/app/version.json': 'version.json', '/app/CoderVerifure.ipa': 'CoderVerifure.ipa' }[path];
  if (!name) throw new Oops(404, 'Не найдено.');
  const r = await fetch(`${FILES(env)}/${name}`, { method: req.method, headers: { 'user-agent': 'coder-verifure' }, cf: { cacheTtlByStatus: { '200-299': 120, '300-599': 0 } } });
  if (!r.ok) throw new Oops(404, 'Приложение ещё собирается. Зайдите чуть позже.');
  const h = { 'cache-control': 'no-store', 'content-type': name.endsWith('json') ? 'application/json; charset=utf-8' : 'application/octet-stream', ...(r.headers.get('content-length') ? { 'content-length': r.headers.get('content-length') } : {}) };
  return new Response(r.body, { headers: name.endsWith('json') ? h : { ...h, 'content-disposition': "attachment; filename=\"CoderVerifure.ipa\"" } });
}

// Значок проекта: настоящий AppIcon из репозитория, а у сайтов та же картинка, что идёт на экран «Домой»
const WEB_ICONS = ['icon-1024.png', 'icon-512.png', 'icon-512x512.png', 'android-chrome-512x512.png', 'logo512.png', 'pwa-512x512.png', 'apple-touch-icon.png', 'icon-192.png', 'logo192.png', 'icon.png', 'logo.png'];
export function pickIcon(tree, root = '') {
  const png = tree.filter(x => x.type === 'blob' && /\.png$/i.test(x.path) && x.size > 200 && x.size < 3e6 && !/(^|\/)(node_modules|Pods|\.build)\//.test(x.path)), near = x => root && root !== '.' && x.path.startsWith(root + '/') ? 1 : 0;
  const own = png.filter(x => /AppIcon[^/]*\.appiconset\//i.test(x.path)).sort((a, b) => near(b) - near(a) || /dark|tint/i.test(a.path) - /dark|tint/i.test(b.path) || b.size - a.size)[0];
  if (own) return own;
  const at = x => WEB_ICONS.indexOf(x.path.split('/').pop().toLowerCase());
  return png.filter(x => at(x) >= 0).sort((a, b) => near(b) - near(a) || at(a) - at(b) || a.path.length - b.path.length)[0] ?? null;
}
export async function appIcon(env, me, id) {
  const p = await env.DB.prepare('SELECT repo, settings FROM projects WHERE id=? AND user_id=?').bind(id, me.id).first(); if (!p) throw new Oops(404, 'Проект не найден.');
  const r = await gh(env, me.t, `/repos/${p.repo}/git/trees/HEAD?recursive=1`), t = r.ok ? await r.json() : null, x = t && pickIcon(t.tree, JSON.parse(p.settings || '{}').root);
  if (!x) throw new Oops(404, 'У проекта нет значка.');
  const b = await ghJson(env, me.t, `/repos/${p.repo}/git/blobs/${x.sha}`, 'Значок'), raw = Uint8Array.from(atob(b.content.replace(/\s/g, '')), c => c.charCodeAt(0));
  if (raw[0] !== 0x89 || raw[1] !== 0x50) throw new Oops(404, 'У проекта нет значка.');
  return new Response(raw, { headers: { 'content-type': 'image/png', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } });
}
/**
 * Приложение закрыто, а iPhone сам держит этот запрос. Отвечаем, как только сборка сменила состояние:
 * система будит приложение, и оно обновляет Dynamic Island. Пробелы не дают соединению заснуть.
 */
export async function appWait(env, me, id, was, pause = 18000) {
  const q = async () => { const r = await env.DB.prepare('SELECT b.status s, w.told t FROM builds b LEFT JOIN watch w ON w.build_id=b.id WHERE b.id=? AND b.user_id=?').bind(id, me.id).first(); return r && (r.s === 'running' && r.t ? 'ipa' : r.s); };
  let now = await q(); if (!now) throw new Oops(404, 'Сборка не найдена.');
  const { readable, writable } = new TransformStream(), w = writable.getWriter(), put = s => w.write(new TextEncoder().encode(s));
  (async () => {
    try {
      for (let i = 0; i < 38 && now === was; i++) { await put(' '); await new Promise(r => setTimeout(r, pause)); now = await q() ?? 'gone'; }
      await put(JSON.stringify({ state: now })); await w.close();
    } catch (e) { w.abort(e).catch(() => {}); }
  })();
  return new Response(readable, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
