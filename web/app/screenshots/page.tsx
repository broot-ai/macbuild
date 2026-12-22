'use client';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Download, Images, Trash2 } from 'lucide-react';
import { api, ago, loadShots, save, type Build } from '@/lib/api';
import { makeZip } from '@/lib/zip';
import { useMe } from '@/lib/me';
import { Btn, Drop, Input, Label, Page, Problem, Section, Select, Skeleton, Toggle, cx, useToast } from '@/components/ui';
type Shot = { id: string; name: string; blob: Blob; bmp: ImageBitmap; title: string };
type Look = { size: string; bg: string; ink: string; frame: boolean; pad: number; font: number; place: 'top' | 'bottom' };
const SIZES: Record<string, [string, number, number]> = { '69': ['iPhone 6,9″ (1320×2868)', 1320, 2868], '65': ['iPhone 6,5″ (1284×2778)', 1284, 2778], '63': ['iPhone 6,3″ (1206×2622)', 1206, 2622], '13': ['iPad 13″ (2064×2752)', 2064, 2752] };
const BGS = ['#0C0E0D', '#F5F7F5', '#B7F36B', '#1F3B4D', '#E9DCC9', '#C8472F'];
function draw(c: HTMLCanvasElement, s: Shot, l: Look) {
  const [, W, H] = SIZES[l.size]; c.width = W; c.height = H;
  const x = c.getContext('2d')!; x.fillStyle = l.bg; x.fillRect(0, 0, W, H);
  const pad = W * l.pad / 100, fs = W * l.font / 1000, lines: string[] = [];
  x.font = `650 ${fs}px "Inter Variable", system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'top'; x.fillStyle = l.ink;
  for (const p of s.title.split('\n')) { let cur = ''; for (const w of p.split(/\s+/).filter(Boolean)) { const t = cur ? cur + ' ' + w : w; if (cur && x.measureText(t).width > W - W * 0.14) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); }
  const th = lines.length ? lines.length * fs * 1.14 + W * 0.07 : 0, top = l.place === 'top' ? Math.max(pad, H * 0.045) : 0;
  lines.forEach((t, i) => x.fillText(t, W / 2, l.place === 'top' ? top + i * fs * 1.14 : H - Math.max(pad, H * 0.045) - (lines.length - i) * fs * 1.14));
  const y0 = lines.length ? (l.place === 'top' ? top + th : pad) : pad, y1 = lines.length && l.place === 'bottom' ? H - Math.max(pad, H * 0.045) - th : H - pad, ar = s.bmp.width / s.bmp.height, b = l.frame ? W * 0.018 : 0;
  let h = y1 - y0 - b * 2, w = h * ar; if (w > W - pad * 2 - b * 2) { w = W - pad * 2 - b * 2; h = w / ar; }
  const ox = (W - w) / 2, oy = y0 + b + (y1 - y0 - b * 2 - h) / 2, r = l.frame ? w * 0.14 : l.pad ? w * 0.05 : 0;
  if (l.frame) { x.fillStyle = '#15181a'; x.beginPath(); x.roundRect(ox - b, oy - b, w + b * 2, h + b * 2, r + b); x.fill(); x.strokeStyle = '#5b625e'; x.lineWidth = W * 0.0022; x.stroke(); }
  x.save(); x.beginPath(); x.roundRect(ox, oy, w, h, r); x.clip(); x.drawImage(s.bmp, ox, oy, w, h); x.restore();
}
const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Браузер не смог сохранить картинку.')), 'image/png'));
export default function Studio() {
  const from = useSearchParams().get('build'), me = useMe(), toast = useToast(), canvas = useRef<HTMLCanvasElement>(null), [shots, setShots] = useState<Shot[]>([]), [cur, setCur] = useState(''), [builds, setBuilds] = useState<Build[]>([]), [video, setVideo] = useState<Blob | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState<unknown>();
  const [l, setL] = useState<Look>({ size: '69', bg: '#0C0E0D', ink: '#F5F7F5', frame: true, pad: 8, font: 78, place: 'top' }), up = (p: Partial<Look>) => setL(x => ({ ...x, ...p })), shot = shots.find(s => s.id === cur);
  const add = async (files: { name: string; blob: Blob }[]) => { const out: Shot[] = []; for (const f of files) { try { out.push({ id: crypto.randomUUID(), name: f.name, blob: f.blob, bmp: await createImageBitmap(f.blob), title: '' }); } catch { toast(`Картинка ${f.name} не открылась.`, true); } } setShots(s => [...s, ...out]); if (out[0]) setCur(c => c || out[0].id); };
  const pull = async (id: string) => { setBusy('load'); setError(undefined); try { const s = await loadShots(id); await add(s.images); setVideo(s.video); if (!s.images.length) toast('В этой сборке нет скриншотов.', true); } catch (e) { setError(e); } setBusy(''); };
  const did = useRef(false);
  useEffect(() => { if (!me?.user) return; api<Build[]>('/builds').then(b => setBuilds(b.filter(x => x.status === 'success')), () => {}); if (from && !did.current) { did.current = true; pull(from); } }, [me, from]); // eslint-disable-line
  useEffect(() => { if (canvas.current && shot) { const c = canvas.current; document.fonts.load('650 40px "Inter Variable"', shot.title || 'А').finally(() => draw(c, shot, l)); } }, [shot, l]);
  const out = async (list: Shot[]) => { setBusy('save'); try { const c = document.createElement('canvas'), done = []; for (const [i, s] of list.entries()) { draw(c, s, l); done.push({ name: `${String(i + 1).padStart(2, '0')}.png`, data: await toBlob(c) }); } if (done.length === 1) save(done[0].data, 'screenshot.png'); else save(await makeZip(done), 'screenshots.zip'); } catch (e) { toast((e as Error).message, true); } setBusy(''); };
  return <Page title="Screenshot Studio" text="Скриншоты в размерах App Store. Всё происходит в браузере." actions={!!shots.length && <><Btn icon={Images} onClick={async () => save(await makeZip(shots.map((s, i) => ({ name: `${i + 1} ${s.name}`, data: s.blob }))), 'originals.zip')}>Оригиналы</Btn><Btn kind="main" icon={Download} busy={busy === 'save'} onClick={() => out(shots)}>Скачать все ({shots.length})</Btn></>}>
    {!!error && <Problem error={error} />}
    {!shots.length ? busy === 'load' ? <Skeleton n={1} h={300} /> : <div className="grid gap-4"><Drop multiple accept=".png,.jpg,.jpeg,.webp" max={4e7} title="Выберите скриншоты или перетащите сюда" hint="PNG, JPG или WebP" onFiles={f => add(f.map(x => ({ name: x.name, blob: x })))} />{!!builds.length && <Section title="Взять из сборки"><div className="card rows">{builds.slice(0, 6).map(b => <button key={b.id} onClick={() => pull(b.id)} className="w-full flex justify-between px-4 py-3 text-left hover:bg-card2"><span className="font-medium">{b.name}</span><span className="text-dim">{ago(b.created)}</span></button>)}</div></Section>}</div> :
      <div className="grid gap-6 lg:grid-cols-[84px_minmax(0,1fr)_300px] items-start">
        <div className="flex lg:grid gap-2 overflow-auto pb-1">{shots.map(s => <button key={s.id} aria-label={`Скриншот ${s.name}`} aria-pressed={s.id === cur} onClick={() => setCur(s.id)} className={cx('shrink-0 w-16 h-32 rounded-lg overflow-hidden border-2 bg-bg2', s.id === cur ? 'border-lime' : 'border-line2')}><canvas ref={c => { if (c && !c.dataset.ok) { c.dataset.ok = '1'; c.width = 120; c.height = 240; const k = Math.max(120 / s.bmp.width, 240 / s.bmp.height); c.getContext('2d')!.drawImage(s.bmp, 0, 0, s.bmp.width * k, s.bmp.height * k); } }} className="size-full" /></button>)}</div>
        <div className="card bg-bg2 p-4 grid place-items-center min-h-72">{shot ? <canvas ref={canvas} role="img" aria-label="Предпросмотр" className="max-h-[68dvh] max-w-full rounded-md shadow-2xl" /> : <p className="text-dim">Выберите скриншот слева.</p>}</div>
        <div className="grid gap-4"><Label label="Заголовок"><textarea className="field" rows={2} value={shot?.title ?? ''} disabled={!shot} placeholder="Например: Учите арабский каждый день" onChange={e => setShots(all => all.map(s => s.id === cur ? { ...s, title: e.target.value } : s))} /></Label>
          <Label label="Размер"><Select value={l.size} onChange={e => up({ size: e.target.value })}>{Object.entries(SIZES).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</Select></Label>
          <div className="grid gap-1.5"><span className="font-medium">Фон</span><div className="flex flex-wrap gap-2 items-center">{BGS.map(b => <button key={b} aria-label={`Фон ${b}`} aria-pressed={l.bg === b} onClick={() => up({ bg: b, ink: ['#F5F7F5', '#B7F36B', '#E9DCC9'].includes(b) ? '#111412' : '#F5F7F5' })} style={{ background: b }} className={cx('size-9 rounded-lg border', l.bg === b ? 'outline-2 outline-lime outline-offset-2 border-transparent' : 'border-line2')} />)}<input type="color" aria-label="Свой фон" value={l.bg} onChange={e => up({ bg: e.target.value })} className="size-9 rounded-lg bg-transparent" /></div></div>
          <div className="flex items-center justify-between"><label htmlFor="ink">Цвет текста</label><input id="ink" type="color" value={l.ink} onChange={e => up({ ink: e.target.value })} className="size-9 bg-transparent" /></div>
          <Toggle label="Рамка iPhone" on={l.frame} set={frame => up({ frame })} />
          <Label label={`Отступ: ${l.pad}%`}><input type="range" min={0} max={20} value={l.pad} onChange={e => up({ pad: +e.target.value })} className="accent-lime" /></Label><Label label="Размер текста"><input type="range" min={45} max={130} value={l.font} onChange={e => up({ font: +e.target.value })} className="accent-lime" /></Label>
          <Label label="Где текст"><Select value={l.place} onChange={e => up({ place: e.target.value as Look['place'] })}><option value="top">Сверху</option><option value="bottom">Снизу</option></Select></Label>
          <div className="grid gap-2"><Btn disabled={!shot} icon={Download} onClick={() => shot && out([shot])}>Скачать этот</Btn>{video && <Btn icon={Download} onClick={() => save(video, 'video.mp4')}>Видео с iPhone (MP4)</Btn>}<Btn disabled={!shot} kind="ghost" icon={Trash2} onClick={() => { const rest = shots.filter(s => s.id !== cur); setShots(rest); setCur(rest[0]?.id ?? ''); }}>Убрать этот</Btn></div>
          <Drop multiple accept=".png,.jpg,.jpeg,.webp" max={4e7} title="Добавить ещё" hint="PNG, JPG или WebP" onFiles={f => add(f.map(x => ({ name: x.name, blob: x })))} /></div></div>}</Page>;
}
