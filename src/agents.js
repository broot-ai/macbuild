// Вход ИИ-агентов (OAuth 2.1 для MCP). У каждого агента свой доступ к GitHub, который хранится
// зашифрованным: ключ лежит только внутри токена самого агента, в базе есть лишь отпечатки токенов.
import { Oops, web, ghJson } from './github.js';
const te = new TextEncoder(), td = new TextDecoder();
const HOUR = 36e5, DAY = 864e5;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = s => Uint8Array.from(s.match(/../g) ?? [], x => parseInt(x, 16));
const rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', te.encode(s)));
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const key = dek => crypto.subtle.importKey('raw', unhex(dek), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function lock(dek, data) { const iv = crypto.getRandomValues(new Uint8Array(12)); return hex(iv) + hex(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(dek), te.encode(JSON.stringify(data)))); }
async function unlock(dek, s) { const b = unhex(s); return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await key(dek), b.slice(12)))); }

export const AGENT_SQL = `CREATE TABLE IF NOT EXISTS agents (id TEXT PRIMARY KEY, user_id INTEGER, login TEXT, name TEXT, host TEXT, mode TEXT, client TEXT, redirect TEXT, challenge TEXT, code TEXT, code_exp INTEGER, access TEXT, access_exp INTEGER, refresh TEXT, prev TEXT, prev_exp INTEGER, box TEXT, gh_exp INTEGER, busy INTEGER, created INTEGER, used INTEGER, calls INTEGER DEFAULT 0)`;

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': 'www-authenticate' };
export const cors = r => { const h = new Headers(r.headers); for (const [k, v] of Object.entries(CORS)) h.set(k, v); return new Response(r.body, { status: r.status, headers: h }); };
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });
const oauthError = (error, error_description, status = 400) => json({ error, error_description }, status);

export function metadata(url) {
  const o = url.origin;
  if (url.pathname.startsWith('/.well-known/oauth-protected-resource')) return json({ resource: `${o}/mcp`, authorization_servers: [o], bearer_methods_supported: ['header'], scopes_supported: ['apps'], resource_name: 'Coder Verifure', resource_documentation: `${o}/agents/` });
  return json({
    issuer: o, authorization_endpoint: `${o}/oauth/authorize`, token_endpoint: `${o}/oauth/token`, registration_endpoint: `${o}/oauth/register`, revocation_endpoint: `${o}/oauth/revoke`,
    response_types_supported: ['code'], response_modes_supported: ['query'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'], revocation_endpoint_auth_methods_supported: ['none'], scopes_supported: ['apps'],
    client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true,
  });
}

const loop = h => ['localhost', '127.0.0.1', '[::1]'].includes(h);
function okRedirect(s) {
  try { const u = new URL(s); if (u.hash || u.username || u.password || s.length > 1000) return false;
    if (u.protocol === 'https:') return true; if (u.protocol === 'http:') return loop(u.hostname);
    return /^[a-z][a-z0-9+.-]+:$/.test(u.protocol) && !/^(javascript|data|vbscript|file|blob|about|ws|wss|ftp):$/.test(u.protocol);
  } catch { return false; }
}
// У программ на компьютере порт каждый раз новый, поэтому для localhost его не сравниваем
const sameRedirect = (a, b) => { if (a === b) return true; try { const x = new URL(a), y = new URL(b); return x.protocol === 'http:' && y.protocol === 'http:' && loop(x.hostname) && x.hostname === y.hostname && x.pathname === y.pathname && x.search === y.search; } catch { return false; } };
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60) || 'ИИ-агент';

