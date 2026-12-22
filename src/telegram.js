// Сообщения в Telegram: сборка готова, упала, скоро закончится подпись.
// Проверяет сборки сам Cloudflare раз в две минуты, поэтому страницу можно закрыть.
import { Oops } from './github.js';

export const TG_SQL = [
  `CREATE TABLE IF NOT EXISTS tg (user_id INTEGER PRIMARY KEY, chat INTEGER, code TEXT, exp INTEGER)`,
  `CREATE TABLE IF NOT EXISTS watch (build_id TEXT PRIMARY KEY, user_id INTEGER, box TEXT, told INTEGER DEFAULT 0, seen INTEGER DEFAULT 0, exp INTEGER)`,
  `CREATE TABLE IF NOT EXISTS remind (build_id TEXT PRIMARY KEY, user_id INTEGER, name TEXT, at INTEGER)`,
];
const DAY = 864e5, esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

async function bot(env, K) {
  const v = (await env.DB.prepare("SELECT v FROM config WHERE k='tg'").first())?.v;
  if (!v) return null;
  const c = JSON.parse(v);
  return { ...c, ...await K.unpack(env.DB, 'tg', c.box) };
}
async function call(env, token, method, data) {
  const r = await fetch(`${env.TG_API || 'https://api.telegram.org'}/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data ?? {}), signal: AbortSignal.timeout(10000) });
  return { status: r.status, ...await r.json().catch(() => ({ ok: false })) };
}
async function say(env, b, user, chat, text, buttons) {
  const r = await call(env, b.token, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}) });
  // Человек заблокировал бота: больше не пишем
  if (r.status === 403 && user) await forget(env, user);
  return r.ok;
}
export const forget = (env, user) => env.DB.batch(['tg', 'watch', 'remind'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id=?`).bind(user)));

