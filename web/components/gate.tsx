'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Send } from 'lucide-react';
import { api } from '@/lib/api';
import { insideTelegram, useMe, useReload } from '@/lib/me';
import { Btn, LinkBtn, Problem, Skeleton } from './ui';

const GIVES = ['Готовый IPA приходит файлом', 'Живая карточка показывает ход сборки', 'Запуск, код и версии прямо в чате', 'Напоминание до конца подписи'];
/** Без бота дальше не пускаем: он нужен, чтобы присылать IPA и следить за сборкой при закрытой странице */
export default function Gate() {
  const me = useMe()!, reload = useReload(), [link, setLink] = useState<{ url: string; app: string }>(), [err, setErr] = useState<unknown>(), [busy, setBusy] = useState(false), [went, setWent] = useState(false), tg = insideTelegram();
  const get = () => { setErr(undefined); api<{ url: string; app: string }>('/telegram/link', {}).then(setLink, setErr); };
  useEffect(() => { if (tg) return; get(); const t = setInterval(get, 6e5); return () => clearInterval(t); }, []); // eslint-disable-line
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') reload(); }, t = setInterval(f, 3000); document.addEventListener('visibilitychange', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); }; }, [reload]);
  const join = async () => { setBusy(true); setErr(undefined); try { await api('/telegram/enter', { data: tg!.data, link: true }); reload(); } catch (e) { setErr(e); } setBusy(false); };
  return <main className="min-h-dvh flex flex-col justify-center px-5 py-[max(24px,env(safe-area-inset-top))]"><div className="enter w-full max-w-md mx-auto grid gap-7">
    <div className="grid gap-3"><img src="/logo-96.png" alt="" width={56} height={56} className="rounded-2xl" /><h1>Привяжите Telegram</h1><p className="text-dim">Последний шаг. Бот пришлёт готовое приложение и следит за сборкой, пока страница закрыта.</p></div>
    <ul className="card rows">{GIVES.map(t => <li key={t} className="flex items-center gap-3 px-4 py-3"><Check size={18} className="text-lime shrink-0" aria-hidden />{t}</li>)}</ul>
    {!!err && <Problem error={err} retry={tg ? undefined : get} />}
    {tg ? <Btn kind="main" icon={Send} busy={busy} onClick={join} className="!min-h-13">Привязать: {tg.name}</Btn>
      : link ? <div className="grid gap-3"><a href={link.url} target="_blank" rel="noopener" onClick={() => setWent(true)} className="btn btn-main font-semibold inline-flex items-center justify-center gap-2 rounded-xl min-h-13 text-[16px]"><Send size={18} aria-hidden />Открыть бота</a><p className="text-dim text-center" role="status">{went ? 'Нажмите в боте «Старт» и вернитесь сюда. Страница откроется сама.' : 'В боте нажмите «Старт».'}</p>{went && <a href={link.app} className="underline text-center min-h-11 content-center">Не открылось? Откройте приложение Telegram</a>}</div> : !err && <Skeleton n={1} h={52} />}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4"><span className="text-dim truncate">Вы вошли как {me.user!.login}</span><div className="flex gap-1">{me.user!.admin && <Link href="/admin/" className="px-3 min-h-11 content-center text-dim hover:text-ink">Админка</Link>}<Btn kind="ghost" className="!px-3" onClick={async () => { await api('/logout', {}).catch(() => {}); location.href = '/'; }}>Выйти</Btn></div></div>
  </div></main>;
}
