import WORKFLOW from './vibemac.yml';
import { Oops, unb64, okRepo, api, web, gh, ghJson } from './github.js';
import { head, listFiles, readFile, saveFiles, versions, restore, starter, importBlob, importFiles, findIssues } from './code.js';
import { AGENT_SQL, metadata, register, authorize, finish, token, revoke } from './agents.js';
import { mcp } from './mcp.js';
import { TG_SQL, MINE, tgState, setBot, linkUser, watch, forget, keepAccess, enter } from './telegram.js';
import { hook, tick } from './bot.js';
import { liveRoom, enterRoom } from './live.js';
import { APP_SQL, appLogin, appToken, appFile, appIcon, appWait, askUrl, bearer, device } from './app.js';
import { taskText, plan, importZip } from './work.js';
import { blocker } from '../web/lib/check.js';
import { explain, splitLog } from '../web/lib/errors.js';

const FILE = '.github/workflows/vibemac.yml';
const MARK = '# vibemac:';
const LIVE_LIMIT = 8;
const DAY_LIMIT = 40;
const DONE = ['success', 'failure', 'cancelled'];

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const go = (to, cookies = []) => {
  const h = new Headers({ location: to, 'cache-control': 'no-store' });
  cookies.forEach(c => h.append('set-cookie', c));
  return new Response(null, { status: 302, headers: h });
};
const rand = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const b64 = u8 => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };


// ---------- база ----------
let ready;
async function init(db) {
  ready ??= db.batch([
    AGENT_SQL, ...TG_SQL, ...APP_SQL,
    `CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, login TEXT, avatar TEXT, first INTEGER, last INTEGER, blocked INTEGER DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS builds (id TEXT PRIMARY KEY, user_id INTEGER, project_id TEXT, settings TEXT, repo TEXT, private INTEGER, name TEXT, mode TEXT, run_id INTEGER, status TEXT, error TEXT, created INTEGER, finished INTEGER)`,
    `CREATE INDEX IF NOT EXISTS builds_user ON builds (user_id, created)`,
    `CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, user_id INTEGER, repo TEXT, settings TEXT, archived INTEGER DEFAULT 0, created INTEGER, updated INTEGER, UNIQUE(user_id, repo, id))`,
    `CREATE INDEX IF NOT EXISTS projects_user ON projects (user_id, updated)`,
  ].map(q => db.prepare(q))).then(async () => {
    // Сборки уже есть в базе, поэтому новый столбец добавляем отдельно
    const cols = (await db.prepare('PRAGMA table_info(builds)').all()).results.map(c => c.name);
    if (!cols.includes('agent')) await db.prepare('ALTER TABLE builds ADD COLUMN agent TEXT').run();
    if (!(await db.prepare('PRAGMA table_info(remind)').all()).results.some(c => c.name === 'sent')) await db.prepare('ALTER TABLE remind ADD COLUMN sent INTEGER').run();
  }).catch(e => { ready = null; throw e; });
  await ready;
}
const getConf = async (db, k) => (await db.prepare('SELECT v FROM config WHERE k=?').bind(k).first())?.v;

// ---------- шифрованные cookie ----------
let keyCache;
async function key(db) {
  if (keyCache) return keyCache;
  await db.prepare('INSERT OR IGNORE INTO config (k,v) VALUES (?,?)').bind('cookie_key', b64(crypto.getRandomValues(new Uint8Array(32)))).run();
  return keyCache = await crypto.subtle.importKey('raw', unb64(await getConf(db, 'cookie_key')), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(db, purpose, data, seconds) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new TextEncoder().encode(JSON.stringify({ ...data, exp: Date.now() + seconds * 1000 }));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(purpose) }, await key(db), body));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return `__Host-${purpose}=${b64(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`;
}
async function open(db, purpose, req) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|; )__Host-${purpose}=([^;]+)`));
  if (!m) return null;
  try {
    const raw = unb64(m[1].replace(/-/g, '+').replace(/_/g, '/'));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: new TextEncoder().encode(purpose) }, await key(db), raw.slice(12));
    const d = JSON.parse(new TextDecoder().decode(pt));
    return d.exp > Date.now() ? d : null;
  } catch { return null; }
}
// То же шифрование, но не для cookie: ссылки на установку, ключ бота, временный доступ для слежения за сборкой
const urlSafe = u8 => b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
async function pack(db, purpose, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(purpose) }, await key(db), new TextEncoder().encode(JSON.stringify(data))));
  const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12); return urlSafe(all);
}
async function unpack(db, purpose, s) {
  const raw = unb64(s.replace(/-/g, '+').replace(/_/g, '/'));
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: new TextEncoder().encode(purpose) }, await key(db), raw.slice(12))));
}
const K = { pack, unpack, rand, getApp: env => getApp(env) };
// Вход: ключ GitHub лежит в cookie, а r и e нужны боту, чтобы продлевать доступ
const session = (env, u) => seal(env.DB, 'me', { t: u.t, r: u.r, e: u.e, id: u.id, login: u.login, avatar: u.avatar }, Math.max(60, Math.floor(Math.min(u.e ? u.e - Date.now() : 288e5, 288e5) / 1000) - 60));
const drop = purpose => `__Host-${purpose}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

