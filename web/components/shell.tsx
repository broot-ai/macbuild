'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bot, Hammer, PackageSearch, Image as Img, Wrench, FolderGit2, HardDrive, Settings, ShieldUser, Search, Bell, X, ChevronDown, ChevronRight, Send, Smartphone, type LucideIcon } from 'lucide-react';
import { api, ago, STATUS, type Build, type Project } from '@/lib/api';
import { useMe } from '@/lib/me';
import { TOOLS } from '@/lib/tools';
import { Ask, cx, LinkBtn, TG } from './ui';

const NAV: [string, string, LucideIcon][] = [['/', 'Проекты', FolderGit2], ['/builds', 'Запуски', Hammer], ['/install', 'Установка', Smartphone], ['/agents', 'ИИ-агенты', Bot], ['/ipa', 'Проверка IPA', PackageSearch], ['/screenshots', 'Скриншоты', Img], ['/toolkit', 'Инструменты', Wrench], ['/storage', 'Файлы', HardDrive], ['/settings', 'Настройки', Settings]];

function Palette({ close }: { close: () => void }) {
  const [q, setQ] = useState(''), [data, setData] = useState<{ p: Project[]; b: Build[] }>({ p: [], b: [] }), [at, setAt] = useState(0), me = useMe(), router = useRouter(), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); if (me?.user) Promise.all([api('/projects'), api('/builds')]).then(([p, b]) => setData({ p, b }), () => {}); }, []); // eslint-disable-line
  const all = [...NAV.map(([h, t]) => ({ h: h === '/' ? h : h + '/', t, k: 'Раздел' })), ...TOOLS.map(t => ({ h: `/toolkit/?tool=${t.id}`, t: t.name, k: 'Инструмент' })), ...data.p.map(p => ({ h: `/studio/?p=${p.id}`, t: `${p.name} (${p.repo})`, k: 'Проект' })), ...data.b.map(b => ({ h: `/builds/?id=${b.id}`, t: `${b.name}, ${ago(b.created)}`, k: 'Запуск' }))];
  const hits = all.filter(x => x.t.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 9), open = (h: string) => { ref.current?.close(); router.push(h); };
  return <dialog ref={ref} onClose={close} onClick={e => e.target === ref.current && ref.current?.close()} className="enter mt-[12vh] mx-auto w-[min(560px,calc(100vw-24px))] rounded-xl border border-line2 bg-card text-ink p-0 backdrop:bg-black/65">
    <input autoFocus aria-label="Поиск" placeholder="Раздел, проект, сборка или инструмент" value={q} onChange={e => { setQ(e.target.value); setAt(0); }} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt(a => Math.min(a + 1, hits.length - 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setAt(a => Math.max(a - 1, 0)); } if (e.key === 'Enter' && hits[at]) open(hits[at].h); }} className="w-full bg-transparent px-4 min-h-12 outline-none border-b border-line" />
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
  return <div ref={box} className="relative"><button aria-label={`Уведомления${fresh ? `, новых: ${fresh}` : ''}`} aria-expanded={open} onClick={() => { setOpen(!open); const n = Date.now(); write(seenKey, String(n)); if (open) setSeen(n); }} className={cx(square, 'relative')}><Bell size={20} />{fresh > 0 && <span className="absolute -top-1 -right-1 size-3 rounded-full bg-lime ring-2 ring-bg" />}</button>
    {open && <div className="enter absolute right-0 top-12 z-40 w-[min(320px,calc(100vw-32px))] card bg-card2 border-line2 shadow-2xl rows max-h-96 overflow-auto">{list.length ? list.map(b => <Link key={b.id} onClick={() => setOpen(false)} href={`/builds/?id=${b.id}`} className="block px-4 py-3 hover:bg-card"><span className={b.status === 'success' ? 'text-good' : b.status === 'failure' ? 'text-bad' : 'text-dim'}>{STATUS[b.status]}</span> <b className="font-medium">{b.name}</b><span className="block text-dim text-[13px]">{ago(b.finished!)}</span></Link>) : <p className="p-4 text-dim">Здесь появятся законченные сборки.</p>}</div>}</div>;
}
export type Cloud = { name: string; ok: boolean; status: string }[];
type Item = [string, string, LucideIcon];
const square = 'size-11 grid place-items-center rounded-lg border border-line2 text-dim hover:text-ink hover:border-ink transition-colors';
/** Выезжающее меню телефона: разделы, проекты, помощь */
function Drawer({ items, here, close, find }: { items: Item[]; here?: string; close: () => void; find: () => void }) {
  const me = useMe(), [list, setList] = useState<Project[]>([]), box = useRef<HTMLElement>(null), row = 'flex items-center gap-4 min-h-13 px-3 rounded-lg text-[19px] hover:bg-card2';
  useEffect(() => { if (me?.user) api<Project[]>('/projects').then(l => setList(l.filter(p => !p.archived).slice(0, 6)), () => {}); const k = (e: KeyboardEvent) => e.key === 'Escape' && close(), o = document.body.style.overflow; document.body.style.overflow = 'hidden'; box.current?.focus(); addEventListener('keydown', k); return () => { document.body.style.overflow = o; removeEventListener('keydown', k); }; }, []); // eslint-disable-line
  const link = ([h, t, I]: Item) => <Link key={h} onClick={close} href={h === '/' ? h : h + '/'} aria-current={here === h ? 'page' : undefined} className={cx(row, here === h && 'bg-card2 font-semibold')}><I size={24} strokeWidth={1.7} className="text-dim shrink-0" />{t}</Link>, mark = (p: Project) => p.repo.split('/').pop()!;
  return <div className="md:hidden fixed inset-0 z-40 bg-[#59616ccc]" onClick={close}><nav ref={box} tabIndex={-1} aria-label="Меню" onClick={e => e.stopPropagation()} className="drawer outline-none flex flex-col w-[73vw] min-w-[280px] max-w-[360px] h-dvh overflow-auto bg-bg rounded-r-2xl px-3 pt-[max(16px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))]">
    <div className="flex items-center justify-between px-2 pb-5"><img src="/logo-96.png" alt="Coder Verifure" width={48} height={48} className="rounded-full ring-1 ring-line2" /><button aria-label="Закрыть меню" onClick={close} className="size-11 grid place-items-center text-dim"><X size={26} strokeWidth={1.7} /></button></div>
    <div className="grid gap-0.5">{items.slice(0, 4).map(link)}</div><hr className="my-4 border-line2" /><div className="grid gap-0.5">{items.slice(4).map(link)}<a href={TG} target="_blank" rel="noopener" className={row}><Send size={24} strokeWidth={1.7} className="text-dim shrink-0" />Помощь в Telegram</a></div>
    {me?.user ? <><hr className="my-4 border-line2" /><div className="flex items-center justify-between px-3"><p className="font-bold text-dim text-[16px]">Ваши проекты</p><button aria-label="Найти проект" onClick={() => { close(); find(); }} className="size-11 grid place-items-center text-dim"><Search size={22} /></button></div><div className="grid gap-0.5">{list.map(p => <Link key={p.id} href={`/studio/?p=${p.id}`} onClick={close} className={row}>{me.user!.avatar ? <img src={me.user!.avatar} alt="" width={26} height={26} className="rounded-full shrink-0" /> : <span className="size-6.5 rounded-full bg-line shrink-0" />}<span className="truncate text-[17px]">{p.repo.split('/')[0]}/{mark(p)}</span></Link>)}{!list.length && <p className="text-dim px-3">Здесь появятся ваши проекты.</p>}</div></> : me && <LinkBtn className="mt-6 !min-h-12" href={me.ready ? '/login' : '/setup'} kind="main">{me.ready ? 'Войти через GitHub' : 'Запустить сервис'}</LinkBtn>}</nav></div>;
}
export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname(), me = useMe(), [menu, setMenu] = useState(false), [find, setFind] = useState(false), [cloud, setCloud] = useState<Cloud | null>(null);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => { api<Cloud>('/cloud').then(setCloud, () => setCloud([])); const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFind(true); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const items: Item[] = [...NAV, ...(me?.user?.admin ? [['/admin', 'Админка', ShieldUser] as Item] : [])], here = path === '/' ? items[0] : items.slice(1).find(n => path.startsWith(n[0])), actions = cloud?.find(c => c.name === 'Actions');
  if (path.startsWith('/studio') || (path === '/' && !me?.user)) return <>{children}</>;
  const main = items.slice(0, 3), tabs = here && !main.includes(here) ? [...main.slice(0, 2), here] : main, tab = (on: boolean) => cx('shrink-0 px-2 min-h-12 inline-flex items-center gap-1.5 border-b-[3px] text-[17px] whitespace-nowrap', on ? 'border-coral text-ink font-semibold' : 'border-transparent text-dim');
  return <div className="md:grid md:grid-cols-[256px_1fr] min-h-dvh">
    <aside className="hidden md:flex flex-col sticky top-0 h-dvh overflow-auto border-r border-line bg-bg p-3"><Link href="/" className="flex items-center gap-3 px-2 min-h-12"><img src="/logo-96.png" alt="" width={36} height={36} className="rounded-full ring-1 ring-line2" /><span className="font-bold text-[17px] tracking-tight">Coder Verifure</span></Link>
      <nav aria-label="Разделы" className="grid gap-0.5 mt-4">{items.map(([h, t, I]) => { const on = here?.[0] === h; return <Link key={h} href={h === '/' ? h : h + '/'} aria-current={on ? 'page' : undefined} className={cx('flex items-center gap-3 rounded-lg px-3 min-h-10 transition-colors', on ? 'bg-card2 text-ink font-semibold' : 'text-dim hover:text-ink hover:bg-card2')}><I size={19} strokeWidth={1.8} />{t}</Link>; })}</nav>
      <div className="mt-auto pt-4 border-t border-line grid gap-3"><div className="grid gap-2 px-2"><p className="text-dim text-[13px]">Вопросы и помощь</p><Ask /></div>{me?.user ? <Link href="/settings/" className="flex items-center gap-3 px-2 rounded-lg min-h-11 hover:bg-card2">{me.user.avatar ? <img src={me.user.avatar} alt="" width={30} height={30} className="rounded-full" /> : <span className="size-7 rounded-full bg-line2" />}<span className="min-w-0"><span className="block truncate font-medium">{me.user.login}</span><span className="block text-dim text-[13px]">Бесплатно</span></span></Link> : me && <LinkBtn href={me.ready ? '/login' : '/setup'} kind="main">{me.ready ? 'Войти через GitHub' : 'Запустить сервис'}</LinkBtn>}</div></aside>
    {menu && <Drawer items={items} here={here?.[0]} close={() => setMenu(false)} find={() => setFind(true)} />}
    <div className="min-w-0 flex flex-col"><header className="sticky top-0 z-30 bg-bg/95 border-b border-line2 pt-[env(safe-area-inset-top)]"><div className="flex items-center gap-2 px-3 md:px-6 min-h-16">
      <button aria-label="Меню" onClick={() => setMenu(true)} className={cx(square, 'md:hidden')}><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><path d="M3 6h16M3 11h16M3 16h16" stroke="currentColor" strokeWidth="1.9" /></svg></button>
      <div className="flex items-center gap-1.5 min-w-0"><Link href="/" className="md:hidden font-bold text-[17px] truncate ml-1">Coder Verifure</Link><span className="hidden md:inline text-dim">Coder Verifure</span><ChevronRight size={14} className="hidden md:inline text-dim" /><span className="hidden md:inline font-semibold truncate">{here?.[1]}</span></div>
      <div className="ml-auto flex items-center gap-2"><button onClick={() => setFind(true)} aria-label="Поиск" className={cx(square, 'lg:!flex lg:items-center lg:gap-2 lg:px-3 lg:!w-56')}><Search size={20} /><span className="hidden lg:inline">Поиск</span><kbd className="hidden lg:inline ml-auto font-sans text-[12px]">Ctrl K</kbd></button>
        {actions && <a href="https://www.githubstatus.com" target="_blank" rel="noopener" title="Состояние Mac на GitHub" className="hidden sm:flex items-center gap-2 px-2.5 min-h-10 text-dim hover:text-ink"><span className={cx('size-2 rounded-full', actions.ok ? 'bg-good' : 'bg-warn')} />GitHub {actions.ok ? 'работает' : 'со сбоями'}</a>}
        {me?.user && <Notices />}{me?.user?.avatar && <Link href="/settings/" aria-label="Настройки профиля" className="shrink-0"><img src={me.user.avatar} alt="" width={40} height={40} className="rounded-full ring-1 ring-line2" /></Link>}</div></div>
      <nav aria-label="Быстрый переход" className="md:hidden flex items-center gap-2 px-3 overflow-x-auto [scrollbar-width:none]">{tabs.map(n => <Link key={n[0]} href={n[0] === '/' ? '/' : n[0] + '/'} aria-current={n === here ? 'page' : undefined} className={tab(n === here)}>{n[1]}</Link>)}<span aria-hidden className="w-px h-6 bg-line shrink-0" /><button onClick={() => setMenu(true)} className={tab(false)}>Ещё<ChevronDown size={16} /></button></nav></header>
      <main className="flex-1 min-w-0 w-full max-w-[1240px] mx-auto px-4 md:px-6 py-7 pb-[max(48px,env(safe-area-inset-bottom))]">{children}</main></div>
    {find && <Palette close={() => setFind(false)} />}</div>;
}
