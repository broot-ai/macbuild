// Экран живого iPhone: H.264 по WebSocket, декодирует сам браузер
export type Say = { t: string; [k: string]: any };
/** Модель с таким же экраном, как у iPhone в руках: тогда на весь экран показ ложится без полос */
export const mine = () => typeof window === 'undefined' || !/iPhone/.test(navigator.userAgent) ? undefined : (w => w >= 428 ? 'iPhone 17 Pro Max' : w >= 420 ? 'iPhone Air' : 'iPhone 17 Pro')(Math.min(screen.width, screen.height));
export const canWatch = () => typeof window !== 'undefined' && 'VideoDecoder' in window;
export function openLive(id: string, canvas: HTMLCanvasElement, on: { mac: (v: boolean) => void; frame: () => void; msg: (m: Say) => void; lost: (code: number) => void }) {
  let ws: WebSocket, dec: VideoDecoder | null = null, conf: VideoDecoderConfig | null = null, n = 0, e = 0, stop = false, need = true, tries = 0, timer = 0;
  const g = canvas.getContext('2d')!, send = (m: Say) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  const paint = (f: VideoFrame | ImageBitmap, w: number, h: number) => { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } g.drawImage(f, 0, 0); f.close(); on.frame(); };
  const fresh = () => { try { dec?.close(); } catch {} dec = new VideoDecoder({ output: f => paint(f, f.displayWidth, f.displayHeight), error: () => { dec = null; need = true; } }); if (conf) dec.configure(conf); };
  const data = (b: Uint8Array) => {
    const tag = b[0], p = b.subarray(1); n++; if (n % 3 === 0) send({ t: 'ack', n, e });
    if (tag === 1) { conf = { codec: 'avc1.' + [p[1], p[2], p[3]].map(x => x.toString(16).padStart(2, '0')).join(''), description: p.slice(), optimizeForLatency: true }; fresh(); need = true; }
    else if (tag === 2 || tag === 3) {
      if (!conf || (need && tag === 3)) return; if (!dec || dec.state !== 'configured') fresh();
      need = false; dec!.decode(new EncodedVideoChunk({ type: tag === 2 ? 'key' : 'delta', timestamp: Math.round(performance.now() * 1000), data: p }));
    } else if (tag === 4) { const at = n; createImageBitmap(new Blob([p as BlobPart])).then(i => (at === n || need) ? paint(i, i.width, i.height) : i.close(), () => {}); }
  };
  const connect = () => {
    const w = ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/live/${id}`); w.binaryType = 'arraybuffer';
    w.onopen = () => { tries = 0; };
    w.onmessage = ev => { if (typeof ev.data !== 'string') return data(new Uint8Array(ev.data)); const m = JSON.parse(ev.data) as Say; if (m.t === 'new') { n = 0; e = m.e; need = true; } else if (m.t === 'mac') on.mac(m.on); else on.msg(m); };
    w.onclose = ev => { if (stop || w !== ws) return; on.mac(false); if (ev.code === 4001) return on.lost(4001); if (++tries > 8) return on.lost(ev.code); timer = window.setTimeout(connect, Math.min(800 * tries, 5000)); };
  };
  connect();
  // Телефон погасил экран: соединение могло умереть молча
  const wake = () => { if (document.visibilityState === 'visible' && ws.readyState > 1 && !stop) { clearTimeout(timer); tries = 0; connect(); } }; document.addEventListener('visibilitychange', wake);
  return { send, close: () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); ws.close(); try { dec?.close(); } catch {} } };
}