// ---------- GitHub ----------
// ---------- первый запуск и вход ----------
async function setup(env, url) {
  if (await getConf(env.DB, 'app')) return go('/');
  let org = false;
  try { org = (await (await gh(env, null, `/users/${env.OWNER_GITHUB}`)).json()).type === 'Organization'; } catch {}
  const state = rand(16);
  const manifest = {
    name: `VibeMac ${env.OWNER_GITHUB}`, url: url.origin, redirect_url: `${url.origin}/setup/done`,
    callback_urls: [`${url.origin}/auth/callback`], setup_url: `${url.origin}/?installed=1`, public: true,
    description: 'Собирает и проверяет приложения для iPhone на Mac от GitHub Actions.',
    default_permissions: { actions: 'write', contents: 'write', workflows: 'write', metadata: 'read' }, default_events: [],
  };
  const action = `${web(env)}/${org ? `organizations/${env.OWNER_GITHUB}/` : ''}settings/apps/new?state=${state}`;
  return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Запуск Coder Verifure</title>
<link rel="icon" href="/logo-32.png"><link rel="stylesheet" href="/plain.css"><main class="wrap narrow stack" style="align-content:start"><h1>Осталось одно нажатие</h1>
<p>GitHub откроет готовую форму. Войдите как <b>${esc(env.OWNER_GITHUB)}</b> и нажмите «Create GitHub App». Если имя занято, измените его прямо в форме.</p>
<form method="post" action="${esc(action)}"><input type="hidden" name="manifest" value="${esc(JSON.stringify(manifest))}"><button class="btn main">Создать вход через GitHub</button></form></main></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': await seal(env.DB, 'setup', { state }, 3600) } });
}
async function setupDone(env, url, req) {
  if (await getConf(env.DB, 'app')) return go('/');
  const s = await open(env.DB, 'setup', req);
  if (!s || s.state !== url.searchParams.get('state')) throw new Oops(400, 'Ссылка устарела. Откройте /setup ещё раз.');
  const r = await gh(env, null, `/app-manifests/${encodeURIComponent(url.searchParams.get('code') || '')}/conversions`, { method: 'POST' });
  if (!r.ok) throw new Oops(400, 'GitHub не подтвердил создание. Откройте /setup ещё раз.');
  const a = await r.json();
  if (a.owner?.login?.toLowerCase() !== env.OWNER_GITHUB.toLowerCase()) throw new Oops(403, `Приложение надо создать в аккаунте ${env.OWNER_GITHUB}. Созданное сейчас можно удалить в настройках GitHub.`);
  await env.DB.prepare('INSERT OR IGNORE INTO config (k,v) VALUES (?,?)').bind('app', JSON.stringify({ slug: a.slug, client_id: a.client_id, client_secret: a.client_secret })).run();
  return go('/login', [await seal(env.DB, 'setup', { owner: true }, 900)]);
}
const getApp = async env => { const a = await getConf(env.DB, 'app'); if (!a) throw new Oops(503, 'Сервис ещё не настроен. Владельцу нужно открыть /setup.'); return JSON.parse(a); };
async function login(env, url, agent) {
  const app = await getApp(env), state = rand(16);
  const q = new URLSearchParams({ client_id: app.client_id, redirect_uri: `${url.origin}/auth/callback`, state });
  return go(`${web(env)}/login/oauth/authorize?${q}`, [await seal(env.DB, 'oauth', { state, agent }, 900), ...(agent ? [drop('ask')] : [])]);
}
async function callback(env, url, req) {
  const app = await getApp(env), s = await open(env.DB, 'oauth', req);
  if (url.searchParams.get('error')) return go('/');
  if (!s || s.state !== url.searchParams.get('state')) return go('/login');
  const r = await fetch(`${web(env)}/login/oauth/access_token`, {
    method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'VibeMac' },
    body: JSON.stringify({ client_id: app.client_id, client_secret: app.client_secret, code: url.searchParams.get('code'), redirect_uri: `${url.origin}/auth/callback` }),
  });
  const t = await r.json();
  if (!t.access_token) throw new Oops(400, 'GitHub не подтвердил вход. Попробуйте ещё раз.');
  const u = await ghJson(env, t.access_token, '/user', 'Профиль');
  const now = Date.now();
  await env.DB.prepare('INSERT INTO users (id,login,avatar,first,last) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET login=excluded.login, avatar=excluded.avatar, last=excluded.last')
    .bind(u.id, u.login, u.avatar_url, now, now).run();
  if (s.agent) {
    if ((await env.DB.prepare('SELECT blocked FROM users WHERE id=?').bind(u.id).first())?.blocked) throw new Oops(403, 'Доступ к сервису закрыт владельцем.');
    return go(await finish(env, url.origin, s.agent, t, u), [drop('oauth')]);
  }
  if ((await open(env.DB, 'setup', req))?.owner) await env.DB.prepare('INSERT OR IGNORE INTO config (k,v) VALUES (?,?)').bind('admin', String(u.id)).run();
  const mine = { t: t.access_token, r: t.refresh_token || null, e: t.expires_in ? now + t.expires_in * 1000 : null, id: u.id, login: u.login, avatar: u.avatar_url };
  // Бот уже привязан: отдаём ему свежий доступ, старый GitHub скоро закроет
  const apps = await env.DB.prepare('SELECT 1 FROM apps WHERE user_id=? LIMIT 1').bind(u.id).first(), ask = await open(env.DB, 'toapp', req);
  if (apps || (await tgState(env, u.id)).on) await keepAccess(env, K, mine);
  return go(ask ? askUrl(ask) : '/', [await session(env, mine), drop('oauth'), drop('setup')]);
}

// ---------- репозитории ----------
async function repos(env, me) {
  const inst = (await ghJson(env, me.t, '/user/installations?per_page=100', 'Доступы')).installations;
  const lists = await Promise.all(inst.slice(0, 20).map(i => ghJson(env, me.t, `/user/installations/${i.id}/repositories?per_page=100`, 'Репозитории')));
  return lists.flatMap(l => l.repositories).filter(r => r.permissions?.push && !r.archived)
    .sort((a, b) => (b.pushed_at || '').localeCompare(a.pushed_at || ''))
    .map(r => ({ full: r.full_name, private: r.private, pushed: r.pushed_at }));
}


async function ensureWorkflow(env, me, repo, branch) {
  const path = `/repos/${repo}/contents/${FILE}`;
  const r = await gh(env, me.t, `${path}?ref=${encodeURIComponent(branch)}`);
  let sha;
  if (r.ok) {
    const f = await r.json();
    const text = new TextDecoder().decode(unb64(f.content.replace(/\s/g, '')));
    if (text === WORKFLOW) return false;
    if (!text.startsWith(MARK)) throw new Oops(409, `В репозитории уже есть свой файл ${FILE}. Переименуйте его, и сборка заработает.`);
    sha = f.sha;
  } else if (r.status !== 404) throw new Oops(502, `Не удалось прочитать репозиторий (ошибка ${r.status}).`);
  const put = await gh(env, me.t, path, { method: 'PUT', body: { message: 'Coder Verifure: файл сборки [skip ci]', content: b64(new TextEncoder().encode(WORKFLOW)), branch, sha } });
  if (put.ok) return true;
  if (put.status === 403) throw new Oops(403, 'GitHub не дал добавить файл сборки. Проверьте, что у Coder Verifure есть доступ к этому репозиторию.');
  if (put.status === 409 || put.status === 422) throw new Oops(409, `Ветка ${branch} защищена от прямых изменений. Разрешите их для Coder Verifure или временно снимите защиту.`);
  throw new Oops(502, `Не удалось добавить файл сборки (ошибка ${put.status}).`);
}

