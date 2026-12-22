'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { api, type Project } from '@/lib/api';
import { Btn, LinkBtn, cx } from './ui';
const KEY = 'path-done', STEPS = ['Код', 'Проект', 'IPA', 'iPhone'];
/** Путь новичка: видно, где вы, и одна кнопка, что нажать дальше. После установки исчезает навсегда */
export function Path({ list, make }: { list: Project[]; make: () => void }) {
  const [hide, setHide] = useState(true), [repos, setRepos] = useState<number>(), none = !list.length;
  useEffect(() => { try { setHide(localStorage.getItem(KEY) === '1'); } catch { setHide(false); } }, []);
  useEffect(() => { if (none) api<unknown[]>('/repos').then(r => setRepos(r.length), () => setRepos(1)); }, [none]);
  if ((hide && !none) || (none && repos === undefined)) return none ? <div className="skeleton h-52" /> : null;
  const ok = list.find(p => p.last?.status === 'success'), live = list.find(p => p.last?.status === 'queued' || p.last?.status === 'running'), p = live ?? list[0], bad = p?.last?.status === 'failure';
  const at = none ? (repos ? 1 : 0) : ok ? 3 : 2;
  const [title, text, more] = [
    ['Создайте репозиторий', 'Это папка для кода на GitHub. Создайте её и откройте к ней доступ.', 'repo'],
    ['Откройте первый проект', 'Подойдёт и пустой репозиторий: добавим рабочее приложение или ваш ZIP.', 'project'],
    live ? ['Mac собирает IPA', 'Обычно это занимает 10–20 минут вместе с очередью.', 'wait'] : bad ? ['Сборка не удалась', 'Покажем причину простыми словами и поможем исправить с ИИ.', 'error'] : ['Соберите IPA', 'Откройте проект и нажмите «Запустить». Дальше всё сделает Mac.', 'build'],
    ['Поставьте на iPhone', 'IPA готов. Подпишите его своим Apple ID по инструкции.', 'ipa'],
  ][at];
  return <section aria-label="Что делать дальше" className="card p-5 grid gap-4"><ol className="flex gap-1.5">{STEPS.map((s, i) => <li key={s} aria-current={i === at ? 'step' : undefined} className="flex-1 min-w-0 grid gap-2"><span className={cx('h-1 rounded-full', i < at ? 'bg-good' : i === at ? 'bg-lime' : 'bg-line2')} /><span className={cx('text-[12.5px] truncate flex items-center gap-1', i === at ? 'text-ink font-medium' : 'text-dim')}>{i < at && <Check size={12} strokeWidth={3} aria-label="Готово" className="text-good shrink-0" />}{s}</span></li>)}</ol>
    <div className="grid gap-1"><h2>{title}</h2><p className="text-dim">{text}</p></div>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{at === 0 ? <LinkBtn kind="main" href="/guide/?t=repo">Как создать</LinkBtn> : at === 1 ? <Btn kind="main" onClick={make}>Новый проект</Btn> : at === 2 ? <LinkBtn kind="main" href={live ? `/builds/?id=${live.last!.id}` : `/studio/?p=${p.id}`}>{live ? 'Смотреть сборку' : bad ? 'Посмотреть ошибку' : 'Открыть проект'}</LinkBtn> : <LinkBtn kind="main" href={`/install/?id=${ok!.last!.id}`}>Установить</LinkBtn>}
      {at === 3 ? <button className="text-dim underline min-h-11" onClick={() => { setHide(true); try { localStorage.setItem(KEY, '1'); } catch {} }}>Уже установил</button> : <Link className="text-dim underline inline-flex items-center min-h-11" href={at ? `/guide/?t=${more}` : '/guide/?t=access'}>{at ? 'Подробнее' : 'Открыть доступ'}</Link>}</div></section>;
}
