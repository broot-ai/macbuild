'use client';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Camera, Circle, Ellipsis, Keyboard, Loader2, Maximize2, Minimize2, Play, RotateCw, ScrollText, Smartphone, Square, type LucideIcon } from 'lucide-react';
import { api, save, spent, type BuildFull } from '@/lib/api';
import { canWatch, mine, openLive, type Say } from '@/lib/live';
import { useMe } from '@/lib/me';
import { Phone } from '@/components/phone';
import { NeedLogin } from '@/components/project';
import { Btn, Input, Label, LinkBtn, Modal, Problem, Skeleton, Toggle, cx, useLoad, useToast } from '@/components/ui';

/** Единственное, что остаётся поверх iPhone на весь экран: кнопка у края, её можно перетащить */
function Puck({ items, left }: { items: { t: string; icon: LucideIcon; go: () => void }[]; left: string }) {
  const [open, setOpen] = useState(false), [y, setY] = useState(62), drag = useRef<{ y: number; moved: boolean } | null>(null);
  return <>{open && <button aria-label="Закрыть меню" className="fixed inset-0 z-[61] bg-black/25" onClick={() => setOpen(false)} />}
    <div className="fixed right-3 z-[62]" style={{ top: `${y}dvh`, transform: open ? 'translateY(-60%)' : 'translateY(-50%)' }}>{open
      ? <div className="glass rounded-[26px] w-[230px] py-2 enter">{left && <p className="px-5 py-2 text-[13px] text-dim tabular-nums">Осталось {left}</p>}{items.map(({ t, icon: I, go }) => <button key={t} className="w-full min-h-11 px-5 flex items-center gap-3 text-left active:bg-card2" onClick={() => { setOpen(false); go(); }}><I size={19} strokeWidth={1.8} aria-hidden />{t}</button>)}</div>
      : <button aria-label="Управление экраном" className="glass size-11 rounded-full grid place-items-center touch-none opacity-60 active:opacity-100 hover:opacity-100"
          onPointerDown={e => { drag.current = { y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={e => { const d = drag.current; if (!d || (!d.moved && Math.abs(e.clientY - d.y) < 6)) return; d.moved = true; setY(Math.min(92, Math.max(8, e.clientY / innerHeight * 100))); }}
          onPointerUp={() => { setTimeout(() => { drag.current = null; }); }} onPointerCancel={() => { drag.current = null; }}
          onClick={() => { if (!drag.current?.moved) setOpen(true); }}><Circle size={20} strokeWidth={2.4} aria-hidden /></button>}</div></>;
}
const Mid = ({ children }: { children: ReactNode }) => <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 text-center px-[12%] bg-bg3">{children}</div>;
const PLACES: [string, number, number][] = [['Москва', 55.7558, 37.6173], ['Санкт-Петербург', 59.9386, 30.3141], ['Нью-Йорк', 40.7128, -74.006], ['Токио', 35.6762, 139.6503]];

function Room({ id }: { id: string }) {
  const toast = useToast(), router = useRouter(), { data: b, error, reload } = useLoad(() => api<BuildFull>('/builds/' + id), [id]);
  const cv = useRef<HTMLCanvasElement | null>(null), [glass, setGlass] = useState<HTMLCanvasElement | null>(null), net = useRef<ReturnType<typeof openLive> | null>(null), [mac, setMac] = useState(false), [seen, setSeen] = useState(false), [end, setEnd] = useState(''), [until, setUntil] = useState(0), [now, setNow] = useState(Date.now()), [log, setLog] = useState<string[]>([]), [shut, setShut] = useState(false);
  const [box, setBox] = useState<'' | 'text' | 'more' | 'log'>(''), [text, setText] = useState(''), [link, setLink] = useState(''), [dark, setDark] = useState(false), [big, setBig] = useState(false), [side, setSide] = useState(false), [busy, setBusy] = useState(false), [full, setFull] = useState(0);
  const live = b?.status === 'queued' || b?.status === 'running', tell = (t: string, m: object = {}) => net.current?.send({ t, ...m });
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (!live || mac) return; const t = setInterval(reload, 6000); return () => clearInterval(t); }, [live, mac, reload]);
  useEffect(() => { if (b?.sim?.dark) setDark(true); if (b?.sim?.bigText) setBig(true); }, [b?.id]); // eslint-disable-line
  useEffect(() => {
    if (!live || !glass || !canWatch()) return;
    const n = net.current = openLive(id, glass, {
      mac: v => { setMac(v); if (!v) setSeen(false); }, frame: () => setSeen(true),
      msg: (m: Say) => { if (m.t === 'info') setUntil(Date.now() + m.left); else if (m.t === 'log') setLog(l => [...l, ...m.l].slice(-500)); else if (m.t === 'closed') setShut(true); else if (m.t === 'note') toast(m.s); else if (m.t === 'end') { setEnd(m.why); reload(); } else if (m.t === 'taken') setEnd('Показ открыт на другом устройстве'); },
      lost: c => setEnd(e => e || (c === 4001 ? 'Показ открыт на другом устройстве' : 'Связь потерялась')),
    });
    return () => { n.close(); net.current = null; };
  }, [id, live, glass]); // eslint-disable-line

  // ---------- на весь экран ----------
  // Safari на iPhone не даёт странице убрать свои панели, поэтому там экран занимает всё окно браузера
  const grow = (v: boolean) => { const c = cv.current; setFull(v ? (c && c.width / c.height) || 0.46 : 0); try { if (v) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch {} };
  useEffect(() => { if (!full) return; const out = () => { if (!document.fullscreenElement) setFull(0); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) grow(false); }; document.addEventListener('fullscreenchange', out); document.addEventListener('keydown', key); return () => { document.removeEventListener('fullscreenchange', out); document.removeEventListener('keydown', key); }; }, [full]); // eslint-disable-line
  useEffect(() => { if (full && (end || !live)) grow(false); }, [full, end, live]); // eslint-disable-line
  useEffect(() => () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }, []);

  // ---------- касания ----------
  const fingers = useRef(new Map<number, { x: number; y: number }>()), edge = useRef(false), two = useRef(false), last = useRef(0);
  const at = (e: PointerEvent) => { const r = cv.current!.getBoundingClientRect(), c = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1e4) / 1e4; return { x: c((e.clientX - r.left) / r.width), y: c((e.clientY - r.top) / r.height) }; };
  const pinch = (k: string) => { const [p, q] = [...fingers.current.values()]; if (p && q) tell('pinch', { k, x: p.x, y: p.y, x2: q.x, y2: q.y }); };
  const down = (e: PointerEvent) => { if (!mac) return; e.preventDefault(); try { (e.target as Element).setPointerCapture(e.pointerId); } catch {} const p = at(e), f = fingers.current; if (f.size >= 2) return; f.set(e.pointerId, p); if (f.size === 2) { const o = [...f.values()][0]; tell('touch', { k: 'end', ...o }); two.current = true; pinch('begin'); } else { two.current = false; edge.current = p.y > 0.965; tell('touch', { k: 'begin', ...p, ...(edge.current ? { e: 3 } : {}) }); } };
  const move = (e: PointerEvent) => { const f = fingers.current; if (!f.has(e.pointerId)) return; f.set(e.pointerId, at(e)); if (e.timeStamp - last.current < 24) return; last.current = e.timeStamp; if (two.current) pinch('move'); else tell('touch', { k: 'move', ...f.get(e.pointerId), ...(edge.current ? { e: 3 } : {}) }); };
  const up = (e: PointerEvent) => { const f = fingers.current; if (!f.has(e.pointerId)) return; if (e.type === 'pointerup') f.set(e.pointerId, at(e)); if (two.current) { if (f.size === 2) pinch('end'); } else tell('touch', { k: 'end', ...f.get(e.pointerId), ...(edge.current ? { e: 3 } : {}) }); f.delete(e.pointerId); };

  const shot = () => cv.current?.toBlob(x => x && save(x, `${b?.name ?? 'iPhone'}.png`), 'image/png');
  const again = async () => { setBusy(true); try { const r = await api<{ id: string }>('/builds', { project: b!.project, live: true, sim: mine() && b!.sim ? { ...b!.sim, device: mine() } : undefined }); router.replace(`/live/?id=${r.id}`); } catch (e) { toast((e as Error).message, true); } setBusy(false); };
  const finish = async () => { setBusy(true); if (mac) { tell('end'); setEnd('Показ закончен'); } else try { await api(`/builds/${id}/cancel`, {}); setEnd('Показ отменён'); } catch (e) { toast((e as Error).message, true); } setBusy(false); setTimeout(reload, 4000); };
  if (error && !b) return <div className="p-4 pt-20 max-w-xl mx-auto"><Problem error={error} retry={reload} /></div>;
  if (!b) return <div className="p-4 pt-20 max-w-xl mx-auto"><Skeleton n={4} /></div>;
  const ready = mac && seen && !end, step = b.steps.find(s => s.status === 'in_progress')?.name, over = !!end || !live;
  const T = ({ icon: I, t, go, on }: { icon: LucideIcon; t: string; go: () => void; on?: boolean }) => <button disabled={!ready} onClick={go} className={cx('flex-auto px-0.5 whitespace-nowrap grid justify-items-center content-center gap-1 min-h-14 rounded-xl text-[11px] min-[380px]:text-[12px] font-medium disabled:opacity-40', on ? 'bg-card2 text-ink' : 'text-dim active:bg-card2')}><I size={21} strokeWidth={1.8} aria-hidden />{t}</button>;
  const journal = <div className="font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{log.length ? log.map((l, i) => <p key={i}>{l}</p>) : <p className="text-dim font-sans text-[14px]">Здесь появится всё, что приложение пишет через print().</p>}</div>;
  const more = <div className="grid gap-4"><div className="card px-4 py-2"><Toggle label="Тёмная тема" on={dark} set={v => { setDark(v); tell('dark', { on: v }); }} /><Toggle label="Крупный текст" on={big} set={v => { setBig(v); tell('big', { on: v }); }} /><Toggle label="Горизонтально" on={side} set={v => { setSide(v); tell('turn', { k: v ? 'landscape_left' : 'portrait' }); }} /></div>
    <form className="grid gap-2" onSubmit={e => { e.preventDefault(); if (link.trim()) { tell('link', { u: link.trim() }); setBox(''); } }}><Label label="Открыть ссылку" hint="Подойдёт и myapp://"><Input autoCapitalize="none" spellCheck={false} inputMode="url" placeholder="https://" value={link} onChange={e => setLink(e.target.value)} /></Label><Btn type="submit" disabled={!/^[a-z][a-z0-9+.-]*:/i.test(link.trim())}>Открыть</Btn></form>
    <div className="grid gap-2"><p className="font-medium">Где находится iPhone</p><div className="flex flex-wrap gap-2">{PLACES.map(([n, a, o]) => <Btn key={n} onClick={() => tell('place', { a, o })}>{n}</Btn>)}</div></div>
    <Btn icon={RotateCw} onClick={() => { setShut(false); tell('again'); setBox(''); }}>Перезапустить приложение</Btn></div>;
  return <div className="h-dvh flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
    <header className="flex items-center gap-2 px-2 min-h-14 border-b border-line shrink-0"><Link href={`/studio/?p=${b.project}`} aria-label="Назад в студию" className="size-11 grid place-items-center shrink-0"><ArrowLeft size={21} /></Link><p className="font-semibold truncate">{b.name}</p>
      <div className="ml-auto flex items-center gap-3 shrink-0">{ready && until > 0 && <span className={cx('tabular-nums text-[15px]', until - now < 120000 ? 'text-warn' : 'text-dim')} title="Сколько осталось">{spent(Math.max(0, until - now), true)}</span>}{!over && <Btn icon={Square} busy={busy} disabled={!mac && !b.link} onClick={finish}>Закончить</Btn>}</div></header>
    <div className="flex-1 min-h-0 flex"><div className="flex-1 min-w-0 min-h-0 flex p-3"><Phone className="flex-1 w-full h-full" max={440} full={full}><div className="relative size-full bg-black">
      <canvas ref={x => { cv.current = x; setGlass(x); }} aria-label="Экран iPhone" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={e => e.preventDefault()} className="absolute inset-0 size-full touch-none select-none [-webkit-touch-callout:none]" />
      {over ? <Mid>{b.status === 'failure' ? <><p className="font-semibold text-bad">{b.why?.title ?? 'Не получилось'}</p><p className="text-dim text-[13px]">{b.why?.text}</p><LinkBtn href={`/studio/?p=${b.project}`}>Исправить в студии</LinkBtn></> : <><Smartphone size={26} className="text-dim" /><p className="font-semibold">{end || 'Показ закончен'}</p><p className="text-dim text-[13px]">Mac выключился. Данные приложения не сохранились.</p></>}<Btn kind="main" icon={Play} busy={busy} onClick={again}>Включить снова</Btn></Mid>
        : !canWatch() ? <Mid><p className="font-semibold">Браузер слишком старый</p><p className="text-dim text-[13px]">Нужны iOS 16.4 или свежий Chrome.</p></Mid>
        : !ready && <Mid><Loader2 size={26} className="animate-spin text-lime" /><p className="font-semibold">{mac ? 'Ждём картинку' : b.status === 'queued' ? 'Ждём свободный Mac' : step === 'Живой iPhone' ? 'Подключаемся к iPhone' : step ?? 'Готовим Mac'}</p><p className="text-dim text-[13px]">{mac ? 'Ещё пара секунд' : `Прошло ${spent(now - b.created)}. Обычно 5–12 минут. Можно закрыть страницу: бот напишет, когда всё будет готово.`}</p></Mid>}
      {ready && shut && <button onClick={() => { setShut(false); tell('again'); }} className="absolute inset-x-4 top-14 card bg-card2 border-line2 p-3 text-[13px] text-left"><b className="text-bad">Приложение закрылось.</b> Нажмите, чтобы запустить снова.</button>}</div></Phone></div>
      <aside className="hidden desk:flex w-[360px] shrink-0 border-l border-line flex-col overflow-auto p-5 gap-6">{ready ? <>{more}<div className="grid gap-2"><h2 className="font-semibold">Журнал</h2>{journal}</div></> : <p className="text-dim">Когда iPhone включится, нажимайте на экран мышью. Здесь появятся настройки и журнал приложения.</p>}</aside></div>
    <nav aria-label="Управление iPhone" className="shrink-0 flex gap-0.5 px-1 min-[380px]:gap-1 min-[380px]:px-2 pt-1.5 border-t border-line pb-[max(8px,env(safe-area-inset-bottom))] desk:justify-center"><T icon={Circle} t="Домой" go={() => tell('home')} /><T icon={Keyboard} t="Текст" go={() => setBox('text')} /><T icon={Maximize2} t="Весь экран" go={() => grow(true)} /><T icon={Camera} t="Снимок" go={shot} /><T icon={ScrollText} t="Журнал" go={() => setBox('log')} /><T icon={Ellipsis} t="Ещё" go={() => setBox('more')} /></nav>
    {!!full && <Puck left={ready && until > 0 ? spent(Math.max(0, until - now), true) : ''} items={[{ t: 'Обычный вид', icon: Minimize2, go: () => grow(false) }, { t: 'Домой', icon: Circle, go: () => tell('home') }, { t: 'Напечатать текст', icon: Keyboard, go: () => setBox('text') }, { t: 'Снимок', icon: Camera, go: shot }, { t: 'Журнал', icon: ScrollText, go: () => setBox('log') }, { t: 'Настройки iPhone', icon: Ellipsis, go: () => setBox('more') }]} />}
    {box === 'text' && <Modal title="Напечатать на iPhone" close={() => setBox('')}><form className="grid gap-3" onSubmit={e => { e.preventDefault(); if (text) { tell('text', { s: text }); setText(''); setBox(''); } }}><p className="text-dim">Сначала нажмите на поле в приложении, потом напишите текст здесь.</p><textarea autoFocus rows={3} maxLength={2000} aria-label="Текст" className="field" value={text} onChange={e => setText(e.target.value)} /><Btn type="submit" kind="main" disabled={!text}>Вставить</Btn><div className="grid grid-cols-2 gap-2"><Btn onClick={() => tell('key', { k: 'back' })}>Стереть символ</Btn><Btn onClick={() => { tell('key', { k: 'enter' }); setBox(''); }}>Ввод</Btn></div></form></Modal>}
    {box === 'more' && <Modal title="Настройки iPhone" close={() => setBox('')}>{more}</Modal>}
    {box === 'log' && <Modal title="Журнал приложения" close={() => setBox('')}>{journal}</Modal>}
  </div>;
}
export default function Live() {
  const id = useSearchParams().get('id') ?? '', me = useMe();
  return !me ? <div className="p-4 pt-20 max-w-xl mx-auto"><Skeleton n={4} /></div> : !me.user ? <div className="p-6 pt-20 max-w-xl mx-auto"><NeedLogin what="Живой iPhone включается для ваших проектов." /></div> : id ? <Room key={id} id={id} /> : <div className="p-6 pt-20 max-w-xl mx-auto grid gap-3 justify-items-start"><h1>Показ не выбран</h1><LinkBtn href="/">К проектам</LinkBtn></div>;
}