const STEPS = { tap: 's', type: 's', see: 's', gone: 's', swipe: /^(up|down|left|right)$/, wait: 'n', back: 'b', shot: 'b' };
function readFlow(l) {
  if (l === undefined || l === null) return [];
  if (!Array.isArray(l) || l.length > 30) throw new Oops(400, 'В сценарии может быть до 30 шагов.');
  return l.map((s, i) => {
    const ks = Object.keys(s || {}).filter(k => s[k] !== undefined && s[k] !== ''), k = ks[0], t = STEPS[k], bad = m => { throw new Oops(400, `Сценарий, шаг ${i + 1}: ${m}`); };
    if (ks.length !== 1 || !t) bad('нужно ровно одно действие.');
    if (t === 's' && (typeof s[k] !== 'string' || !s[k].trim() || s[k].length > 200)) bad('напишите текст до 200 символов.');
    if (t instanceof RegExp && !t.test(s[k])) bad('неверное направление.');
    if (t === 'n' && !(typeof s[k] === 'number' && s[k] >= 0 && s[k] <= 15)) bad('пауза от 0 до 15 секунд.');
    return { [k]: t === 'b' ? true : s[k] };
  });
}
const SIM = { device: /^iPhone [\w ]{1,24}$/, time: /^\d{1,2}:\d{2}$/, battery: /^(100|\d{1,2})$/, net: /^(wifi|4g|5g)$/, place: /^-?\d{1,3}(\.\d{1,8})?,-?\d{1,3}(\.\d{1,8})?$/ };
function readForm(b) {
  const name = String(b.name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 30);
  if (!name) throw new Oops(400, 'Напишите название приложения.');
  if (!okRepo(b.repo)) throw new Oops(400, 'Выберите репозиторий.');
  const mode = ['xcode', 'repo', 'url'].includes(b.mode) ? b.mode : 'xcode';
  let url = '';
  if (mode === 'url') {
    try { const u = new URL(b.url); if (u.protocol !== 'https:') throw 0; url = u.href; } catch { throw new Oops(400, 'Адрес сайта должен начинаться с https://'); }
  }
  const root = String(b.root || '').trim().replace(/^\/+|\/+$/g, '') || '.';
  if (!/^[\w./ -]+$/.test(root) || root.split('/').includes('..')) throw new Oops(400, 'Неверная папка проекта.');
  const slug = b.repo.toLowerCase().split('/').map(p => p.replace(/[^a-z0-9]/g, '') || 'x').map(p => (/^\d/.test(p) ? 'a' + p : p)).join('.');
  const bundle = String(b.bundle || '').trim() || (mode === 'xcode' ? '' : `app.vibemac.${slug}`);
  if (bundle && (!/^[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z0-9-]+)+$/.test(bundle) || bundle.length > 150)) throw new Oops(400, 'Bundle ID пишется латиницей через точку, например com.ivan.shop');
  const scheme = String(b.scheme || '').trim();
  if (scheme.length > 80 || /[\u0000-\u001f]/.test(scheme)) throw new Oops(400, 'Неверное имя схемы.');
  const sim = {};
  for (const [k, rx] of Object.entries(SIM)) {
    const v = String(b.sim?.[k] ?? '').replace(/\s*,\s*/g, ',').trim();
    if (!v) continue;
    if (!rx.test(v)) throw new Oops(400, { device: 'Неизвестная модель iPhone.', time: 'Время пишется как 9:41.', battery: 'Заряд: от 0 до 100.', net: 'Неверная сеть.', place: 'Координаты пишутся как 55.75,37.61' }[k]);
    sim[k] = v;
  }
  for (const k of ['dark', 'bigText', 'fast']) if (b.sim?.[k]) sim[k] = true;
  if (b.live) { sim.live = true; delete sim.fast; }
  const flow = readFlow(b.flow);
  return { name, mode, url, root, bundle, scheme, flow, configuration: b.configuration === 'Debug' ? 'Debug' : 'Release', sim, repo: b.repo };
}

