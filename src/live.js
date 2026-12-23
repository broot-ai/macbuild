// Живой iPhone: комната, где встречаются Mac с GitHub и телефон человека.
import { DurableObject } from 'cloudflare:workers';
import { getBot, rich } from './telegram.js';

const AUD = 'coder-verifure-live', ISS = 'https://token.actions.githubusercontent.com';
const FROM_VIEWER = new Set(['touch', 'pinch', 'home', 'key', 'text', 'turn', 'dark', 'big', 'link', 'place', 'again', 'ack', 'end']);
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
/** GitHub подписывает, какой именно запуск к нам пришёл. Чужой Mac с чужим экраном сюда не попадёт */
export async function proven(env, token, repo, run) {
  try {
    const [h, p, s] = String(token).split('.'), read = x => JSON.parse(new TextDecoder().decode(b64(x))), head = read(h), c = read(p), now = Date.now() / 1000, iss = env.OIDC || ISS;
    if (head.alg !== 'RS256' || c.iss !== ISS || c.aud !== AUD || !(c.exp > now - 30) || c.nbf > now + 60) return false;
    if (c.repository?.toLowerCase() !== repo.toLowerCase() || c.event_name !== 'workflow_dispatch' || (run && String(c.run_id) !== String(run))) return false;
    if (!String(c.job_workflow_ref).toLowerCase().startsWith(`${repo.toLowerCase()}/.github/workflows/vibemac.yml@`)) return false;
    const { keys } = await (await fetch(`${iss}/.well-known/jwks`, { cf: { cacheTtl: 3600 } })).json(), jwk = keys.find(k => k.kid === head.kid && k.kty === 'RSA');
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), new TextEncoder().encode(`${h}.${p}`));
  } catch (e) { console.error('live proof', e.message); return false; }
}
const put = (w, m) => { try { w.send(typeof m === 'string' || m instanceof ArrayBuffer ? m : JSON.stringify(m)); } catch {} };
const shut = (w, code = 1000) => { try { w.close(code); } catch {} };

export const liveRoom = K => class LiveRoom extends DurableObject {
  one(role) { return this.ctx.getWebSockets(role).find(w => w.readyState === 1 && w.deserializeAttachment()?.ok); }
  async fetch(req) {
    const url = new URL(req.url), role = url.searchParams.get('role') === 'view' ? 'view' : 'mac', id = url.searchParams.get('id'), [a, b] = Object.values(new WebSocketPair());
    if (role === 'mac' && this.ctx.getWebSockets('mac').length > 4) return new Response(null, { status: 429 });
    if (role === 'view') for (const w of this.ctx.getWebSockets('view')) { put(w, { t: 'taken' }); w.serializeAttachment({ ok: false }); shut(w, 4001); }
    this.ctx.acceptWebSocket(b, [role]);
    b.serializeAttachment({ ok: role === 'view', role, id, at: Date.now() });
    if (role === 'view') { const mac = this.one('mac'); put(b, { t: 'mac', on: !!mac }); if (mac) put(mac, { t: 'go' }); }
    else await this.ctx.storage.setAlarm(Date.now() + 15000);
    return new Response(null, { status: 101, webSocket: a });
  }
  // Кто подключился и не назвал себя, того отключаем
  async alarm() { for (const w of this.ctx.getWebSockets('mac')) if (!w.deserializeAttachment()?.ok) shut(w, 4003); }
  async webSocketMessage(w, data) {
    const me = w.deserializeAttachment(), text = typeof data === 'string';
    if (me.role === 'view') {
      if (!me.ok || !text || data.length > 10000) return;
      let m; try { m = JSON.parse(data); } catch { return; }
      const mac = FROM_VIEWER.has(m?.t) && this.one('mac'); if (mac) put(mac, data); return;
    }
    if (!me.ok) {
      let m; try { m = text && JSON.parse(data); } catch {}
      const b = m?.t === 'hello' && await this.env.DB.prepare('SELECT * FROM builds WHERE id=?').bind(me.id).first();
      if (!b || !['queued', 'running'].includes(b.status) || !JSON.parse(b.settings || '{}').sim?.live || !await proven(this.env, m.token, b.repo, b.run_id)) { put(w, { t: 'no', why: 'Сервис не узнал этот запуск' }); return shut(w, 4003); }
      for (const x of this.ctx.getWebSockets('mac')) if (x !== w && x.deserializeAttachment()?.ok) { x.serializeAttachment({ ...me, ok: false }); shut(x, 4001); }
      w.serializeAttachment({ ...me, ok: true }); put(w, { t: 'ok' });
      const v = this.one('view'); if (v) { put(v, { t: 'mac', on: true }); put(w, { t: 'go' }); }
      else if (!await this.ctx.storage.get('told')) { await this.ctx.storage.put('told', 1); await this.tell(b).catch(e => console.error('live tell', e.message)); }
      return;
    }
    if (text && (data.length > 300000 || data === '{"t":"ping"}')) return;
    const v = this.one('view'); if (v) put(v, data);
  }
  async tell(b) {
    const t = await this.env.DB.prepare('SELECT chat FROM tg WHERE user_id=?').bind(b.user_id).first(), bot = t?.chat && await getBot(this.env, K);
    if (bot) await rich(this.env, bot, t.chat, `<h3>Живой iPhone готов</h3><p>«${b.name.replace(/[&<>]/g, '')}» запущено. Откройте в течение 5 минут, иначе Mac выключится.</p>`, [[{ text: 'Открыть', web_app: { url: `${bot.origin}/live/?id=${b.id}` }, style: 'primary' }]], { user: b.user_id });
  }
  async webSocketClose(w) {
    const me = w.deserializeAttachment(); if (!me?.ok) return;
    w.serializeAttachment({ ...me, ok: false }); shut(w);
    if (me.role === 'view') { const m = !this.one('view') && this.one('mac'); if (m) put(m, { t: 'stop' }); } else { const v = this.one('view'); if (v) put(v, { t: 'mac', on: false }); }
  }
  async webSocketError(w) { return this.webSocketClose(w); }
};
export const enterRoom = (env, id, role) => env.LIVE.get(env.LIVE.idFromName(id)).fetch(`https://room/?role=${role}&id=${id}`, { headers: { upgrade: 'websocket' } });