export async function tgState(env, user) {
  const v = (await env.DB.prepare("SELECT v FROM config WHERE k='tg'").first())?.v;
  if (!v) return { bot: null, on: false };
  return { bot: JSON.parse(v).name, on: !!(await env.DB.prepare('SELECT chat FROM tg WHERE user_id=?').bind(user).first())?.chat };
}
// ---------- владелец подключает бота ----------
export async function setBot(env, K, origin, body) {
  if (body.off) {
    const b = await bot(env, K);
    if (b) await call(env, b.token, 'deleteWebhook').catch(() => {});
    await env.DB.batch(['DELETE FROM config WHERE k=\'tg\'', 'DELETE FROM tg', 'DELETE FROM watch', 'DELETE FROM remind'].map(q => env.DB.prepare(q)));
    return { bot: null };
  }
  const token = String(body.token || '').trim();
  if (!/^\d{5,14}:[\w-]{30,60}$/.test(token)) throw new Oops(400, 'Это не похоже на ключ бота. BotFather присылает его в виде 123456789:AAE…');
  const me = await call(env, token, 'getMe').catch(() => ({}));
  if (!me.ok) throw new Oops(400, 'Telegram не принял ключ. Скопируйте его из BotFather ещё раз.');
  const secret = K.rand(24);
  const hook = await call(env, token, 'setWebhook', { url: `${origin}/api/tg`, secret_token: secret, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true }).catch(() => ({}));
  if (!hook.ok) throw new Oops(502, 'Telegram не подключил бота. Попробуйте через минуту.');
  const old = await env.DB.prepare("SELECT v FROM config WHERE k='tg'").first(), name = me.result.username;
  // Другой бот не может писать людям, которые нажали Start у прежнего
  if (old && JSON.parse(old.v).name !== name) await env.DB.prepare('DELETE FROM tg').run();
  await env.DB.prepare("INSERT INTO config (k,v) VALUES ('tg',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify({ name, origin, box: await K.pack(env.DB, 'tg', { token, secret }) })).run();
  return { bot: name };
}
// ---------- человек подключает сообщения ----------
export async function linkUser(env, K, user) {
  const s = await tgState(env, user);
  if (!s.bot) throw new Oops(409, 'Владелец ещё не подключил бота.');
  const code = K.rand(16);
  await env.DB.prepare('INSERT INTO tg (user_id,code,exp) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET code=excluded.code, exp=excluded.exp').bind(user, code, Date.now() + 9e5).run();
  return { url: `https://t.me/${s.bot}?start=${code}` };
}
export async function hook(env, K, req) {
  const b = await bot(env, K);
  if (!b || req.headers.get('x-telegram-bot-api-secret-token') !== b.secret) throw new Oops(403, 'Не найдено.');
  const u = await req.json().catch(() => ({})), m = u.message, q = u.callback_query;
  if (m?.chat?.type === 'private') {
    const chat = m.chat.id, code = /^\/start ([0-9a-f]{32})$/.exec(m.text || '')?.[1];
    if (code) {
      const r = await env.DB.prepare('UPDATE tg SET chat=?, code=NULL, exp=NULL WHERE code=? AND exp>?').bind(chat, code, Date.now()).run();
      await say(env, b, 0, chat, r.meta.changes ? '<b>Готово, сообщения включены.</b>\nНапишу, когда IPA будет готов или сборка упадёт. Выключить: /stop' : 'Ссылка устарела. Откройте «Настройки» в Coder Verifure и нажмите «Подключить Telegram» ещё раз.');
    } else if (/^\/stop\b/.test(m.text || '')) {
      for (const x of (await env.DB.prepare('SELECT user_id FROM tg WHERE chat=?').bind(chat).all()).results) await forget(env, x.user_id);
      await say(env, b, 0, chat, 'Сообщения выключены.');
    } else await say(env, b, 0, chat, 'Я сообщаю о сборках. Подключить можно в настройках Coder Verifure.', [[{ text: 'Открыть настройки', url: `${b.origin}/settings/` }]]);
  }
  const id = /^r:([0-9a-f]{10})$/.exec(q?.data || '')?.[1];
  if (q) {
    const own = id && await env.DB.prepare('SELECT b.id, b.name, b.user_id FROM builds b JOIN tg t ON t.user_id=b.user_id WHERE b.id=? AND t.chat=?').bind(id, q.from.id).first();
    if (own) {
      await env.DB.prepare('INSERT INTO remind (build_id,user_id,name,at) VALUES (?,?,?,?) ON CONFLICT(build_id) DO UPDATE SET at=excluded.at').bind(own.id, own.user_id, own.name, Date.now() + 6 * DAY).run();
      // У одного приложения одно напоминание: новая установка заменяет старую
      await env.DB.prepare('DELETE FROM remind WHERE user_id=? AND build_id<>? AND build_id IN (SELECT id FROM builds WHERE project_id=(SELECT project_id FROM builds WHERE id=?))').bind(own.user_id, own.id, own.id).run();
    }
    await call(env, b.token, 'answerCallbackQuery', { callback_query_id: q.id, text: own ? 'Напомню через 6 дней' : 'Этой сборки уже нет' });
    if (own && q.message) await call(env, b.token, 'editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: { inline_keyboard: [[{ text: 'Открыть сборку', url: `${b.origin}/builds/?id=${own.id}` }]] } });
  }
  return { ok: true };
}
// ---------- слежение за сборками ----------
export async function watch(env, K, me, id) {
  if (!(await env.DB.prepare('SELECT chat FROM tg WHERE user_id=?').bind(me.id).first())?.chat) return;
  await env.DB.prepare('INSERT OR REPLACE INTO watch (build_id,user_id,box,exp) VALUES (?,?,?,?)').bind(id, me.id, await K.pack(env.DB, 'watch', { t: me.t }), Date.now() + 4 * 36e5).run();
}
export async function tick(env, K, buildState) {
  const now = Date.now();
  await env.DB.prepare('DELETE FROM watch WHERE exp<?').bind(now).run();
  const list = (await env.DB.prepare('SELECT w.*, t.chat, b.name FROM watch w JOIN tg t ON t.user_id=w.user_id AND t.chat IS NOT NULL JOIN users u ON u.id=w.user_id AND u.blocked=0 JOIN builds b ON b.id=w.build_id ORDER BY w.seen LIMIT 5').all()).results;
  const due = (await env.DB.prepare('SELECT r.*, t.chat FROM remind r JOIN tg t ON t.user_id=r.user_id AND t.chat IS NOT NULL WHERE r.at<? LIMIT 5').bind(now).all()).results;
  if (!list.length && !due.length) return;
  const b = await bot(env, K);
  if (!b) return;
  const done = id => env.DB.prepare('DELETE FROM watch WHERE build_id=?').bind(id).run();
  for (const w of list) {
    await env.DB.prepare('UPDATE watch SET seen=? WHERE build_id=?').bind(now, w.build_id).run();
    const open = { text: 'Открыть сборку', url: `${b.origin}/builds/?id=${w.build_id}` }, name = esc(w.name);
    try {
      const s = await buildState(env, { id: w.user_id, t: (await K.unpack(env.DB, 'watch', w.box)).t }, w.build_id);
      const end = ['success', 'failure', 'cancelled'].includes(s.status);
      if (end) await done(w.build_id);
      if (s.files?.ipa && !w.told) {
        if (!end) await env.DB.prepare('UPDATE watch SET told=1 WHERE build_id=?').bind(w.build_id).run();
        await say(env, b, w.user_id, w.chat, `✅ <b>${name}</b>: IPA готов, можно ставить на iPhone.`, [[{ text: 'Установить', url: `${b.origin}/builds/?id=${w.build_id}&install=1` }], [{ text: 'Уже поставил, напомнить о подписи', callback_data: `r:${w.build_id}` }]]);
      } else if (s.status === 'failure' && !w.told) await say(env, b, w.user_id, w.chat, `❌ <b>${name}</b>: ${esc(s.why?.title || 'сборка не удалась')}.\n${esc(s.why?.text)}`, [[open]]);
    } catch (e) {
      if (e.status !== 401 && e.status !== 404) { console.error('telegram', e.message); continue; }
      await done(w.build_id);
      if (e.status === 401 && !w.told) await say(env, b, w.user_id, w.chat, `<b>${name}</b>: вход в GitHub закончился, поэтому итог сборки я не вижу. Откройте её сами.`, [[open]]);
    }
  }
  for (const r of due) {
    await env.DB.prepare('DELETE FROM remind WHERE build_id=?').bind(r.build_id).run();
    await say(env, b, r.user_id, r.chat, `⏳ <b>${esc(r.name)}</b>: завтра закончится подпись, и приложение перестанет открываться.\n\nВключите Loopback, откройте siboot и нажмите Refresh на вкладке My apps. Не удаляйте приложение, иначе пропадут данные.`, [[{ text: 'Как обновить', url: `${b.origin}/install/` }], [{ text: 'Обновил, напомнить снова', callback_data: `r:${r.build_id}` }]]);
  }
}
