'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BookOpen, Bot, Hammer, PackageSearch, Image as Img, Wrench, FolderGit2, HardDrive, Settings, ShieldUser, Search, Bell, Send, Menu, X, ArrowUpRight, ChevronRight, Smartphone, type LucideIcon } from 'lucide-react';
import { api, ago, STATUS, type Build, type Project } from '@/lib/api';
import { useMe } from '@/lib/me';
import { TOOLS } from '@/lib/tools';
import { TOPICS } from '@/lib/guide';
import { Ask, cx, LinkBtn, TG } from './ui';

const NAV: [string, string, LucideIcon][] = [['/', 'Проекты', FolderGit2], ['/builds', 'Запуски', Hammer], ['/install', 'Установка', Smartphone], ['/guide', 'Инструкции', BookOpen], ['/agents', 'ИИ-агенты', Bot], ['/ipa', 'Проверка IPA', PackageSearch], ['/screenshots', 'Скриншоты', Img], ['/toolkit', 'Инструменты', Wrench], ['/storage', 'Файлы', HardDrive], ['/settings', 'Настройки', Settings]];

function Palette({ close }: { close: () => void }) {
  const [q, setQ] = useState(''), [data, setData] = useState<{ p: Project[]; b: Build[] }>({ p: [], b: [] }), [at, setAt] = useState(0), me = useMe(), router = useRouter(), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); if (me?.user) Promise.all([api('/projects'), api('/builds')]).then(([p, b]) => setData({ p, b }), () => {}); }, []); // eslint-disable-line
  const all = [...NAV.map(([h, t]) => ({ h: h === '/' ? h : h + '/', t, k: 'Раздел' })), ...TOPICS.map(t => ({ h: `/guide/?t=${t.id}`, t: t.title, k: 'Инструкция' })), ...TOOLS.map(t => ({ h: `/toolkit/?tool=${t.id}`, t: t.name, k: 'Инструмент' })), ...data.p.map(p => ({ h: `/studio/?p=${p.id}`, t: `${p.name} (${p.repo})`, k: 'Проект' })), ...data.b.map(b => ({ h: `/builds/?id=${b.id}`, t: `${b.name}, ${ago(b.created)}`, k: 'Запуск' }))];
  const hits = all.filter(x => x.t.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 9), open = (h: string) => { ref.current?.close(); router.push(h); };
  return <dialog ref={ref} onClose={close} onClick={e => e.target === ref.current && ref.current?.close()} className="enter mt-[12vh] mx-auto w-[min(560px,calc(100vw-24px))] card border-line2 text-ink p-0 backdrop:bg-black/60 backdrop:backdrop-blur-sm">
    <input autoFocus aria-label="Поиск" placeholder="Раздел, инструкция, проект или сборка" value={q} onChange={e => { setQ(e.target.value); setAt(0); }} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt(a => Math.min(a + 1, hits.length - 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setAt(a => Math.max(a - 1, 0)); } if (e.key === 'Enter' && hits[at]) open(hits[at].h); }} className="w-full bg-transparent px-4 min-h-12 outline-none border-b border-line" />
    <div className="p-1.5 max-h-[50vh] overflow-auto">{hits.map((x, i) => <button key={x.h + i} onMouseEnter={() => setAt(i)} onClick={() => open(x.h)} className={cx('w-full flex justify-between gap-3 text-left rounded-lg px-3 py-2.5', i === at && 'bg-card2')}><span className="truncate">{x.t}</span><span className="text-dim text-[13px] shrink-0">{x.k}</span></button>)}{!hits.length && <p className="text-dim p-3">Ничего не нашлось</p>}</div></dialog>;
}
const seenKey = 'vm-seen', read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };

