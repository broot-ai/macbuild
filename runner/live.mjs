// Живой iPhone: экран симулятора уходит в Coder Verifure, касания возвращаются. Экран снимает serve-sim (github.com/EvanBacon/serve-sim, Apache-2.0)
import { spawn, execFile } from 'node:child_process';
import { createInterface } from 'node:readline';
const { DEV, LIVE_URL, LIVE_BUILD, LIVE_BUNDLE, LIVE_DIR, ACTIONS_ID_TOKEN_REQUEST_URL: ASK, ACTIONS_ID_TOKEN_REQUEST_TOKEN: KEY } = process.env;
const MIN = 6e4, WAIT = 5 * MIN, EMPTY = 2 * MIN, MAX = +(process.env.LIVE_MINUTES || 15) * MIN, PORT = 3111;
const sleep = ms => new Promise(r => setTimeout(r, ms)), clamp = n => Math.min(1, Math.max(0, +n || 0));
const sim = (args, input) => new Promise(ok => { const p = execFile('xcrun', ['simctl', ...args], { timeout: 20000, env: { ...process.env, LANG: 'en_US.UTF-8' } }, (e, out, err) => ok(e ? String(err || e.message).trim().slice(0, 300) : '')); if (input !== undefined) p.stdin.end(input); });
let ws, video, hid, watching = false, sent = 0, seen = 0, turn = 0, late = false, until = 0, idle = Date.now() + WAIT - EMPTY, app, lines = [], off = false;
const say = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
function quit(why) { if (off) return; off = true; console.log('Конец:', why); say({ t: 'end', why }); setTimeout(() => process.exit(0), 800); }
// serve-sim живёт отдельным процессом: не закрыть его, и шаг на Mac никогда не закончится
let srv; process.on('exit', () => { for (const p of [app, srv]) try { p?.kill('SIGKILL'); } catch {} });

// ---------- экран ----------
const local = path => new WebSocket(`ws://127.0.0.1:${PORT}/helper/${DEV}/${path}`);
function show() {
  video?.close(); late = false; sent = seen = 0; if (!watching) return;
  say({ t: 'new', e: ++turn });
  const v = video = local('stream.avcc'); v.binaryType = 'arraybuffer';
  v.onmessage = e => {
    if (v !== video || ws?.readyState !== 1) return;
    // Телефон не успевает: не копим очередь, а начнём с нового полного кадра, когда он догонит
    if (late || sent - seen > 24) { late = true; return; }
    sent++; ws.send(new Uint8Array(e.data).subarray(4));
  };
  v.onclose = () => { if (v === video && watching && !off) setTimeout(show, 1000); };
}
function control() { const h = hid = local('ws'); h.binaryType = 'arraybuffer'; h.onclose = () => !off && setTimeout(control, 1000); }
const input = (tag, body) => { if (hid?.readyState !== 1) return; const j = Buffer.from(JSON.stringify(body)); hid.send(Buffer.concat([Buffer.from([tag]), j])); };

// ---------- приложение и его журнал ----------
function launch() {
  const old = app; app = null; old?.kill();
  const p = app = spawn('xcrun', ['simctl', 'launch', '--console-pty', '--terminate-running-process', DEV, LIVE_BUNDLE], { stdio: ['ignore', 'pipe', 'pipe'] });
  for (const s of [p.stdout, p.stderr]) createInterface({ input: s }).on('line', l => { if (l.trim() && !/^objc\[\d+\]: Class/.test(l) && p === app && lines.length < 200) lines.push(l.slice(0, 500)); });
  p.on('exit', () => { if (p === app && !off) { app = null; say({ t: 'closed' }); } });
}
setInterval(() => { if (lines.length && watching) say({ t: 'log', l: lines.splice(0) }); }, 700);

