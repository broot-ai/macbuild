// Проверка живого iPhone на настоящем Mac: вместо сервиса и телефона здесь маленький сервер
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const { LIVE_DIR, DEV, OUT } = process.env, { WebSocketServer } = createRequire(LIVE_DIR + '/')('ws'), sleep = ms => new Promise(r => setTimeout(r, ms));
const log = [], put = (...a) => { console.log(...a); log.push(a.join(' ')); writeFileSync(`${OUT}/log.txt`, log.join('\n')); }, shot = n => execFileSync('xcrun', ['simctl', 'io', DEV, 'screenshot', `${OUT}/${n}.png`], { stdio: 'ignore' });
let n = 0, bytes = 0, max = 0; const tags = {}, raw = []; let keep = true;
const wss = new WebSocketServer({ port: 8790 }); let started;
wss.on('connection', async (w, q) => {
  put('подключился', q.url); const tx = m => w.send(JSON.stringify(m));
  w.on('message', (d, bin) => { if (!bin) { const m = String(d); if (!/"ping"/.test(m)) put('текст', m.slice(0, 200)); return; } n++; bytes += d.length; max = Math.max(max, d.length); tags[d[0]] = (tags[d[0]] || 0) + 1; if (keep && raw.length < 300) raw.push(d); if (n % 3 === 0) tx({ t: 'ack', n }); });
  if (started) return; started = true;
  const stat = s => { put(s, `кадров ${n}, КБ ${Math.round(bytes / 1024)}, самый большой ${Math.round(max / 1024)} КБ, виды ${JSON.stringify(tags)}`); n = bytes = max = 0; tx({ t: 'stop' }); setTimeout(() => tx({ t: 'go' }), 300); };
  tx({ t: 'ok' }); tx({ t: 'go' }); await sleep(12000); shot('1-start'); raw.length = 0; stat('старт');
  const tap = async (x, y) => { tx({ t: 'touch', k: 'begin', x, y }); await sleep(60); tx({ t: 'touch', k: 'end', x, y }); await sleep(1500); };
  await sleep(3000); await tap(.5, .56); await tap(.5, .56); shot('2-tap'); keep = false; stat('касания');
  await sleep(1500); await tap(.5, .656); await sleep(4000); shot('3-focus'); tx({ t: 'text', s: 'Привет, iPhone! 👋' }); await sleep(4000); shot('3-text'); tx({ t: 'key', k: 'back' }); await sleep(1000); shot('3-back');
  tx({ t: 'dark', on: true }); await sleep(2500); shot('4-dark'); tx({ t: 'turn', k: 'landscape_left' }); await sleep(3000); shot('5-turn'); tx({ t: 'turn', k: 'portrait' }); await sleep(2000);
  tx({ t: 'home' }); await sleep(3000); shot('6-home'); tx({ t: 'link', u: 'https://example.com' }); await sleep(8000); shot('7-link'); tx({ t: 'again' }); await sleep(6000); shot('8-again'); stat('конец');
  writeFileSync(`${OUT}/stream.bin`, Buffer.concat(raw)); writeFileSync(`${OUT}/sizes.json`, JSON.stringify(raw.map(x => x.length))); tx({ t: 'end' }); await sleep(2500); process.exit(0);
});
const p = spawn(process.execPath, [new URL('live.mjs', import.meta.url).pathname], { stdio: 'inherit', env: { ...process.env, LIVE_URL: 'http://127.0.0.1:8790', LIVE_BUILD: 'check' } });
p.on('exit', async c => { put('код выхода', c); await sleep(500); process.exit(0); }); setTimeout(() => { put('не успели'); process.exit(1); }, 240000);