// ---------- проекты ----------
const showProject = p => ({ id: p.id, repo: p.repo, archived: !!p.archived, created: p.created, updated: p.updated, ...JSON.parse(p.settings), last: p.last_id ? { id: p.last_id, status: p.last_status, created: p.last_created } : null });
const PROJECTS = `SELECT p.*, b.id last_id, b.status last_status, b.created last_created FROM projects p LEFT JOIN builds b ON b.id=(SELECT id FROM builds WHERE project_id=p.id ORDER BY created DESC LIMIT 1) WHERE p.user_id=?`;
async function saveProject(env, me, body) {
  const { repo, ...settings } = readForm(body), now = Date.now();
  if (body.id) {
    const r = await env.DB.prepare('UPDATE projects SET repo=?, settings=?, archived=?, updated=? WHERE id=? AND user_id=?').bind(repo, JSON.stringify(settings), body.archived ? 1 : 0, now, String(body.id), me.id).run();
    if (!r.meta.changes) throw new Oops(404, 'Проект не найден.');
    return { id: body.id };
  }
  const n = await env.DB.prepare('SELECT COUNT(*) c FROM projects WHERE user_id=?').bind(me.id).first();
  if (n.c >= 100) throw new Oops(429, 'Можно создать не больше 100 проектов.');
  const r = await ghJson(env, me.t, `/repos/${repo}`, 'Репозиторий');
  if (!r.permissions?.push) throw new Oops(403, 'У вас нет права менять этот репозиторий.');
  const id = rand(5);
  await env.DB.prepare('INSERT INTO projects (id,user_id,repo,settings,created,updated) VALUES (?,?,?,?,?,?)').bind(id, me.id, r.full_name, JSON.stringify(settings), now, now).run();
  return { id };
}
// Подсказывает, что лежит в репозитории: проект Xcode или сайт
async function detect(env, me, repo) {
  if (!okRepo(repo)) throw new Oops(400, 'Выберите репозиторий.');
  const r = await ghJson(env, me.t, `/repos/${repo}`, 'Репозиторий');
  const t = await gh(env, me.t, `/repos/${repo}/git/trees/${encodeURIComponent(r.default_branch)}?recursive=1`);
  if (!t.ok) return { mode: null, empty: true, note: 'Репозиторий пустой.' };
  const paths = [...new Set((await t.json()).tree.flatMap(x => [x.path, ...(x.path.match(/^.*?\.xcodeproj(?=\/)/) ?? [])]))].filter(p => !/(^|\/)(node_modules|Pods)\//.test(p));
  if (paths.every(p => /^(README(\.md)?|LICENSE(\.\w+)?|\.gitignore|\.gitattributes)$/i.test(p))) return { mode: null, empty: true, note: 'Кода пока нет.' };
  const dir = p => p.split('/').slice(0, -1).join('/');
  const best = a => a.sort((x, y) => x.split('/').length - y.split('/').length)[0];
  const x = best(paths.filter(p => /\.xcodeproj$/.test(p))) ?? best(paths.filter(p => /(^|\/)project\.yml$/.test(p)));
  if (x) return { mode: 'xcode', root: dir(x), note: 'Нашли проект Xcode.' };
  if (paths.some(p => /(^|\/)pubspec\.yaml$/.test(p))) return { mode: null, note: 'Это Flutter. Такие проекты пока не собираем.' };
  const w = best(paths.filter(p => /(^|\/)(package\.json|index\.html)$/.test(p)));
  if (w) return { mode: 'repo', root: /\/(public|docs|dist)$/.test('/' + dir(w)) ? dir(w).split('/').slice(0, -1).join('/') : dir(w), note: 'Нашли сайт.' };
  return { mode: null, note: 'Не нашли ни проекта Xcode, ни сайта.' };
}

async function startBuild(env, me, body) {
  const p = await env.DB.prepare('SELECT * FROM projects WHERE id=? AND user_id=?').bind(String(body.project || ''), me.id).first();
  if (!p) throw new Oops(404, 'Проект не найден.');
  const saved = JSON.parse(p.settings);
  const show = body.live === true;
  const f = readForm({ ...saved, live: show, repo: p.repo, configuration: body.configuration || saved.configuration, scheme: body.scheme ?? saved.scheme, sim: body.sim || saved.sim, flow: show ? [] : body.flow ?? saved.flow });
  // Двойное нажатие не должно создавать второй запуск
  const live = await env.DB.prepare("SELECT id, created FROM builds WHERE project_id=? AND user_id=? AND status IN ('queued','running') ORDER BY created DESC LIMIT 1").bind(p.id, me.id).first();
  if (live) { const now = await buildState(env, me, live.id).catch(() => null); if (!now || now.status === 'queued' || now.status === 'running') { if (show && !now.sim?.live) throw new Oops(409, 'Этот проект сейчас собирается. Дождитесь конца или остановите сборку.'); return { id: live.id, same: true, live: !!now.sim?.live }; } }
  const n = await env.DB.prepare('SELECT COUNT(*) c FROM builds WHERE user_id=? AND created>?').bind(me.id, Date.now() - 864e5).first();
  if (n.c >= DAY_LIMIT) throw new Oops(429, `Не больше ${DAY_LIMIT} сборок в сутки. Продолжите завтра.`);
  if (show && (await env.DB.prepare("SELECT COUNT(*) c FROM builds WHERE user_id=? AND created>? AND json_extract(settings,'$.sim.live')=1").bind(me.id, Date.now() - 864e5).first()).c >= LIVE_LIMIT) throw new Oops(429, `Живой iPhone можно включать до ${LIVE_LIMIT} раз в сутки. Обычная сборка работает.`);
  const repo = await ghJson(env, me.t, `/repos/${f.repo}`, 'Репозиторий');
  if (!repo.permissions?.push) throw new Oops(403, 'У вас нет права менять этот репозиторий.');
  const branch = repo.default_branch;
  // Явные ошибки видны сразу, ждать ради них Mac не нужно
  if (f.mode !== 'url') {
    const t = await gh(env, me.t, `/repos/${f.repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`), d = t.ok ? await t.json() : null;
    const why = d ? !d.truncated && blocker(d.tree.filter(x => x.type === 'blob').map(x => x.path), f) : (t.status === 404 || t.status === 409) && blocker([], { ...f, root: '' });
    if (why) throw new Oops(400, why);
  }
  const id = rand(5);
  const put = await env.DB.prepare(`INSERT INTO builds (id,user_id,project_id,settings,repo,private,name,mode,status,created,agent) SELECT ?,?,?,?,?,?,?,?,'queued',?,? WHERE NOT EXISTS (SELECT 1 FROM builds WHERE project_id=? AND status IN ('queued','running'))`)
    .bind(id, me.id, p.id, JSON.stringify({ scheme: f.scheme, configuration: f.configuration, sim: f.sim, flow: f.flow }), repo.full_name, repo.private ? 1 : 0, f.name, f.mode, Date.now(), me.agent ?? null, p.id).run();
  if (!put.meta.changes) return { id: (await env.DB.prepare("SELECT id FROM builds WHERE project_id=? AND status IN ('queued','running') LIMIT 1").bind(p.id).first())?.id ?? id, same: true };
  try { await dispatch(env, me, repo, branch, id, f); } catch (e) { await env.DB.prepare('DELETE FROM builds WHERE id=?').bind(id).run(); throw e; }
  await watch(env, K, me, id).catch(e => console.error('watch', e.message));
  return { id };
}
async function dispatch(env, me, repo, branch, id, f) {
  await ensureWorkflow(env, me, repo.full_name, branch);
  let r;
  // Новый файл сборки GitHub замечает не сразу
  for (let i = 0; i < 6; i++) {
    r = await gh(env, me.t, `/repos/${repo.full_name}/actions/workflows/vibemac.yml/dispatches`, {
      method: 'POST', body: { ref: branch, inputs: { build_id: id, mode: f.mode, url: f.url, app_name: f.name, bundle_id: f.bundle || 'app.vibemac.app', root: f.root, scheme: f.scheme, configuration: f.configuration, sim: JSON.stringify(f.sim.live ? { ...f.sim, live: env.SITE } : f.sim), flow: JSON.stringify(f.flow) } },
    });
    if (r.status !== 404 && r.status !== 422) break;
    if (i < 5) await new Promise(ok => setTimeout(ok, 1500));
  }
  if (!r.ok) {
    if (r.status === 403) throw new Oops(403, 'GitHub не дал запустить сборку. Проверьте, что в настройках репозитория включён раздел Actions.');
    if (r.status === 404 || r.status === 422) throw new Oops(409, 'GitHub ещё не увидел файл сборки. Нажмите «Собрать» через полминуты.');
    throw new Oops(502, `GitHub не запустил сборку (ошибка ${r.status}).`);
  }
}

// Номер запуска внутри проекта, как #5 на GitHub
const NUM = '(SELECT COUNT(*) FROM builds x WHERE x.user_id=b.user_id AND x.project_id=b.project_id AND x.created<=b.created) num';
const myBuild = async (env, me, id) => {
  const b = await env.DB.prepare(`SELECT *, ${NUM} FROM builds b WHERE id=? AND user_id=?`).bind(id, me.id).first();
  if (!b) throw new Oops(404, 'Сборка не найдена.');
  return b;
};
const show = b => ({ id: b.id, num: b.num, agent: b.agent, project: b.project_id, ...JSON.parse(b.settings || '{}'), repo: b.repo, name: b.name, mode: b.mode, status: b.status, error: b.error, created: b.created, finished: b.finished });

const noMac = (run, job) => run.conclusion === 'failure' && !!job && !job.steps?.length && Date.parse(run.updated_at) - Date.parse(run.run_started_at || run.created_at) > 6e5;
const filesOf = async (env, me, base, only) => {
  const { artifacts } = await ghJson(env, me.t, `${base}/artifacts`, 'Файлы');
  return Object.fromEntries(artifacts.filter(a => !a.expired).map(a => [a.name.replace('vibemac-', ''), a.size_in_bytes]).filter(([k]) => !only || only.includes(k)));
};
async function buildState(env, me, id) {
  const web_ = web(env);
  const b = await myBuild(env, me, id);
  if (!b.run_id) {
    const { workflow_runs: runs } = await ghJson(env, me.t, `/repos/${b.repo}/actions/workflows/vibemac.yml/runs?event=workflow_dispatch&per_page=30`, 'Сборка');
    b.run_id = runs.find(r => r.display_title === `VibeMac ${b.id}`)?.id;
    if (!b.run_id && Date.now() - b.created > 6e5) {
      await env.DB.prepare("UPDATE builds SET status='failure', error='NO_START', finished=? WHERE id=?").bind(Date.now(), b.id).run();
      return { ...show(b), status: 'failure', error: 'NO_START', finished: Date.now(), steps: [], why: explain('') };
    }
    if (!b.run_id) return { ...show(b), steps: [] };
    await env.DB.prepare('UPDATE builds SET run_id=? WHERE id=?').bind(b.run_id, b.id).run();
  }
  const base = `/repos/${b.repo}/actions/runs/${b.run_id}`;
  const [run, { jobs }] = await Promise.all([ghJson(env, me.t, base, 'Сборка'), ghJson(env, me.t, `${base}/jobs`, 'Шаги')]);
  const job = jobs[0];
  const known = new Set([...WORKFLOW.matchAll(/^ {6}- name: (.+)$/gm)].map(m => m[1]));
  const steps = (job?.steps || []).filter(s => known.has(s.name)).map(s => ({ name: s.name, status: s.status, result: s.conclusion, from: Date.parse(s.started_at) || null, to: Date.parse(s.completed_at) || null }));
  const out = { ...show(b), steps, started: job?.started_at, link: `${web_}/${b.repo}/actions/runs/${b.run_id}` };
  // GitHub 15 минут не находил свободный Mac и снял сборку: сами встаём в очередь ещё раз, не больше двух раз
  let again = false;
  if (run.status === 'completed' && run.conclusion !== 'success' && !DONE.includes(b.status) && (run.run_attempt || 1) < 3 && noMac(run, job)) {
    const r = await gh(env, me.t, `${base}/rerun`, { method: 'POST' });
    again = r.ok || (await ghJson(env, me.t, base, 'Сборка')).status !== 'completed';
  }
  out.attempt = (run.run_attempt || 1) + (again ? 1 : 0);
  if (again || run.status !== 'completed') {
    out.status = !again && job?.status === 'in_progress' ? 'running' : 'queued';
    // IPA готов раньше снимков экрана, отдаём его сразу
    if (steps.some(s => s.name === 'Сохраняем IPA' && s.result === 'success')) out.files = await filesOf(env, me, base, ['ipa']);
  }
  else {
    // Сборку, которая не уложилась в час, GitHub называет «остановленной»
    const late = run.conclusion === 'cancelled' && job?.started_at && Date.parse(job.completed_at) - Date.parse(job.started_at) > 58 * 6e4;
    if (late) run.conclusion = 'timed_out';
    out.status = run.conclusion === 'success' ? 'success' : run.conclusion === 'cancelled' ? 'cancelled' : 'failure';
    out.finished ||= Date.parse(run.updated_at);
    if (out.status === 'success') out.files = await filesOf(env, me, base);
    if (out.status === 'failure') {
      let log = '';
      if (job) {
        const l = await gh(env, me.t, `/repos/${b.repo}/actions/jobs/${job.id}/logs`);
        if (l.ok) log = (await l.text()).slice(-600000);
      }
      const waited = noMac(run, job);
      const why = explain(log, waited ? 'no_runner' : run.conclusion);
      out.error = why.code; out.why = why; out.issues = findIssues(log, b.repo);
      out.log = log.split('\n').map(x => x.replace(/^\d{4}-\S+Z /, '').replace(/\u001b\[[\d;]*m/g, '')).filter(x => x.trim() && !x.startsWith('##[')|| x.startsWith('##[error]')).slice(-250).join('\n');
    }
  }
  if (out.status !== b.status || out.error !== b.error)
    await env.DB.prepare('UPDATE builds SET status=?, error=?, finished=? WHERE id=?').bind(out.status, out.error ?? null, DONE.includes(out.status) ? out.finished : null, b.id).run();
  return out;
}

// Журнал по шагам. GitHub отдаёт его одним куском и только после конца сборки
async function stepLogs(env, me, id) {
  const b = await myBuild(env, me, id);
  if (!b.run_id) return { ready: false };
  const job = (await ghJson(env, me.t, `/repos/${b.repo}/actions/runs/${b.run_id}/jobs`, 'Шаги')).jobs[0];
  if (job?.status !== 'completed') return { ready: false };
  const r = await gh(env, me.t, `/repos/${b.repo}/actions/jobs/${job.id}/logs`);
  if (!r.ok) return { ready: false, gone: true };
  return { ready: true, steps: splitLog((await r.text()).slice(-3e6), (job.steps || []).filter(s => s.conclusion !== 'skipped').map(s => s.name)) };
}
async function stop(env, me, id) {
  const b = await myBuild(env, me, id);
  if (!b.run_id) throw new Oops(409, 'Запуск ещё не начался. Подождите несколько секунд.');
  const r = await gh(env, me.t, `/repos/${b.repo}/actions/runs/${b.run_id}/cancel`, { method: 'POST' });
  if (!r.ok && r.status !== 409) throw new Oops(502, 'Не удалось остановить запуск.');
}
async function file(env, me, id, name) {
  const b = await myBuild(env, me, id);
  if (!b.run_id) throw new Oops(404, 'Файлов ещё нет.');
  const { artifacts } = await ghJson(env, me.t, `/repos/${b.repo}/actions/runs/${b.run_id}/artifacts`, 'Файлы');
  const a = artifacts.find(x => x.name === `vibemac-${name}`);
  if (!a || a.expired) throw new Oops(404, 'Файл уже удалён. GitHub хранит результат 14 дней, запустите сборку ещё раз.');
  const r = await gh(env, me.t, `/repos/${b.repo}/actions/artifacts/${a.id}/zip`);
  if (!r.ok) throw new Oops(502, 'GitHub не отдал файл. Попробуйте ещё раз.');
  return new Response(r.body, { headers: { 'content-type': 'application/zip', 'cache-control': 'private, max-age=3600' } });
}

// ---------- установка на iPhone ----------
// Временная ссылка: внутри неё зашифрован доступ, поэтому AltStore, SideStore и siboot могут скачать IPA без входа
async function installLink(env, me, id, origin) {
  const b = await myBuild(env, me, id);
  if (b.status !== 'success' && !(b.status === 'running' && (await buildState(env, me, id)).files?.ipa)) throw new Oops(409, 'Файл ещё не готов. Дождитесь шага «Сохраняем IPA».');
  const until = Date.now() + 20 * 6e4;
  return { url: `${origin}/i/${await pack(env.DB, 'install', { t: me.t, u: me.id, b: id, exp: until })}/app.ipa`, until };
}
async function serveIpa(env, sealed, req) {
  let d;
  try { d = await unpack(env.DB, 'install', sealed); } catch { throw new Oops(404, 'Неверная ссылка.'); }
  if (d.exp < Date.now()) throw new Oops(410, 'Ссылка устарела. Нажмите «Установить на iPhone» ещё раз.');
  if ((await env.DB.prepare('SELECT blocked FROM users WHERE id=?').bind(d.u).first())?.blocked) throw new Oops(403, 'Доступ закрыт.');
  return openIpa(env, { t: d.t, id: d.u }, d.b, req.method === 'HEAD');
}
async function openIpa(env, me, id, headOnly) {
  const b = await myBuild(env, me, id);
  const { artifacts } = await ghJson(env, me.t, `/repos/${b.repo}/actions/runs/${b.run_id}/artifacts`, 'Файлы'), a = artifacts.find(x => x.name === 'vibemac-ipa' && !x.expired);
  if (!a) throw new Oops(404, 'Файл уже удалён. Соберите приложение ещё раз.');
  const r = await gh(env, me.t, `/repos/${b.repo}/actions/artifacts/${a.id}/zip`, { redirect: 'manual' }), from = r.headers.get('location');
  if (!from) throw new Oops(502, 'GitHub не отдал файл. Попробуйте ещё раз.');
  // GitHub хранит IPA внутри ZIP. Достаём его по частям, не загружая целиком в память
  const part = async range => { const x = await fetch(from, { headers: { range } }); if (x.status !== 206) throw new Oops(502, 'Хранилище GitHub не отдало файл.'); return x; };
  const end = await part('bytes=-65557'), total = +end.headers.get('content-range').split('/')[1], buf = await end.arrayBuffer(), v = new DataView(buf), base = total - buf.byteLength;
  let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  const p = e < 0 ? -1 : v.getUint32(e + 16, true) - base;
  if (p < 0 || v.getUint32(p, true) !== 0x02014b50) throw new Oops(502, 'Файл повреждён. Соберите приложение ещё раз.');
  const method = v.getUint16(p + 10, true), packed = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true), at = v.getUint32(p + 42, true);
  const fine = encodeURIComponent((b.name || 'app').replace(/[\\/:*?"<>|]/g, '')).replace(/['()]/g, c => '%' + c.charCodeAt(0).toString(16));
  const headers = { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="app.ipa"; filename*=UTF-8''${fine}.ipa`, 'cache-control': 'private, no-store' };
  const h = new DataView(await (await part(`bytes=${at}-${at + 29}`)).arrayBuffer()), start = at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  if (headOnly) return new Response(null, { headers: { ...headers, 'content-length': String(size) } });
  const body = (await part(`bytes=${start}-${start + packed - 1}`)).body;
  const out = method === 8 ? body.pipeThrough(new DecompressionStream('deflate-raw')) : body;
  return new Response(typeof FixedLengthStream === 'function' ? out.pipeThrough(new FixedLengthStream(size)) : out, { headers: { ...headers, 'content-length': String(size) } });
}

async function bringBack(env, me, repo, run_id) {
  const run = await ghJson(env, me.t, `/repos/${repo}/actions/runs/${run_id}`, 'Сборка'), id = /^VibeMac ([0-9a-f]{10})$/.exec(run.display_title)?.[1];
  if (!id || run.conclusion !== 'success' || !run.path?.startsWith('.github/workflows/vibemac.yml') || run.triggering_actor?.id !== me.id) return null;
  const p = await env.DB.prepare('SELECT id, settings FROM projects WHERE user_id=? AND repo=? ORDER BY updated DESC LIMIT 1').bind(me.id, repo).first(); if (!p) return null;
  const s = JSON.parse(p.settings), b = { id, run_id, name: s.name || repo.split('/')[1] };
  const put = await env.DB.prepare("INSERT OR IGNORE INTO builds (id,user_id,project_id,settings,repo,private,name,mode,run_id,status,created,finished) VALUES (?,?,?,?,?,?,?,?,?,'success',?,?)")
    .bind(id, me.id, p.id, JSON.stringify({ scheme: s.scheme || '', configuration: s.configuration || 'Release', sim: s.sim || {}, flow: [] }), repo, run.repository?.private ? 1 : 0, b.name, s.mode || 'xcode', run_id, Date.parse(run.created_at), Date.parse(run.updated_at)).run();
  return put.meta.changes ? b : null;
}
async function storage(env, me) {
  const rows = (await env.DB.prepare('SELECT repo, MAX(c) c FROM (SELECT repo, created c FROM builds WHERE user_id=?1 UNION ALL SELECT repo, updated c FROM projects WHERE user_id=?1) GROUP BY repo ORDER BY c DESC LIMIT 15').bind(me.id).all()).results;
  const mine = new Map((await env.DB.prepare('SELECT id, run_id, name FROM builds WHERE user_id=? AND run_id IS NOT NULL ORDER BY created DESC LIMIT 500').bind(me.id).all()).results.map(b => [b.run_id, b]));
  const lists = await Promise.all(rows.map(async ({ repo }) => {
    const r = await gh(env, me.t, `/repos/${repo}/actions/artifacts?per_page=100`), all = r.ok ? (await r.json()).artifacts.map(a => ({ ...a, repo })) : [];
    // Проект удалили и создали заново: его готовые сборки ещё лежат на GitHub, возвращаем их в историю
    const lost = all.filter(a => !a.expired && a.name === 'vibemac-ipa' && a.workflow_run && !mine.has(a.workflow_run.id)).slice(0, 5);
    await Promise.all(lost.map(async a => { const b = await bringBack(env, me, repo, a.workflow_run.id).catch(() => null); if (b) mine.set(b.run_id, b); }));
    return all;
  }));
  return lists.flat().filter(a => !a.expired && mine.has(a.workflow_run?.id) && a.name.startsWith('vibemac-'))
    .map(a => ({ id: a.id, repo: a.repo, kind: a.name.slice(8), size: a.size_in_bytes, created: Date.parse(a.created_at), expires: Date.parse(a.expires_at), build: mine.get(a.workflow_run.id).id, name: mine.get(a.workflow_run.id).name }))
    .sort((a, b) => b.created - a.created);
}
async function dropFile(env, me, body) {
  const b = await myBuild(env, me, String(body.build || ''));
  const { artifacts } = await ghJson(env, me.t, `/repos/${b.repo}/actions/runs/${b.run_id}/artifacts`, 'Файлы');
  const a = artifacts.find(x => x.id === body.id && x.name.startsWith('vibemac-'));
  if (!a) throw new Oops(404, 'Файл уже удалён.');
  const r = await gh(env, me.t, `/repos/${b.repo}/actions/artifacts/${a.id}`, { method: 'DELETE' });
  if (!r.ok && r.status !== 404) throw new Oops(502, 'GitHub не удалил файл. Попробуйте ещё раз.');
  return { ok: true };
}

// ---------- открытые проверки ----------
async function cloud() {
  try {
    const r = await fetch('https://www.githubstatus.com/api/v2/components.json', { cf: { cacheTtl: 60, cacheEverything: true }, signal: AbortSignal.timeout(6000) });
    const pick = (await r.json()).components.filter(c => ['Actions', 'API Requests', 'Git Operations'].includes(c.name));
    return pick.map(c => ({ name: c.name, ok: c.status === 'operational', status: c.status }));
  } catch { return []; }
}
async function aasa(host) {
  host = String(host || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(host) || /\.(local|internal|localhost)$/.test(host)) throw new Oops(400, 'Напишите домен, например example.com');
  const out = [];
  for (const path of ['/.well-known/apple-app-site-association', '/apple-app-site-association']) {
    try {
      const r = await fetch(`https://${host}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'VibeMac' } });
      const reader = r.body?.getReader(); let text = '', size = 0; const dec = new TextDecoder();
      while (reader && size < 131072) { const { done, value } = await reader.read(); if (done) break; size += value.length; text += dec.decode(value, { stream: true }); }
      reader?.cancel().catch(() => {});
      out.push({ path, status: r.status, type: r.headers.get('content-type') || '', text: r.status === 200 ? text : '' });
      if (r.status === 200) break;
    } catch { out.push({ path, status: 0, type: '', text: '' }); }
  }
  return { host, tries: out };
}

async function admin(env) {
  const since = Date.now() - 7 * 864e5;
  const [users, builds, sum, errors] = await env.DB.batch([
    env.DB.prepare('SELECT u.id,u.login,u.avatar,u.first,u.last,u.blocked,(SELECT COUNT(*) FROM builds b WHERE b.user_id=u.id) builds FROM users u ORDER BY u.last DESC LIMIT 200'),
    env.DB.prepare(`SELECT b.id,CASE WHEN b.private=1 THEN 'закрытый репозиторий' ELSE b.repo END repo,CASE WHEN b.private=1 THEN '' ELSE b.name END name,b.status,b.error,b.created,b.finished,u.login FROM builds b LEFT JOIN users u ON u.id=b.user_id ORDER BY b.created DESC LIMIT 100`),
    env.DB.prepare(`SELECT (SELECT COUNT(*) FROM users) users, COUNT(*) builds, SUM(status='success') ok, SUM(status='failure') bad FROM builds WHERE created>?`).bind(since),
    env.DB.prepare(`SELECT error, COUNT(*) n FROM builds WHERE status='failure' AND created>? GROUP BY error ORDER BY n DESC LIMIT 10`).bind(since),
  ]);
  return { users: users.results, builds: builds.results, sum: sum.results[0], errors: errors.results };
}

// ---------- маршруты ----------
const LIB = { appInfo: env => appFile(env, '/app/version.json', { method: 'GET' }).then(r => r.json(), () => null), appIpa: env => appFile(env, '/app/CoderVerifure.ipa', { method: 'GET' }), getApp, repos, detect, saveProject, startBuild, buildState, file, stop, openIpa, admin: env => getConf(env.DB, 'admin'), installUrl: async env => `${web(env)}/apps/${(await getApp(env)).slug}/installations/new` };
async function route(req, env) {
  const url = new URL(req.url), p = url.pathname, post = req.method === 'POST';
  await init(env.DB);
  if (p.startsWith('/.well-known/oauth-')) return metadata(url);
  if (p === '/mcp' || p === '/mcp/') return mcp(env, req, url, LIB);
  if (p.startsWith('/oauth/')) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
    if (!await getConf(env.DB, 'app')) throw new Oops(503, 'Сервис ещё не настроен.');
    await key(env.DB); const secret = await getConf(env.DB, 'cookie_key');
    if (p === '/oauth/authorize') return authorize(url, secret, (n, d, sec) => seal(env.DB, n, d, sec));
    if (!post) throw new Oops(405, 'Не найдено.');
    if (p === '/oauth/register') return register(req, secret);
    if (p === '/oauth/token') return token(env, req);
    if (p === '/oauth/revoke') return revoke(env, req);
    if (p === '/oauth/approve') {
      const ask = await open(env.DB, 'ask', req), f = await req.formData();
      if (!ask || ask.n !== f.get('n') || req.headers.get('origin') !== url.origin) throw new Oops(400, 'Подключение устарело. Начните его в своей программе ещё раз.');
      return login(env, url, { name: ask.name, host: ask.host, client: ask.client, redirect: ask.redirect, state: ask.state, challenge: ask.challenge, mode: f.get('mode') === 'read' ? 'read' : 'write' });
    }
  }
  let ipa = p.match(/^\/i\/([\w-]{40,2000})\/app\.ipa$/);
  if (ipa && (req.method === 'GET' || req.method === 'HEAD')) return serveIpa(env, ipa[1], req);
  const mac = p.match(/^\/live\/mac\/([0-9a-f]{10})$/);
  if (mac) return req.headers.get('upgrade') === 'websocket' ? enterRoom(env, mac[1], 'mac') : new Response(null, { status: 426 });
  if (p === '/setup') return setup(env, url);
  if (p === '/setup/done') return setupDone(env, url, req);
  if (p === '/login') return login(env, url);
  if (p === '/auth/callback') return callback(env, url, req);
  if (p === '/api/tg' && post) return json(await hook(env, K, LIB, req));
  if (p === '/app/login') return appLogin(env, K, await open(env.DB, 'me', req), url, req, { seal, drop });
  if (p.startsWith('/app/')) return appFile(env, p, req);
  if (p === '/api/app/token' && post) return json(await appToken(env, K, await req.json().catch(() => ({}))));
  // Приложение приходит со своим ключом, поэтому адрес страницы у него не проверяем
  const phone = bearer(req);
  if (!phone && post && req.headers.get('origin') !== url.origin) throw new Oops(403, 'Запрос с чужого сайта.');
  const own = phone && await device(env, K, phone);
  if (p === '/api/logout' && post && own) { await env.DB.prepare('DELETE FROM apps WHERE id=?').bind(own.app).run(); return json({ ok: true }); }
  if (p === '/api/logout' && post) return json({ ok: true }, 200, { 'set-cookie': drop('me') });

  const me = own || await open(env.DB, 'me', req);
  const app = await getConf(env.DB, 'app');
  if (p === '/api/me') {
    if (!me) return json({ ready: !!app, user: null });
    const isAdmin = (await getConf(env.DB, 'admin')) === String(me.id);
    return json({ ready: !!app, user: { login: me.login, avatar: me.avatar, admin: isAdmin }, tg: await tgState(env, me.id), install: `${web(env)}/apps/${JSON.parse(app).slug}/installations/new` });
  }
  // Сайт открыли внутри Telegram: Telegram сам подтверждает, кто это
  if (p === '/api/telegram/enter' && post) {
    const d = await req.json().catch(() => ({})), u = await enter(env, K, me, d.data, d.link === true);
    return json({ ok: true }, 200, u ? { 'set-cookie': await session(env, u) } : {});
  }
  if (p === '/api/cloud') return json(await cloud(), 200, { 'cache-control': 'public, max-age=60' });
  if (!me) throw new Oops(401, 'Войдите через GitHub.');
  if ((await env.DB.prepare('SELECT blocked FROM users WHERE id=?').bind(me.id).first())?.blocked) throw new Oops(403, 'Доступ к сервису закрыт владельцем.');
  // Без бота сервис не работает. Владельцу открыта админка, чтобы он мог всё починить
  if (!/^\/api\/(telegram|admin|account)/.test(p)) { const s = await tgState(env, me.id); if (s.bot && s.must && !s.on) throw new Oops(428, 'Сначала привяжите бота в Telegram. Обновите страницу.'); }

  // Картинки и другие файлы из ZIP идут на GitHub насквозь, сервер их не разбирает
  if (p === '/api/app/zip' && post) {
    const pr = await env.DB.prepare('SELECT repo FROM projects WHERE id=? AND user_id=?').bind(url.searchParams.get('project'), me.id).first(); if (!pr) throw new Oops(404, 'Проект не найден.');
    if (!(+req.headers.get('content-length') <= 12e6)) throw new Oops(400, 'Архив больше 12 МБ. Загрузите его на сайте.');
    return json(await importZip(env, me, pr.repo, await req.arrayBuffer(), url.searchParams.get('name') || 'ZIP'));
  }
  if (p === '/api/code/blob' && post) return json(await importBlob(env, me, url.searchParams.get('repo'), req));
  const body = post ? await req.json().catch(() => ({})) : null;
  if (p === '/api/apps') return json((await env.DB.prepare('SELECT id,name,created,seen FROM apps WHERE user_id=? ORDER BY seen DESC').bind(me.id).all()).results.map(a => ({ ...a, here: a.id === me.app })));
  if (p === '/api/apps/delete' && post) { await env.DB.prepare('DELETE FROM apps WHERE id=? AND user_id=?').bind(String(body.id), me.id).run(); return json({ ok: true }); }
  // Инструменты и инструкции приложение открывает как страницы сайта. Вход для них передаём прямо в приложение, а не ссылкой
  if (p === '/api/app/web' && post && me.app) return json({ name: '__Host-me', value: /=([^;]+)/.exec(await session(env, me))[1] });
  if ((p === '/api/ai/task' || p === '/api/ai/plan') && post) {
    const x = await env.DB.prepare('SELECT * FROM projects WHERE id=? AND user_id=?').bind(String(body.project), me.id).first(); if (!x) throw new Oops(404, 'Проект не найден.');
    const pr = { ...JSON.parse(x.settings), repo: x.repo };
    if (p === '/api/ai/plan') return json(await plan(env, me, pr, { answer: String(body.answer || '').slice(0, 7e5), open: String(body.open || '') }));
    return json({ text: await taskText(env, me, pr, body.build ? await buildState(env, me, String(body.build)) : null, String(body.want || '').slice(0, 4000)) });
  }
  if (p === '/api/aasa') return json(await aasa(url.searchParams.get('host')));
  if (p === '/api/detect') return json(await detect(env, me, url.searchParams.get('repo')));
  if (p === '/api/projects') return json(post ? await saveProject(env, me, body) : (await env.DB.prepare(PROJECTS + ' ORDER BY COALESCE(b.created, p.updated) DESC').bind(me.id).all()).results.map(showProject));
  const icon = p.match(/^\/api\/projects\/([\w-]{1,40})\/icon$/); if (icon) return appIcon(env, me, icon[1]);
  if (p === '/api/projects/delete' && post) {
    await env.DB.batch([env.DB.prepare('DELETE FROM builds WHERE user_id=? AND project_id=?').bind(me.id, String(body.id)), env.DB.prepare('DELETE FROM projects WHERE user_id=? AND id=?').bind(me.id, String(body.id))]);
    return json({ ok: true });
  }
  if (p === '/api/starter' && post) return json(await starter(env, me, body));
  if (p === '/api/code/import' && post) return json(await importFiles(env, me, body));
  if (p === '/api/telegram/link' && post) return json(await linkUser(env, K, me));
  if (p === '/api/telegram/off' && post) { await forget(env, me.id); return json({ ok: true }); }
  if (p.startsWith('/api/code/')) {
    const pr = await env.DB.prepare('SELECT repo FROM projects WHERE id=? AND user_id=?').bind(String(post ? body.project : url.searchParams.get('project')), me.id).first();
    if (!pr) throw new Oops(404, 'Проект не найден.');
    if (p === '/api/code/zip') {
      const h = await head(env, me, pr.repo), r = h.sha && await gh(env, me.t, `/repos/${pr.repo}/zipball/${h.sha}`);
      if (!r?.ok) throw new Oops(502, 'GitHub не отдал код. Попробуйте ещё раз.');
      return new Response(r.body, { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${pr.repo.split('/')[1].replace(/[^\w.-]/g, '')}.zip"`, 'cache-control': 'no-store' } });
    }
    if (p === '/api/code/head') return json({ sha: (await head(env, me, pr.repo)).sha });
    if (p === '/api/code/files') return json(await listFiles(env, me, pr.repo));
    if (p === '/api/code/file') return json(await readFile(env, me, pr.repo, url.searchParams.get('sha')));
    if (p === '/api/code/versions') return json(await versions(env, me, pr.repo));
    if (p === '/api/code/save' && post) return json(await saveFiles(env, me, pr.repo, body));
    if (p === '/api/code/restore' && post) return json(await restore(env, me, pr.repo, body.sha));
  }
  if (p === '/api/agents') return json((await env.DB.prepare('SELECT id,name,host,mode,created,used,calls FROM agents WHERE user_id=? AND access IS NOT NULL ORDER BY used DESC').bind(me.id).all()).results);
  if (p === '/api/agents/delete' && post) { await env.DB.prepare('DELETE FROM agents WHERE id=? AND user_id=?').bind(String(body.id), me.id).run(); return json({ ok: true }); }
  if (p === '/api/storage') return json(await storage(env, me));
  if (p === '/api/storage/delete' && post) return json(await dropFile(env, me, body));
  if (p === '/api/account/delete' && post) {
    await env.DB.batch(['builds', 'projects', 'agents', 'apps', ...MINE].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id=?`).bind(me.id)));
    if ((await getConf(env.DB, 'admin')) !== String(me.id)) await env.DB.prepare('DELETE FROM users WHERE id=? AND blocked=0').bind(me.id).run();
    return json({ ok: true }, 200, { 'set-cookie': drop('me') });
  }
  const room = p.match(/^\/api\/live\/([0-9a-f]{10})$/);
  if (room) {
    if (req.headers.get('upgrade') !== 'websocket' || (!me.app && req.headers.get('origin') !== url.origin)) throw new Oops(400, 'Откройте показ со страницы сервиса.');
    const b = await myBuild(env, me, room[1]); if (!JSON.parse(b.settings || '{}').sim?.live) throw new Oops(409, 'Это обычная сборка.');
    return enterRoom(env, b.id, 'view');
  }
  if (p === '/api/signs' && !post) return json((await env.DB.prepare('SELECT build_id id, name, at+864e5 until FROM remind WHERE user_id=? ORDER BY at').bind(me.id).all()).results);
  if (p === '/api/signs') {
    const id = String(body.id || '');
    if (body.drop) await env.DB.prepare('DELETE FROM remind WHERE build_id=? AND user_id=?').bind(id, me.id).run();
    else {
      const x = await env.DB.prepare('SELECT name FROM remind WHERE build_id=?1 AND user_id=?2 UNION SELECT name FROM builds WHERE id=?1 AND user_id=?2').bind(id, me.id).first(); if (!x) throw new Oops(404, 'Сборка не найдена.');
      await env.DB.batch([env.DB.prepare('INSERT INTO remind (build_id,user_id,name,at) VALUES (?,?,?,?) ON CONFLICT(build_id) DO UPDATE SET at=excluded.at, sent=NULL').bind(id, me.id, x.name, Date.now() + 6 * 864e5),
        env.DB.prepare('DELETE FROM remind WHERE user_id=?1 AND build_id<>?2 AND build_id IN (SELECT id FROM builds WHERE project_id=(SELECT project_id FROM builds WHERE id=?2))').bind(me.id, id)]);
    }
    return json({ ok: true });
  }
  if (p === '/api/repos') return json(await repos(env, me));
  if (p === '/api/builds' && post) return json(await startBuild(env, me, body));
  if (p === '/api/builds') return json((await env.DB.prepare(`SELECT *, ${NUM} FROM builds b WHERE user_id=? ORDER BY created DESC LIMIT 50`).bind(me.id).all()).results.map(show));
  let m = p.match(/^\/api\/builds\/([0-9a-f]{10})(?:\/(cancel|ipa|app\.ipa|screens|preview|link|log|wait))?$/);
  if (m) {
    if (!m[2]) return json(await buildState(env, me, m[1]));
    if (m[2] === 'link') { if (!post) throw new Oops(405, 'Не найдено.'); return json(await installLink(env, me, m[1], url.origin)); }
    if (m[2] === 'wait') return appWait(env, me, m[1], url.searchParams.get('was'), +env.WAIT_MS || undefined);
    if (m[2] === 'app.ipa') return openIpa(env, me, m[1], req.method === 'HEAD');
    if (m[2] === 'log') return json(await stepLogs(env, me, m[1]));
    if (m[2] !== 'cancel') return file(env, me, m[1], m[2]);
    if (post) { await stop(env, me, m[1]); return json({ ok: true }); }
  }
  if (p.startsWith('/api/admin')) {
    if ((await getConf(env.DB, 'admin')) !== String(me.id)) throw new Oops(403, 'Только для владельца.');
    if (p === '/api/admin') return json(await admin(env));
    if (p === '/api/admin/telegram' && post) return json(await setBot(env, K, url.origin, body));
    if (p === '/api/admin/block' && post) {
      const b = body;
      if (b.id === me.id) throw new Oops(400, 'Себя закрыть нельзя.');
      await env.DB.prepare('UPDATE users SET blocked=? WHERE id=?').bind(b.on ? 1 : 0, b.id).run();
      return json({ ok: true });
    }
  }
  throw new Oops(404, 'Не найдено.');
}

export const LiveRoom = liveRoom(K);
export default {
  async scheduled(_, env, ctx) { ctx.waitUntil(init(env.DB).then(() => tick(env, K, LIB)).catch(e => console.error(e.stack || e))); },
  async fetch(req, env) {
    try { return await route(req, env); } catch (e) {
      const status = e instanceof Oops ? e.status : 500;
      if (status === 500) console.error(e.stack || e);
      const message = status === 500 ? 'Внутренняя ошибка сервиса. Попробуйте ещё раз.' : e.message;
      if (new URL(req.url).pathname.startsWith('/api/')) return json({ error: message }, status);
      if (/^\/mcp\/?$/.test(new URL(req.url).pathname)) return json({ jsonrpc: '2.0', id: null, error: { code: -32000, message } }, status);
      return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Coder Verifure</title><link rel="icon" href="/logo-32.png"><link rel="stylesheet" href="/plain.css"><main class="wrap narrow stack" style="align-content:start"><h1>Не получилось</h1><p>${esc(message)}</p><a class="btn" href="/">На главную</a></main></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
  },
};
