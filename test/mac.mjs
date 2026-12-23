// Ненастоящий Mac для проверки живого iPhone: подпись как у GitHub и записанные кадры с настоящего симулятора
import http from 'node:http'; import { readFileSync, existsSync } from 'node:fs';
const S = 'ws://localhost:8787', key = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']), jwk = { ...await crypto.subtle.exportKey('jwk', key.publicKey), kid: 'k1' };
const b64 = x => Buffer.from(x).toString('base64url'), got = []; let ws, code = 0;
async function token(o = {}, alg = 'RS256') { const n = Math.floor(Date.now() / 1000), h = b64(JSON.stringify({ alg, kid: 'k1' })) + '.' + b64(JSON.stringify({ iss: 'https://token.actions.githubusercontent.com', aud: 'coder-verifure-live', exp: n + 300, repository: 'broot-ai/dalia', event_name: 'workflow_dispatch', job_workflow_ref: 'broot-ai/dalia/.github/workflows/vibemac.yml@refs/heads/main', ...o })); return h + '.' + b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, Buffer.from(h)))); }
const frames = []; const HERE = new URL('.', import.meta.url).pathname; if (existsSync(HERE + 'live-frames.bin')) { const d = readFileSync(HERE + 'live-frames.bin'); let o = 0; /* [0000][кадр] подряд, длины лежат рядом */ for (const n of JSON.parse(readFileSync(HERE + 'live-frames.json'))) { frames.push(d.subarray(o, o + n)); o += n; } }
function play() { let i = 0, e = Date.now() % 1e6; ws.send(JSON.stringify({ t: 'new', e })); const w = ws, t = setInterval(() => { if (w !== ws || i >= frames.length) return clearInterval(t); w.send(frames[i++]); }, 15); }
http.createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x'), p = u.searchParams; let out = {};
  if (u.pathname === '/.well-known/jwks') out = { keys: [jwk] };
  if (u.pathname === '/join') { code = 0; const w = ws = new WebSocket(`${S}/live/mac/${p.get('id')}`), t = p.get('bad') === 'sign' ? (await token()).slice(0, -8) + 'AAAAAAAA' : await token(p.get('bad') ? JSON.parse(p.get('bad')) : {}); w.onopen = () => w.send(JSON.stringify({ t: 'hello', token: t })); w.onclose = e => { if (w === ws) code = e.code; }; w.onmessage = e => { const m = JSON.parse(e.data); got.push(m); if (m.t === 'go') { w.send(JSON.stringify({ t: 'info', left: 9e5 })); play(); } }; await new Promise(r => setTimeout(r, 1200)); }
  if (u.pathname === '/say') ws.send(p.get('m'));
  if (u.pathname === '/drop') ws.close();
  if (u.pathname === '/got') out = { got, code, frames: frames.length };
  s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify(out));
}).listen(8898, () => console.log('mac'));