async function mac(secret, text) { const k = await crypto.subtle.importKey('raw', te.encode('client:' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', k, te.encode(text))); }
export async function register(req, secret) {
  const b = await req.json().catch(() => null), uris = b?.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every(okRedirect)) return oauthError('invalid_redirect_uri', 'redirect_uris must be https, a loopback address or an app scheme');
  // Регистрацию не храним: все данные клиента лежат в его подписанном client_id
  const body = b64u(te.encode(JSON.stringify({ n: cleanName(b.client_name), r: uris }))), client_id = `vm.${body}.${await mac(secret, body)}`;
  return json({ client_id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: cleanName(b.client_name), redirect_uris: uris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }, 201);
}
async function client(id, secret) {
  if (id?.startsWith('vm.')) { const [, body, sig] = id.split('.'); if (sig !== await mac(secret, body)) return null; const d = JSON.parse(td.decode(Uint8Array.from(atob(body.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); return { name: d.n, uris: d.r }; }
  let u; try { u = new URL(id); } catch { return null; }
  if (u.protocol !== 'https:' || u.pathname === '/' || u.hash || u.port || u.username || !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname) || /\.(local|internal)$/.test(u.hostname)) return null;
  try {
    const r = await fetch(u.href, { redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { accept: 'application/json', 'user-agent': 'coder-verifure' } });
    if (r.status !== 200) return null;
    const t = await r.text(); if (t.length > 20000) return null;
    const d = JSON.parse(t); if (d.client_id !== id || !Array.isArray(d.redirect_uris) || !d.redirect_uris.every(okRedirect)) return null;
    return { name: cleanName(d.client_name || u.hostname), uris: d.redirect_uris, site: u.hostname };
  } catch { return null; }
}

const page = (title, body, status = 200, cookies = []) => { const h = new Headers({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'self'; frame-ancestors 'none'", 'referrer-policy': 'no-referrer' }); cookies.forEach(c => h.append('set-cookie', c)); return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="icon" href="/logo-32.png"><link rel="stylesheet" href="/plain.css"><main>${body}</main></html>`, { status, headers: h }); };

export async function authorize(url, secret, seal) {
  const q = Object.fromEntries(url.searchParams), c = await client(q.client_id, secret).catch(() => null);
  if (!c || !q.redirect_uri || !c.uris.some(r => sameRedirect(r, q.redirect_uri))) return page('Не получилось', '<h1>Не удалось подключить агента</h1><p>Программа прислала неверные данные. Удалите в ней подключение Coder Verifure и добавьте заново.</p><a class="btn" href="/agents/">Как подключить</a>', 400);
  const back = p => { const u = new URL(q.redirect_uri); for (const [k, v] of Object.entries({ ...p, iss: url.origin, ...(q.state ? { state: q.state } : {}) })) u.searchParams.set(k, v); return new Response(null, { status: 302, headers: { location: u.href } }); };
  if (q.response_type !== 'code') return back({ error: 'unsupported_response_type' });
  if (q.code_challenge_method !== 'S256' || !/^[\w-]{43}$/.test(q.code_challenge || '')) return back({ error: 'invalid_request', error_description: 'PKCE S256 required' });
  if (q.resource && ![url.origin, `${url.origin}/`, `${url.origin}/mcp`, `${url.origin}/mcp/`].includes(q.resource)) return back({ error: 'invalid_target' });
  const to = new URL(q.redirect_uri), where = loop(to.hostname) ? 'программа на этом компьютере' : to.host || to.protocol.replace(':', '');
  const ask = { n: rnd(16), client: q.client_id, name: c.name, host: where, redirect: q.redirect_uri, state: q.state || '', challenge: q.code_challenge };
  return page('Подключить агента', `<h1>Подключить «${esc(c.name)}» к Coder Verifure?</h1><p>Доступ получит: <b>${esc(where)}</b>. Разрешайте, только если вы сами начали подключение.</p>
<form method="post" action="/oauth/approve"><input type="hidden" name="n" value="${ask.n}"><label class="opt"><input type="radio" name="mode" value="write" checked><span><b>Работать с проектами</b><br>Читать и менять код, запускать на iPhone, возвращать версии</span></label><label class="opt"><input type="radio" name="mode" value="read"><span><b>Только смотреть</b><br>Читать код, результаты запусков и снимки экрана</span></label><button class="btn">Подключить через GitHub</button></form>
<p>Агент видит только репозитории, которые вы открыли для Coder Verifure. Каждое его изменение остаётся в «Версиях», отключить его можно в разделе «ИИ-агенты».</p>`, 200, [await seal('ask', ask, 900)]);
}

// Вызывается после возврата с GitHub: создаёт подключение и отдаёт программе одноразовый код
export async function finish(env, origin, ask, tokens, user) {
  const n = await env.DB.prepare('SELECT COUNT(*) c FROM agents WHERE user_id=?').bind(user.id).first();
  if (n.c >= 20) throw new Oops(429, 'Подключено уже 20 агентов. Отключите ненужные в разделе «ИИ-агенты».');
  const id = rnd(6), dek = rnd(32), secret = rnd(24), now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM agents WHERE access IS NULL AND code_exp<?').bind(now),
    env.DB.prepare('INSERT INTO agents (id,user_id,login,name,host,mode,client,redirect,challenge,code,code_exp,box,gh_exp,created,used) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(id, user.id, user.login, ask.name, ask.host, ask.mode, ask.client, ask.redirect, ask.challenge, await sha(secret), now + 3e5, await lock(dek, { t: tokens.access_token, r: tokens.refresh_token || null }), tokens.expires_in ? now + tokens.expires_in * 1000 : null, now, now),
  ]);
  const u = new URL(ask.redirect); u.searchParams.set('code', `${id}.${secret}.${dek}`); if (ask.state) u.searchParams.set('state', ask.state); u.searchParams.set('iss', origin);
  return u.href;
}

async function issue(env, id, dek, old) {
  const a = rnd(24), r = rnd(24), now = Date.now();
  await env.DB.prepare('UPDATE agents SET access=?, access_exp=?, refresh=?, prev=?, prev_exp=?, used=? WHERE id=?').bind(await sha(a), now + 8 * HOUR, await sha(r), old ?? null, now + 6e4, now, id).run();
  return json({ access_token: `vma_${id}.${a}.${dek}`, token_type: 'Bearer', expires_in: 8 * 3600, refresh_token: `vmr_${id}.${r}.${dek}`, scope: 'apps' });
}
const split = (s, p) => { const m = String(s || '').match(new RegExp(`^${p}([0-9a-f]{12})\\.([0-9a-f]{48})\\.([0-9a-f]{64})$`)); return m && { id: m[1], secret: m[2], dek: m[3] }; };
export async function token(env, req) {
  const f = Object.fromEntries(new URLSearchParams(await req.text())), now = Date.now();
  if (f.grant_type === 'authorization_code') {
    const c = split(f.code, ''), row = c && await env.DB.prepare('SELECT * FROM agents WHERE id=? AND code=?').bind(c.id, await sha(c.secret)).first();
    if (!row || row.code_exp < now || row.client !== f.client_id || row.redirect !== f.redirect_uri) return oauthError('invalid_grant', 'Code is invalid or expired');
    if (b64u(await crypto.subtle.digest('SHA-256', te.encode(f.code_verifier || ''))) !== row.challenge) return oauthError('invalid_grant', 'PKCE check failed');
    const used = await env.DB.prepare('UPDATE agents SET code=NULL WHERE id=? AND code=?').bind(row.id, row.code).run();
    return used.meta.changes ? issue(env, row.id, c.dek) : oauthError('invalid_grant', 'Code already used');
  }
  if (f.grant_type === 'refresh_token') {
    const c = split(f.refresh_token, 'vmr_'), h = c && await sha(c.secret), row = c && await env.DB.prepare('SELECT * FROM agents WHERE id=?').bind(c.id).first();
    if (!row || (f.client_id && row.client !== f.client_id) || !(row.refresh === h || (row.prev === h && row.prev_exp > now))) return oauthError('invalid_grant', 'Refresh token is invalid');
    if (row.used < now - 180 * DAY) return oauthError('invalid_grant', 'Refresh token expired');
    return issue(env, row.id, c.dek, h);
  }
  return oauthError('unsupported_grant_type', 'Use authorization_code or refresh_token');
}
export async function revoke(env, req) {
  const f = Object.fromEntries(new URLSearchParams(await req.text())), c = split(f.token, 'vm[ar]_');
  if (c) { const h = await sha(c.secret); await env.DB.prepare('DELETE FROM agents WHERE id=? AND (access=? OR refresh=?)').bind(c.id, h, h).run(); }
  return json({});
}

const denied = url => new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Authorization required' } }), { status: 401, headers: { 'content-type': 'application/json', 'www-authenticate': `Bearer resource_metadata="${url.origin}/.well-known/oauth-protected-resource/mcp", scope="apps"`, ...CORS } });
/** Кто пришёл: { me } или готовый ответ 401. Доступ GitHub при необходимости продлевается. */
export async function whoIs(env, req, url, getApp) {
  const c = split((req.headers.get('authorization') || '').replace(/^Bearer /i, ''), 'vma_');
  if (!c) return { no: denied(url) };
  const load = () => env.DB.prepare('SELECT a.*, u.blocked FROM agents a LEFT JOIN users u ON u.id=a.user_id WHERE a.id=?').bind(c.id).first();
  let row = await load();
  if (!row || row.access !== await sha(c.secret) || row.access_exp < Date.now()) return { no: denied(url) };
  if (row.blocked) throw new Oops(403, 'Доступ к сервису закрыт владельцем.');
  let box; try { box = await unlock(c.dek, row.box); } catch { return { no: denied(url) }; }
  if (row.gh_exp && row.gh_exp < Date.now() + 3e5) {
    // Ключ продления GitHub одноразовый: два одновременных запроса не должны потратить его дважды
    const got = await env.DB.prepare('UPDATE agents SET busy=? WHERE id=? AND (busy IS NULL OR busy<?)').bind(Date.now(), c.id, Date.now() - 15000).run();
    if (!got.meta.changes) { for (let i = 0; i < 8 && row.gh_exp < Date.now() + 3e5; i++) { await new Promise(r => setTimeout(r, 700)); row = await load(); if (!row) return { no: denied(url) }; } box = await unlock(c.dek, row.box); }
    else {
      const app = await getApp(env);
      const r = await fetch(`${web(env)}/login/oauth/access_token`, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'coder-verifure' }, body: JSON.stringify({ client_id: app.client_id, client_secret: app.client_secret, grant_type: 'refresh_token', refresh_token: box.r }) });
      const t = await r.json().catch(() => ({}));
      if (t.error) { await env.DB.prepare('DELETE FROM agents WHERE id=?').bind(c.id).run(); return { no: denied(url) }; }
      if (!t.access_token) { await env.DB.prepare('UPDATE agents SET busy=NULL WHERE id=?').bind(c.id).run(); throw new Oops(502, 'GitHub не продлил доступ. Попробуйте через минуту.'); }
      box = { t: t.access_token, r: t.refresh_token || box.r };
      await env.DB.prepare('UPDATE agents SET box=?, gh_exp=?, busy=NULL WHERE id=?').bind(await lock(c.dek, box), t.expires_in ? Date.now() + t.expires_in * 1000 : null, c.id).run();
    }
  }
  return { me: { t: box.t, id: row.user_id, login: row.login, agent: row.name, mode: row.mode, conn: row.id } };
}
export const seen = (env, me) => env.DB.prepare('UPDATE agents SET used=?, calls=calls+1 WHERE id=?').bind(Date.now(), me.conn).run();
export { ghJson };
