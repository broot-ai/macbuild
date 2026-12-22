'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Archive, Ellipsis, FolderGit2, PackageSearch, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { api, ago, MODE, type Project } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Badge, Btn, Input, LinkBtn, Modal, Page, Problem, Skeleton, useLoad, useToast } from '@/components/ui';
import { ProjectForm } from '@/components/project';
import { Phone } from '@/components/phone';

const LOOP: [string, string][] = [['Откройте код из GitHub', 'Swift или сайт. Если кода ещё нет, добавим стартовое приложение.'], ['Нажмите «Запустить»', 'Настоящий Mac соберёт проект и откроет его на iPhone. Вы увидите видео и снимки экрана.'], ['Подключите своего ИИ-агента', 'Claude, ChatGPT, Cursor и другие сами правят код, запускают его и смотрят на снимки экрана.'], ['Или отдайте ошибку вручную', 'Соберём для ChatGPT или Claude точную задачу: ошибка, строка, нужные файлы.'], ['Вставьте ответ', 'Код сам встанет в нужные файлы. Если ИИ прислал обрывок, предупредим до того, как он сломает проект.'], ['Поставьте на свой iPhone', 'Приложение подписывается вашим бесплатным Apple ID. На iOS 27 можно обойтись без компьютера.'], ['Стало хуже? Верните версию', 'Каждое сохранение можно откатить одним нажатием.']];
function Guest() {
  const me = useMe();
  return <div className="enter grid gap-12 pt-2 md:pt-8"><div className="grid gap-10 md:grid-cols-[1fr_260px] items-center"><div className="grid gap-5"><h1 className="!text-[clamp(30px,6.5vw,52px)] !leading-[1.04] !tracking-[-.04em]">Увидьте своё приложение на iPhone. Mac не нужен</h1><p className="text-dim text-base max-w-[54ch]">VibeMac запускает код, который вы пишете с ИИ, на настоящем Mac. Если что-то сломалось, помогает быстро это исправить.</p>
      <div className="flex flex-wrap gap-2"><LinkBtn href={me?.ready ? '/login' : '/setup'} kind="main">{me?.ready ? 'Войти через GitHub' : 'Запустить сервис'}</LinkBtn><LinkBtn href="/ipa/" icon={PackageSearch}>Проверить IPA без входа</LinkBtn></div></div>
      <Phone max={260} className="w-full h-[430px] md:h-[535px]"><div className="size-full bg-[#f2f4ef] text-[#10160a] flex flex-col justify-center px-[12%] gap-3"><p className="text-[34px] font-bold leading-none tracking-tight">Ваше<br />приложение</p><p className="text-base text-[#4c574f]">Появится здесь после первого запуска</p></div></Phone></div>
    <section className="grid gap-4"><h2 className="!text-xl">Как идёт работа</h2><ol className="rows border-y border-line">{LOOP.map(([t, d], i) => <li key={t} className="grid grid-cols-[32px_1fr] md:grid-cols-[32px_280px_1fr] gap-x-3 py-4"><span className="text-lime font-semibold tabular-nums">{i + 1}</span><span className="font-medium">{t}</span><span className="text-dim col-start-2 md:col-start-3">{d}</span></li>)}</ol></section>
    <section className="grid gap-3 max-w-[70ch]"><h2 className="!text-xl">Что важно знать</h2><p className="text-dim">Сервис бесплатный. Mac даёт GitHub: для открытых репозиториев минуты бесплатны, для закрытых тратится ваш месячный лимит. В часы пик приходится ждать очереди.</p><p className="text-dim">Нажимать на экран iPhone пока нельзя: вы видите запись и снимки. На свой iPhone приложение ставится бесплатной программой: siboot, AltStore, SideStore или Sideloadly. Подписывает его ваш Apple ID.</p></section></div>;
}
function Card({ p, reload }: { p: Project; reload: () => void }) {
  const toast = useToast(), [menu, setMenu] = useState(false), [edit, setEdit] = useState(false), [del, setDel] = useState(false), [busy, setBusy] = useState(false);
  const act = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); setMenu(false); setDel(false); reload(); } catch (e) { toast((e as Error).message, true); } setBusy(false); };
  return <div className="flex items-center pr-2 hover:bg-card2 transition-colors"><Link href={`/studio/?p=${p.id}`} className="flex flex-1 min-w-0 items-center gap-3 pl-4 py-3.5"><span aria-hidden className="size-10 rounded-[10px] bg-bg2 border border-line2 grid place-items-center font-semibold text-lime shrink-0">{p.name[0]?.toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block font-medium truncate">{p.name}</span><span className="block text-dim text-[13px] truncate">{p.last ? `Запуск ${ago(p.last.created)}` : MODE[p.mode] === 'Xcode' ? 'Swift, ещё не запускали' : `${MODE[p.mode]}, ещё не запускали`}</span></span>{p.last && <Badge status={p.last.status} />}</Link>
    <Btn kind="ghost" aria-label={`Действия: ${p.name}`} icon={Ellipsis} onClick={() => setMenu(true)} />
    {menu && !edit && !del && <Modal title={p.name} close={() => setMenu(false)}><p className="text-dim break-all">{p.repo}</p><div className="grid gap-2"><Btn icon={Pencil} onClick={() => setEdit(true)}>Настройки проекта</Btn><LinkBtn href={`/builds/?project=${p.id}`} icon={Play}>Все запуски</LinkBtn><Btn icon={Archive} busy={busy} onClick={() => act(async () => { await api('/projects', { ...p, archived: !p.archived }); toast(p.archived ? 'Проект снова в списке' : 'Проект в архиве'); })}>{p.archived ? 'Вернуть из архива' : 'В архив'}</Btn><Btn kind="danger" icon={Trash2} onClick={() => setDel(true)}>Удалить</Btn></div></Modal>}
    {edit && <ProjectForm project={p} close={() => { setEdit(false); setMenu(false); }} done={() => { setEdit(false); setMenu(false); reload(); }} />}
    {del && <Modal title={`Удалить «${p.name}»?`} close={() => { setDel(false); setMenu(false); }}><p className="text-dim">Удалим проект и историю его запусков из VibeMac. Код на GitHub останется.</p><Btn kind="danger" busy={busy} onClick={() => act(() => api('/projects/delete', { id: p.id }))}>Удалить проект</Btn></Modal>}</div>;
}
export default function Home() {
  const me = useMe(), router = useRouter(), params = useSearchParams(), on = !!me?.user, { data, error, reload } = useLoad(() => on ? api<Project[]>('/projects') : Promise.resolve(undefined), [on]), [make, setMake] = useState(false), [q, setQ] = useState(''), [old, setOld] = useState(false);
  useEffect(() => { if (on && (params.get('new') || params.get('installed'))) setMake(true); }, [params, on]);
  if (!me) return <Skeleton n={4} />;
  if (!on) return <Guest />;
  if (error) return <Problem error={error} retry={reload} />;
  if (!data) return <Skeleton n={4} h={68} />;
  const list = data.filter(p => p.archived === old && `${p.name} ${p.repo}`.toLowerCase().includes(q.toLowerCase())), arch = data.filter(p => p.archived).length;
  return <Page title={old ? 'Архив' : 'Проекты'} actions={<>{(arch > 0 || old) && <Btn kind="ghost" onClick={() => setOld(!old)}>{old ? 'К проектам' : `Архив (${arch})`}</Btn>}<Btn kind="main" icon={Plus} onClick={() => setMake(true)}>Новый проект</Btn></>}>
    {data.length > 6 && <Input type="search" aria-label="Найти проект" placeholder="Найти проект" value={q} onChange={e => setQ(e.target.value)} className="sm:max-w-xs" />}
    {list.length ? <div className="card rows overflow-hidden">{list.map(p => <Card key={p.id} p={p} reload={reload} />)}</div> : data.length ? <p className="text-dim">Здесь пусто.</p> : <div className="card p-6 md:p-8 grid gap-3 justify-items-start"><FolderGit2 size={24} className="text-lime" /><h2 className="!text-lg">Откройте первый проект</h2><p className="text-dim max-w-[56ch]">Выберите репозиторий с кодом. Если кода ещё нет, подойдёт пустой: мы добавим рабочее приложение, и вы сразу увидите его на iPhone.</p><Btn kind="main" icon={Plus} onClick={() => setMake(true)}>Новый проект</Btn></div>}
    {make && <ProjectForm close={() => { setMake(false); if (params.size) router.replace('/'); }} done={id => router.push(`/studio/?p=${id}`)} />}</Page>;
}