const DO = {
  go: m => { watching = true; idle = 0; until ||= Date.now() + MAX; say({ t: 'info', left: until - Date.now() }); show(); },
  stop: () => { watching = false; idle = Date.now(); video?.close(); },
  ack: m => { if (m.e !== turn) return; seen = Math.max(seen, +m.n || 0); if (late && sent - seen < 3) show(); },
  touch: m => { if (['begin', 'move', 'end'].includes(m.k)) input(3, { type: m.k, x: clamp(m.x), y: clamp(m.y), ...(m.e === 3 ? { edge: 3 } : {}) }); },
  pinch: m => { if (['begin', 'move', 'end'].includes(m.k)) input(5, { type: m.k, x1: clamp(m.x), y1: clamp(m.y), x2: clamp(m.x2), y2: clamp(m.y2) }); },
  home: () => input(4, { button: 'home' }),
  key: m => { const u = { back: 42, enter: 40, tab: 43 }[m.k]; if (u) { input(6, { type: 'down', usage: u }); input(6, { type: 'up', usage: u }); } },
  // Русский текст кнопками не набрать: кладём его в буфер iPhone и нажимаем Cmd+V
  async text(m) { const s = String(m.s || '').slice(0, 2000); if (!s) return; await sim(['pbcopy', DEV], s); for (const [type, usage] of [['down', 227], ['down', 25], ['up', 25], ['up', 227]]) { input(6, { type, usage }); await sleep(40); } },
  turn: m => { if (['portrait', 'landscape_left', 'landscape_right'].includes(m.k)) input(7, { orientation: m.k }); },
  dark: m => sim(['ui', DEV, 'appearance', m.on ? 'dark' : 'light']),
  big: m => sim(['ui', DEV, 'content_size', m.on ? 'accessibility-large' : 'large']),
  async link(m) { const u = String(m.u || '').slice(0, 1000); if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return; const bad = await sim(['openurl', DEV, u]); if (bad) say({ t: 'note', s: 'Ссылка не открылась: нет приложения, которое её понимает.' }); },
  async place(m) { if (Math.abs(m.a) <= 90 && Math.abs(m.o) <= 180) { const bad = await sim(['location', DEV, 'set', `${+m.a},${+m.o}`]); say({ t: 'note', s: bad ? 'Место не поменялось.' : 'Место изменено.' }); } },
  again: () => launch(),
  end: () => quit('Остановлено'),
};

// ---------- связь с сервисом ----------
// GitHub сам подписывает, что это тот самый запуск. Секретов в журнале нет
async function proof() {
  if (!ASK) return 'local';
  const r = await fetch(`${ASK}&audience=${encodeURIComponent('coder-verifure-live')}`, { headers: { authorization: `Bearer ${KEY}` } });
  if (!r.ok) throw new Error(`GitHub не выдал подпись: ${r.status}`);
  return (await r.json()).value;
}
let tries = 0;
async function connect() {
  if (off) return;
  try {
    const token = await proof(), w = ws = new WebSocket(`${LIVE_URL.replace(/^http/, 'ws')}/live/mac/${LIVE_BUILD}`);
    w.onopen = () => { w.send(JSON.stringify({ t: 'hello', token })); console.log('Связь есть'); };
    w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'ok') { tries = 0; return; } if (m.t === 'no') return quit(m.why || 'Сервис отказал'); Promise.resolve(DO[m.t]?.(m)).catch(x => console.error(m.t, x.message)); };
    w.onclose = () => { if (w !== ws) return; if (watching) DO.stop(); if (++tries > 20) return quit('Нет связи с сервисом'); setTimeout(connect, Math.min(1000 * tries, 10000)); };
    w.onerror = () => {};
  } catch (e) { console.error(e.message); if (++tries > 20) return quit('Нет связи с сервисом'); setTimeout(connect, 3000); }
}
setInterval(() => { const now = Date.now(); if (until && now > until) quit('Время вышло'); else if (idle && now - idle > EMPTY) quit('Никто не смотрит'); }, 3000);
setInterval(() => say({ t: 'ping' }), 25000);

srv = spawn(process.execPath, [`${LIVE_DIR}/node_modules/serve-sim/dist/serve-sim.js`, DEV, '-p', String(PORT), '--max-bitrate', '3'], { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, ACTIONS_ID_TOKEN_REQUEST_TOKEN: '', ACTIONS_ID_TOKEN_REQUEST_URL: '' } });
srv.on('exit', c => quit(`serve-sim закрылся (${c})`));
for (let i = 0; ; i++) { if (await fetch(`http://127.0.0.1:${PORT}/helper/${DEV}/health`).then(r => r.ok, () => false)) break; if (i > 60) { quit('serve-sim не запустился'); await sleep(5000); } await sleep(1000); }
control(); launch(); connect();
