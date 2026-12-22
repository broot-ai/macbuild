'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bot, Hammer, PackageSearch, Image as Img, Wrench, FolderGit2, HardDrive, Settings, ShieldUser, Search, Bell, Send, Keyboard as KeyboardIcon, Smartphone, type LucideIcon } from 'lucide-react';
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
  return <dialog ref={ref} onClose={close} onClick={e => e.target === ref.current && ref.current?.close()} className="enter mt-[12vh] mx-auto w-[min(560px,calc(100vw-24px))] card text-ink p-0 backdrop:bg-black/70">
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
  return <div ref={box} className="relative"><button aria-label={`Уведомления${fresh ? `, новых: ${fresh}` : ''}`} aria-expanded={open} onClick={() => { setOpen(!open); const n = Date.now(); write(seenKey, String(n)); if (open) setSeen(n); }} className="relative size-11 grid place-items-center text-ink/85 hover:text-ink"><Bell size={23} />{fresh > 0 && <span className="led led-on absolute bottom-0.5 w-5" />}</button>
    {open && <div className="enter absolute right-0 top-12 z-40 w-[min(320px,calc(100vw-32px))] card rows max-h-96 overflow-auto">{list.length ? list.map(b => <Link key={b.id} onClick={() => setOpen(false)} href={`/builds/?id=${b.id}`} className="block px-4 py-3 hover:bg-card"><span className={b.status === 'success' ? 'text-good' : b.status === 'failure' ? 'text-bad' : 'text-dim'}>{STATUS[b.status]}</span> <b className="font-medium">{b.name}</b><span className="block text-dim text-[13px]">{ago(b.finished!)}</span></Link>) : <p className="p-4 text-dim">Здесь появятся законченные сборки.</p>}</div>}</div>;
}
export type Cloud = { name: string; ok: boolean; status: string }[];
type Item = [string, string, LucideIcon];
const Mark = ({ className }: { className?: string }) => <span className={cx('show !leading-[.8] text-ink', className)}>Coder Verifure</span>;
/** Меню телефона: клавиатура, у каждого раздела своя клавиша, пробел создаёт проект */
function Keyboard({ items, here, close }: { items: Item[]; here?: string; close: () => void }) {
  const me = useMe(), router = useRouter(), ref = useRef<HTMLDialogElement>(null), cap = 'key min-h-[82px] p-2.5 flex flex-col justify-between items-start text-left text-[16px] leading-[1.1] font-semibold';
  useEffect(() => { ref.current?.showModal(); }, []);
  const shut = () => ref.current?.close();
  return <dialog ref={ref} aria-label="Меню" onClose={close} onClick={e => e.target === ref.current && shut()} className="drawer deck text-ink fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none max-h-[94dvh] rounded-t-[26px] p-3 pt-4 pb-[max(14px,env(safe-area-inset-bottom))] backdrop:bg-black/70">
    <div className="grid gap-2"><div className="flex items-center gap-2"><button onClick={shut} aria-label="Закрыть меню" className="key min-h-11 px-4 font-semibold">esc</button><Mark className="text-[30px] ml-auto pr-1" /></div>
      <nav aria-label="Все разделы" className="grid grid-cols-3 gap-2">{items.map(([h, t, I]) => <Link key={h} onClick={shut} href={h === '/' ? h : h + '/'} aria-current={here === h ? 'page' : undefined} className={cx(cap, here === h && 'key-lit')}><I size={21} strokeWidth={1.9} aria-hidden />{t}</Link>)}<a href={TG} target="_blank" rel="noopener" className={cap}><Send size={21} strokeWidth={1.9} aria-hidden />Помощь</a></nav>
      {me?.user ? <button onClick={() => { shut(); router.push('/?new=1'); }} className="key key-sand min-h-14 text-[18px] font-bold">Новый проект</button> : me && <LinkBtn className="!min-h-14 !text-[18px]" href={me.ready ? '/login' : '/setup'} kind="main">{me.ready ? 'Войти через GitHub' : 'Запустить сервис'}</LinkBtn>}</div></dialog>;
}
export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname(), me = useMe(), [menu, setMenu] = useState(false), [find, setFind] = useState(false), [cloud, setCloud] = useState<Cloud | null>(null);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => { api<Cloud>('/cloud').then(setCloud, () => setCloud([])); const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFind(true); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const items: Item[] = [...NAV, ...(me?.user?.admin ? [['/admin', 'Админка', ShieldUser] as Item] : [])], here = path === '/' ? items[0] : items.slice(1).find(n => path.startsWith(n[0])), actions = cloud?.find(c => c.name === 'Actions'), icon = 'size-11 grid place-items-center text-ink/85 hover:text-ink', dock = 'key flex-1 min-w-0 min-h-[58px] grid justify-items-center content-center gap-0.5 text-[14px] max-[350px]:text-[12.5px] font-semibold';
  if (path.startsWith('/studio') || (path === '/' && !me?.user)) return <>{children}</>;
  return <div className="relative md:grid md:grid-cols-[264px_1fr] min-h-dvh"><div className="ridge" aria-hidden><img src="/hero.webp" alt="" /></div>
    <aside className="hidden md:flex flex-col sticky top-0 h-dvh overflow-auto p-4"><div className="deck rounded-[20px] flex-1 flex flex-col gap-2 p-3"><Link href="/" className="px-2 pt-2 pb-3"><Mark className="text-[54px] block" /></Link>
      <nav aria-label="Разделы" className="grid gap-1.5">{items.map(([h, t, I]) => { const on = here?.[0] === h; return <Link key={h} href={h === '/' ? h : h + '/'} aria-current={on ? 'page' : undefined} className={cx('key flex items-center gap-3 px-3 min-h-11 font-semibold', on && 'key-lit')}><I size={19} aria-hidden />{t}</Link>; })}</nav>
      <div className="mt-auto pt-3 grid gap-2"><Ask />{me?.user ? <Link href="/settings/" className="flex items-center gap-3 px-2 min-h-12 font-semibold">{me.user.avatar && <img src={me.user.avatar} alt="" width={32} height={32} className="rounded-lg" />}<span className="truncate">{me.user.login}</span></Link> : me && <LinkBtn href={me.ready ? '/login' : '/setup'} kind="main">{me.ready ? 'Войти через GitHub' : 'Запустить сервис'}</LinkBtn>}</div></div></aside>
    <div className="relative min-w-0 flex flex-col"><header className="pt-[max(10px,env(safe-area-inset-top))] px-4 md:px-8 flex items-center min-h-16 max-w-[1240px] w-full mx-auto"><Link href="/" className="md:hidden pt-1"><Mark className="text-[31px]" /></Link>
      <div className="ml-auto flex items-center gap-1">{actions && !actions.ok && <a href="https://www.githubstatus.com" target="_blank" rel="noopener" className="hidden sm:block text-warn font-semibold px-2">У GitHub сбои, Mac могут задержаться</a>}<button onClick={() => setFind(true)} aria-label="Поиск" className={icon}><Search size={23} /></button>{me?.user && <Notices />}</div></header>
      <main className="flex-1 min-w-0 w-full max-w-[1240px] mx-auto px-4 md:px-8 pt-5 pb-[calc(120px+env(safe-area-inset-bottom))] md:pb-14">{children}</main></div>
    <nav aria-label="Главное" className="deck md:hidden fixed inset-x-0 bottom-0 z-30 rounded-t-[22px] px-2.5 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))] flex gap-2">{items.slice(0, 3).map(([h, t, I]) => <Link key={h} href={h === '/' ? h : h + '/'} aria-current={here?.[0] === h ? 'page' : undefined} className={cx(dock, here?.[0] === h && 'key-lit')}><I size={21} aria-hidden />{t}</Link>)}<button onClick={() => setMenu(true)} aria-label="Меню" className={cx(dock, here && !items.slice(0, 3).includes(here) && 'key-lit')}><KeyboardIcon size={21} aria-hidden />Меню</button></nav>
    {menu && <Keyboard items={items} here={here?.[0]} close={() => setMenu(false)} />}{find && <Palette close={() => setFind(false)} />}</div>;
}
