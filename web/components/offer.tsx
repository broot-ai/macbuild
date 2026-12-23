'use client';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '@/lib/api';
import { LinkBtn } from './ui';
const KEY = 'app-offer';
/** Настройка закончена: предлагаем поставить приложение. Исчезает, когда в нём вошли или карточку закрыли */
export function Offer() {
  const [on, setOn] = useState(false);
  useEffect(() => { let shut = false; try { shut = localStorage.getItem(KEY) === '1'; } catch {} if (shut) return; Promise.all([fetch('/app/version.json').then(r => r.ok, () => false), api<unknown[]>('/apps').catch(() => [1])]).then(([ready, mine]) => setOn(ready && !mine.length)); }, []);
  if (!on) return null;
  return <section aria-label="Приложение для iPhone" className="card relative p-5 flex items-center gap-4"><img src="/logo-96.png" alt="" width={64} height={64} className="rounded-[15px] shrink-0 self-start" /><div className="grid gap-3 justify-items-start pr-7"><div><h2>Поставьте приложение</h2><p className="text-dim">Проекты, сборка и живой iPhone на Swift, без браузера.</p></div><LinkBtn kind="main" href="/mobile/">Установить</LinkBtn></div>
    <button aria-label="Не показывать" onClick={() => { setOn(false); try { localStorage.setItem(KEY, '1'); } catch {} }} className="absolute right-1 top-1 size-11 grid place-items-center text-dim hover:text-ink"><X size={19} /></button></section>;
}
