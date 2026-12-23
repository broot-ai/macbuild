'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Download } from 'lucide-react';
import { ago, api, size } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Btn, LinkBtn, Page, Section, useLoad, useToast } from '@/components/ui';
import { Phone } from '@/components/phone';

const CAN = ['Все проекты, код и сборки на Swift, без браузера', 'Живой iPhone: нажимаете на своё приложение пальцем', 'Готовый IPA сразу в «Файлы»', 'Напоминание о подписи прямо на iPhone', 'Запуск сборки через Siri и «Команды»'];
export default function Mobile() {
  const me = useMe(), toast = useToast(), [done, setDone] = useState(false), v = useLoad(() => fetch('/app/version.json').then(r => (r.ok ? r.json() as Promise<{ version: string; size: number }> : null)), []), mine = useLoad(() => me?.user ? api<{ id: string; name: string; seen: number }[]>('/apps') : Promise.resolve([]), [me?.user?.login]);
  const link = typeof location === 'undefined' ? '' : `${location.origin}/app/CoderVerifure.ipa`, copy = () => navigator.clipboard.writeText(link).then(() => { setDone(true); toast('Ссылка скопирована'); }, () => toast('Не удалось скопировать. Нажмите «Скачать IPA».', true));
  return <Page title="Приложение для iPhone"><div className="grid gap-10 md:grid-cols-[1fr_250px] md:items-start"><div className="grid gap-9 max-w-2xl min-w-0">
    <p className="text-[17px] text-dim">Coder Verifure целиком в приложении. Ставится так же, как ваши собственные IPA.</p>
    {v.data === null ? <div className="card p-5"><p className="font-medium">Приложение ещё собирается</p><p className="text-dim">Зайдите чуть позже.</p></div> : <div className="flex flex-wrap items-center gap-3"><LinkBtn kind="main" icon={Download} href="/app/CoderVerifure.ipa" className="!min-h-12 !px-5">Скачать IPA</LinkBtn><Btn icon={done ? Check : Copy} onClick={copy} className="!min-h-12">Ссылка для siboot</Btn>{v.data && <span className="text-dim">Версия {v.data.version}, {size(v.data.size)}</span>}</div>}
    {!!mine.data?.length && <div className="card alarm !border-good/40 !bg-card p-4"><p className="font-medium text-good">Приложение подключено</p><p className="text-dim">{mine.data[0].name}, {ago(mine.data[0].seen)}</p></div>}
    <Section title="Как поставить"><ol className="card rows">{[['Включите Loopback', 'В приложении WireGuard. Другой VPN на это время выключите.'], ['Откройте siboot', 'В a-Shell mini напишите siboot и нажмите Return.'], ['Выберите Custom .ipa', 'Нажмите Choose an IPA и возьмите файл из «Загрузок». Или вставьте ссылку и нажмите Get.'], ['Нажмите Install', 'Потом откройте приложение и войдите через GitHub.']].map(([t, d], i) => <li key={t} className="grid grid-cols-[30px_1fr] gap-x-3 px-4 py-3.5"><span className="show !leading-none text-lime text-[26px]">{i + 1}</span><span className="font-medium">{t}</span><span className="col-start-2 text-dim">{d}</span></li>)}</ol><p><Link className="underline" href="/install/">Ставите впервые? Подробная инструкция с картинками</Link></p></Section>
    <Section title="Что внутри"><ul className="card rows">{CAN.map(t => <li key={t} className="flex gap-3 px-4 py-3"><Check size={18} className="text-lime shrink-0 mt-0.5" aria-hidden />{t}</li>)}</ul></Section>
    <Section title="Что важно знать"><ul className="list-disc pl-5 grid gap-2 marker:text-dim"><li>Нужен iPhone с iOS 17 или новее. Жидкое стекло есть с iOS 26.</li><li>С бесплатным Apple ID подпись работает 7 дней, приложение напомнит заранее.</li><li>Ставить другие IPA само приложение не может, этого не разрешает Apple. Их по-прежнему ставит siboot.</li></ul></Section></div>
    <Phone max={250} className="hidden md:grid h-[515px]"><div className="relative size-full"><img className="photo" src="/hero.webp" alt="" /><div className="shade" /><p className="show absolute inset-x-5 bottom-10 text-[52px] text-ink">Coder<br />Verifure</p></div></Phone></div></Page>;
}
