// Связь с Telegram: подключение бота, привязка людей, доступ к GitHub для бота, слежение за сборками.
import { Oops, web } from './github.js';

export const VER = 4; // меняется, когда боту нужны новые команды или виды событий
export const TG_SQL = [
  `CREATE TABLE IF NOT EXISTS tg (user_id INTEGER PRIMARY KEY, chat INTEGER, code TEXT, exp INTEGER)`,
  `CREATE TABLE IF NOT EXISTS tgbox (user_id INTEGER PRIMARY KEY, box TEXT, gh_exp INTEGER, busy INTEGER, st TEXT, prefs TEXT)`,
  `CREATE TABLE IF NOT EXISTS watch (build_id TEXT PRIMARY KEY, user_id INTEGER, box TEXT, told INTEGER DEFAULT 0, seen INTEGER DEFAULT 0, exp INTEGER)`,
  `CREATE TABLE IF NOT EXISTS live (build_id TEXT PRIMARY KEY, user_id INTEGER, chat INTEGER, mid INTEGER, data TEXT)`,
  `CREATE TABLE IF NOT EXISTS remind (build_id TEXT PRIMARY KEY, user_id INTEGER, name TEXT, at INTEGER)`,
];
export const MINE = ['tg', 'tgbox', 'watch', 'live', 'remind'];
export const forget = (env, user) => env.DB.batch(MINE.map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id=?`).bind(user)));

// ---------- запросы к Telegram ----------
const conf = async env => { const v = (await env.DB.prepare("SELECT v FROM config WHERE k='tg'").first())?.v; return v ? JSON.parse(v) : null; };
const put = (env, c) => env.DB.prepare("INSERT INTO config (k,v) VALUES ('tg',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify(c)).run();
const base = env => env.TG_API || 'https://api.telegram.org';
export async function getBot(env, K) { const c = await conf(env); return c && { ...c, ...await K.unpack(env.DB, 'tg', c.box) }; }
export async function call(env, b, method, data = {}) {
  const form = data instanceof FormData;
  const r = await fetch(`${base(env)}/bot${b.token}/${method}`, { method: 'POST', ...(form ? { body: data } : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }), signal: AbortSignal.timeout(form ? 60000 : 12000) }).catch(e => ({ status: 0, json: async () => ({ ok: false, description: e.message }) }));
  const d = { status: r.status, ...await r.json().catch(() => ({ ok: false })) };
  if (!d.ok && !/not modified/.test(d.description || '')) console.error('telegram', method, d.status, d.description);
  return d;
}
export async function tgFile(env, b, id, max) {
  const f = await call(env, b, 'getFile', { file_id: id });
  if (!f.ok) throw new Oops(400, 'Telegram не отдал файл. Боту можно прислать файл до 20 МБ.');
  if (f.result.file_size > max) throw new Oops(400, `Файл больше ${Math.round(max / 1048576)} МБ. Загрузите его на сайте.`);
  const r = await fetch(`${base(env)}/file/bot${b.token}/${f.result.file_path}`, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Oops(502, 'Telegram не отдал файл. Пришлите его ещё раз.');
  return r.arrayBuffer();
}
// Обычный текст для случая, когда RichMessage не прошёл
export const plain = h => h.replace(/<(br|\/p|\/h\d|\/li|\/tr|\/summary|\/pre|hr\/?)>/g, '\n').replace(/<\/t[dh]>/g, '  ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim().slice(0, 4000);
/** Отправить RichMessage. edit: номер сообщения, которое нужно заменить на месте */
export async function rich(env, b, chat, html, kb, { edit, user } = {}) {
  const rich_message = { html, skip_entity_detection: true }, reply_markup = kb?.length ? { inline_keyboard: kb } : undefined;
  if (edit) { const r = await call(env, b, 'editMessageText', { chat_id: chat, message_id: edit, rich_message, reply_markup }); if (r.ok || /not modified/.test(r.description || '')) return r; }
  let r = await call(env, b, 'sendRichMessage', { chat_id: chat, rich_message, reply_markup });
  if (!r.ok && r.status !== 403 && r.status !== 429) r = await call(env, b, 'sendMessage', { chat_id: chat, text: plain(html), link_preview_options: { is_disabled: true }, reply_markup });
  // Человек заблокировал бота: больше не пишем, а сайт попросит подключиться снова
  if (r.status === 403 && user) await forget(env, user);
  return r;
}

// ---------- владелец подключает бота ----------
const COMMANDS = [['menu', 'Главное меню'], ['run', 'Собрать приложение'], ['desk', 'Пульт: все проекты сразу'], ['new', 'Новый проект'], ['builds', 'Последние сборки'], ['app', 'Приложение для iPhone'], ['signs', 'Сроки подписи на iPhone'], ['tools', 'Инструменты'], ['settings', 'Что присылать'], ['help', 'Как всё устроено']];
async function install(env, b) {
  const h = await call(env, b, 'setWebhook', { url: `${b.origin}/api/tg`, secret_token: b.secret, allowed_updates: ['message', 'callback_query', 'widget_query'] });
  if (!h.ok) return false;
  await Promise.all([
    call(env, b, 'setMyCommands', { commands: COMMANDS.map(([command, description]) => ({ command, description })), scope: { type: 'all_private_chats' } }),
    call(env, b, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Студия', web_app: { url: `${b.origin}/` } } }),
    call(env, b, 'setMyShortDescription', { short_description: 'Собирает приложения для iPhone на Mac и присылает готовый IPA.' }),
    call(env, b, 'setMyDescription', { description: 'Coder Verifure собирает ваше приложение для iPhone на настоящем Mac.\n\nПрямо в чате: запуск сборки, готовый IPA файлом, снимки экрана, ошибки простыми словами, правка кода, версии и напоминания о подписи.\n\nНажмите «Старт».' }),
  ]);
  return true;
}
export async function setBot(env, K, origin, body) {
  const old = await conf(env);
  if (body.off) {
    if (old) await call(env, await getBot(env, K), 'deleteWebhook');
    await env.DB.batch(["DELETE FROM config WHERE k='tg'", ...MINE.map(t => `DELETE FROM ${t}`)].map(q => env.DB.prepare(q)));
    return { bot: null };
  }
  if (typeof body.must === 'boolean') { if (!old) throw new Oops(409, 'Сначала подключите бота.'); await put(env, { ...old, must: body.must }); return { bot: old.name, must: body.must }; }
  const token = String(body.token || '').trim();
  if (!/^\d{5,14}:[\w-]{30,60}$/.test(token)) throw new Oops(400, 'Это не похоже на ключ бота. BotFather присылает его в виде 123456789:AAE…');
  const me = await call(env, { token }, 'getMe');
  if (!me.ok) throw new Oops(400, 'Telegram не принял ключ. Скопируйте его из BotFather ещё раз.');
  const secret = K.rand(24), name = me.result.username;
  if (!await install(env, { token, secret, origin })) throw new Oops(502, 'Telegram не подключил бота. Попробуйте через минуту.');
  // Другой бот не может писать людям, которые нажали Start у прежнего
  if (old && old.name !== name) await env.DB.prepare('DELETE FROM tg').run();
  await put(env, { name, origin, ver: VER, must: old?.must ?? true, box: await K.pack(env.DB, 'tg', { token, secret }) });
  return { bot: name, must: old?.must ?? true };
}
/** После обновления сервиса бот сам получает новые команды и события */
export async function upgrade(env, K) {
  const c = await conf(env);
  if (!c || c.ver === VER) return;
  if (await install(env, await getBot(env, K))) await put(env, { ...c, ver: VER, must: c.must ?? true });
}

// ---------- привязка человека ----------
export async function tgState(env, user) {
  const c = await conf(env);
  if (!c) return { bot: null, on: false, must: false };
  return { bot: c.name, on: !!(await env.DB.prepare('SELECT chat FROM tg WHERE user_id=?').bind(user).first())?.chat, must: c.must !== false };
}
export async function linkUser(env, K, me) {
  const s = await tgState(env, me.id);
  if (!s.bot) throw new Oops(409, 'Владелец ещё не подключил бота.');
  await keepAccess(env, K, me);
  const code = K.rand(16);
  await env.DB.prepare('INSERT INTO tg (user_id,code,exp) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET code=excluded.code, exp=excluded.exp').bind(me.id, code, Date.now() + 9e5).run();
  return { url: `https://t.me/${s.bot}?start=${code}`, app: `tg://resolve?domain=${s.bot}&start=${code}` };
}
/** Один чат Telegram работает с одним аккаунтом GitHub: с тем, который подключили последним */
export async function join(env, user, chat) {
  await env.DB.batch([env.DB.prepare('UPDATE tg SET chat=NULL WHERE chat=? AND user_id<>?').bind(chat, user), env.DB.prepare('INSERT INTO tg (user_id,chat) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET chat=excluded.chat, code=NULL, exp=NULL').bind(user, chat)]);
}
// ---------- доступ к GitHub для бота ----------
export async function keepAccess(env, K, me) {
  if (!me.t) return;
  await env.DB.prepare('INSERT INTO tgbox (user_id,box,gh_exp) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET box=excluded.box, gh_exp=excluded.gh_exp, busy=NULL').bind(me.id, await K.pack(env.DB, 'tgbox', { t: me.t, r: me.r || null }), me.e || null).run();
}
const GONE = 'Доступ к GitHub закончился. Откройте сайт и войдите через GitHub ещё раз.';
export async function access(env, K, user) {
  const load = () => env.DB.prepare('SELECT x.*, u.login, u.avatar, u.blocked FROM tgbox x JOIN users u ON u.id=x.user_id WHERE x.user_id=?').bind(user).first();
  let row = await load();
  if (row?.blocked) throw new Oops(403, 'Доступ к сервису закрыт владельцем.');
  if (!row?.box) throw new Oops(401, GONE);
  const open = r => K.unpack(env.DB, 'tgbox', r.box), fresh = r => !r.gh_exp || r.gh_exp > Date.now() + 2e5;
  let box = await open(row);
  if (!fresh(row)) {
    if (!box.r) throw new Oops(401, GONE);
    // Ключ продления одноразовый: два запроса сразу не должны потратить его дважды
    const got = await env.DB.prepare('UPDATE tgbox SET busy=? WHERE user_id=? AND (busy IS NULL OR busy<?)').bind(Date.now(), user, Date.now() - 15000).run();
    if (!got.meta.changes) { for (let i = 0; i < 8 && !fresh(row); i++) { await new Promise(r => setTimeout(r, 700)); row = await load(); } if (!row?.box || !fresh(row)) throw new Oops(502, 'GitHub продлевает доступ. Попробуйте через минуту.'); box = await open(row); }
    else {
      const app = await K.getApp(env), r = await fetch(`${web(env)}/login/oauth/access_token`, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'coder-verifure' }, body: JSON.stringify({ client_id: app.client_id, client_secret: app.client_secret, grant_type: 'refresh_token', refresh_token: box.r }) }), t = await r.json().catch(() => ({}));
      if (t.error) { await env.DB.prepare('UPDATE tgbox SET box=NULL, busy=NULL WHERE user_id=?').bind(user).run(); throw new Oops(401, GONE); }
      if (!t.access_token) { await env.DB.prepare('UPDATE tgbox SET busy=NULL WHERE user_id=?').bind(user).run(); throw new Oops(502, 'GitHub не продлил доступ. Попробуйте через минуту.'); }
      box = { t: t.access_token, r: t.refresh_token || box.r }; row.gh_exp = t.expires_in ? Date.now() + t.expires_in * 1000 : null;
      await keepAccess(env, K, { id: user, ...box, e: row.gh_exp });
    }
  }
  return { id: user, login: row.login, avatar: row.avatar, t: box.t, r: box.r, e: row.gh_exp };
}
// ---------- вход на сайт изнутри Telegram ----------
const hmac = async (key, text) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', typeof key === 'string' ? new TextEncoder().encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), new TextEncoder().encode(text)));
export async function whoInTelegram(env, K, data) {
  const b = await getBot(env, K), q = new URLSearchParams(String(data || '').slice(0, 8000)), hash = q.get('hash') || ''; q.delete('hash');
  if (!b || !/^[0-9a-f]{64}$/.test(hash)) throw new Oops(400, 'Telegram не подтвердил вход.');
  const sum = await hmac(await hmac('WebAppData', b.token), [...q].map(([k, v]) => `${k}=${v}`).sort().join('\n'));
  let diff = 0; hash.match(/../g).forEach((h, i) => { diff |= parseInt(h, 16) ^ sum[i]; });
  if (diff || Date.now() / 1000 - +q.get('auth_date') > 6 * 3600) throw new Oops(400, 'Вход из Telegram устарел. Откройте приложение из бота ещё раз.');
  return JSON.parse(q.get('user') || '{}').id;
}
export async function enter(env, K, me, data, link) {
  const id = await whoInTelegram(env, K, data);
  if (!id) throw new Oops(400, 'Telegram не подтвердил вход.');
  // Привязываем только по нажатию кнопки, где человек видит имя своего Telegram
  if (me) { if (link) { await keepAccess(env, K, me); await join(env, me.id, id); } return null; }
  const row = await env.DB.prepare('SELECT user_id FROM tg WHERE chat=?').bind(id).first();
  if (!row) throw new Oops(404, 'Этот Telegram ещё не привязан.');
  return access(env, K, row.user_id);
}
// ---------- слежение ----------
export async function watch(env, K, me, id) {
  if (!(await env.DB.prepare('SELECT chat FROM tg WHERE user_id=?').bind(me.id).first())?.chat) return;
  await env.DB.prepare('INSERT OR REPLACE INTO watch (build_id,user_id,box,exp) VALUES (?,?,?,?)').bind(id, me.id, await K.pack(env.DB, 'watch', { t: me.t }), Date.now() + 4 * 36e5).run();
}