function Notices() {
  const [open, setOpen] = useState(false), [list, setList] = useState<Build[]>([]), [seen, setSeen] = useState(0), box = useRef<HTMLDivElement>(null), old = useRef<Map<string, string> | null>(null), path = usePathname();
  useEffect(() => { setSeen(Number(read(seenKey) || 0)); }, []);
  useEffect(() => {
    const pull = () => api<Build[]>('/builds').then(async l => {
      // статус незаконченных сборок узнаём у GitHub, даже если страница сборки закрыта
      const live = l.filter(b => b.status === 'queued' || b.status === 'running').slice(0, 3);
      const fresh = await Promise.all(live.map(b => api<Build>('/builds/' + b.id).catch(() => b)));
      const now = l.map(b => fresh.find(f => f.id === b.id) ?? b);
      if (old.current && read('vm-notify') === '1' && 'Notification' in window && Notification.permission === 'granted') for (const b of now) { const was = old.current.get(b.id); if (was && was !== b.status && b.finished) { try { new Notification(`${b.name}: ${STATUS[b.status].toLowerCase()}`, { icon: '/logo-180.png' }); } catch {} } }
      old.current = new Map(now.map(b => [b.id, b.status])); setList(now.filter(b => b.finished).slice(0, 12));
    }).catch(() => {});
    pull(); const t = setInterval(() => document.visibilityState === 'visible' && pull(), 45000); return () => clearInterval(t);
  }, [path]);
  useEffect(() => { if (!open) return; const f = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false); addEventListener('pointerdown', f); addEventListener('keydown', k); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', k); }; }, [open]);
  const fresh = list.filter(b => (b.finished ?? 0) > seen).length;
  return <div ref={box} className="relative"><button aria-label={`Уведомления${fresh ? `, новых: ${fresh}` : ''}`} aria-expanded={open} onClick={() => { setOpen(!open); const n = Date.now(); write(seenKey, String(n)); if (open) setSeen(n); }} className="relative size-11 grid place-items-center rounded-full text-dim hover:text-ink hover:bg-card2 transition-colors"><Bell size={21} />{fresh > 0 && <span className="absolute top-2.5 right-2.5 size-2.5 rounded-full bg-lime ring-2 ring-bg" />}</button>
    {open && <div className="enter absolute right-0 top-12 z-40 w-[min(320px,calc(100vw-32px))] card bg-card2 border-line2 shadow-2xl rows max-h-96 overflow-auto">{list.length ? list.map(b => <Link key={b.id} onClick={() => setOpen(false)} href={`/builds/?id=${b.id}`} className="block px-4 py-3 hover:bg-card"><span className={b.status === 'success' ? 'text-good' : b.status === 'failure' ? 'text-bad' : 'text-dim'}>{STATUS[b.status]}</span> <b className="font-medium">{b.name}</b><span className="block text-dim text-[13px]">{ago(b.finished!)}</span></Link>) : <p className="p-4 text-dim">Здесь появятся законченные сборки.</p>}</div>}</div>;
}
export type Cloud = { name: string; ok: boolean; status: string }[];
type Item = [string, string, LucideIcon];
const Brand = ({ size = 34 }: { size?: number }) => <><img src="/logo-96.png" alt="" width={size} height={size} className="rounded-[10px]" /><span className="font-semibold text-[17px] tracking-[-.03em] whitespace-nowrap">Coder Verifure</span></>;
/** Меню телефона: лист снизу */
function Sheet({ items, here, close }: { items: Item[]; here?: string; close: () => void }) {
  const me = useMe(), ref = useRef<HTMLDialogElement>(null), row = 'flex items-center gap-3.5 px-4 min-h-[54px] text-[17px] font-medium active:bg-card2';
  useEffect(() => { ref.current?.showModal(); }, []);
  const shut = () => ref.current?.close(), link = ([h, t, I]: Item) => <Link key={h} onClick={shut} href={h === '/' ? h : h + '/'} aria-current={here === h ? 'page' : undefined} className={cx(row, here === h && 'text-lime')}><I size={21} strokeWidth={1.8} aria-hidden className={here === h ? '' : 'text-dim'} />{t}<ChevronRight size={18} aria-hidden className="ml-auto text-line2" /></Link>;
  return <dialog ref={ref} aria-label="Меню" onClose={close} onClick={e => e.target === ref.current && shut()} className="sheet text-ink bg-bg2 fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none max-h-[90dvh] rounded-t-[28px] border-t border-line2 p-4 pt-3 pb-[max(18px,env(safe-area-inset-bottom))] backdrop:bg-black/60 backdrop:backdrop-blur-sm">
    <div className="grid gap-3"><div className="flex items-center gap-3 min-h-12">{me?.user ? <>{me.user.avatar && <img src={me.user.avatar} alt="" width={36} height={36} className="rounded-full" />}<span className="font-semibold text-[17px] truncate">{me.user.login}</span></> : <Brand />}<button onClick={shut} aria-label="Закрыть меню" className="ml-auto size-11 grid place-items-center rounded-full bg-card2"><X size={20} /></button></div>
      <nav aria-label="Все разделы" className="grid gap-3"><div className="card rows overflow-hidden">{items.slice(3, 8).map(link)}</div><div className="card rows overflow-hidden">{items.slice(8).map(link)}<a href={TG} target="_blank" rel="noopener" className={row}><Send size={21} strokeWidth={1.8} aria-hidden className="text-dim" />Помощь в Telegram<ArrowUpRight size={18} aria-hidden className="ml-auto text-line2" /></a></div></nav>
      {me && !me.user && <LinkBtn className="!min-h-13" href={me.ready ? '/login' : '/setup'} kind="main">{me.ready ? 'Войти через GitHub' : 'Запустить сервис'}</LinkBtn>}</div></dialog>;
}
export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname(), me = useMe(), [menu, setMenu] = useState(false), [find, setFind] = useState(false), [cloud, setCloud] = useState<Cloud | null>(null);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => { api<Cloud>('/cloud').then(setCloud, () => setCloud([])); const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFind(true); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const items: Item[] = [...NAV, ...(me?.user?.admin ? [['/admin', 'Админка', ShieldUser] as Item] : [])], here = path === '/' ? items[0] : items.slice(1).find(n => path.startsWith(n[0])), actions = cloud?.find(c => c.name === 'Actions'), icon = 'size-11 grid place-items-center rounded-full text-dim hover:text-ink hover:bg-card2 transition-colors';
  const dock = (on?: boolean) => cx('flex-1 min-w-0 min-h-[54px] rounded-[20px] grid justify-items-center content-center gap-0.5 text-[11.5px] font-medium transition-colors', on ? 'bg-white/10 text-lime' : 'text-dim');
  if (path.startsWith('/studio') || (path === '/' && !me?.user)) return <>{children}</>;
  return <div className="md:grid md:grid-cols-[248px_1fr] min-h-dvh">
    <aside className="hidden md:flex flex-col sticky top-0 h-dvh overflow-auto border-r border-line p-4 gap-5"><Link href="/" className="flex items-center gap-3 px-2 min-h-11"><Brand /></Link>
      <nav aria-label="Разделы" className="grid gap-0.5">{items.map(([h, t, I]) => { const on = here?.[0] === h; return <Link key={h} href={h === '/' ? h : h + '/'} aria-current={on ? 'page' : undefined} className={cx('flex items-center gap-3 rounded-xl px-3 min-h-10 font-medium transition-colors', on ? 'bg-card2 text-ink' : 'text-dim hover:text-ink')}><I size={18} strokeWidth={1.9} aria-hidden className={on ? 'text-lime' : ''} />{t}</Link>; })}</nav>
      <div className="mt-auto grid gap-3"><Ask />{me?.user ? <Link href="/settings/" className="flex items-center gap-3 px-2 min-h-11 font-medium">{me.user.avatar && <img src={me.user.avatar} alt="" width={30} height={30} className="rounded-full" />}<span className="truncate">{me.user.login}</span></Link> : me && <LinkBtn href={me.ready ? '/login' : '/setup'} kind="main">{me.ready ? 'Войти через GitHub' : 'Запустить сервис'}</LinkBtn>}</div></aside>
    <div className="min-w-0 flex flex-col"><header className="sticky top-0 z-30 bg-bg/80 backdrop-blur-xl pt-[env(safe-area-inset-top)]"><div className="flex items-center gap-2 px-4 md:px-8 min-h-16 max-w-[1120px] mx-auto"><Link href="/" className="md:hidden flex items-center gap-2.5 min-h-11"><Brand /></Link>
      <div className="ml-auto flex items-center gap-1 -mr-2">{actions && !actions.ok && <a href="https://www.githubstatus.com" target="_blank" rel="noopener" className="hidden sm:block text-warn px-2">У GitHub сбои, Mac могут задержаться</a>}<button onClick={() => setFind(true)} aria-label="Поиск" className={icon}><Search size={21} /></button>{me?.user && <Notices />}</div></div></header>
      <main className="flex-1 min-w-0 w-full max-w-[1120px] mx-auto px-4 md:px-8 pt-3 md:pt-6 pb-[calc(116px+env(safe-area-inset-bottom))] md:pb-14">{children}</main></div>
    <nav aria-label="Главное" className="glass md:hidden fixed z-30 inset-x-4 bottom-[max(14px,env(safe-area-inset-bottom))] max-w-[420px] mx-auto rounded-[26px] p-1.5 flex gap-1 shadow-[0_12px_32px_#000a]">{items.slice(0, 3).map(([h, t, I]) => <Link key={h} href={h === '/' ? h : h + '/'} aria-current={here?.[0] === h ? 'page' : undefined} className={dock(here?.[0] === h)}><I size={22} strokeWidth={1.9} aria-hidden />{t}</Link>)}<button onClick={() => setMenu(true)} aria-label="Меню" className={dock(here && !items.slice(0, 3).includes(here))}><Menu size={22} strokeWidth={1.9} aria-hidden />Меню</button></nav>
    {menu && <Sheet items={items} here={here?.[0]} close={() => setMenu(false)} />}{find && <Palette close={() => setFind(false)} />}</div>;
}
