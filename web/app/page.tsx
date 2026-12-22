'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Archive, Ellipsis, FolderGit2, Pencil, Play, Plus, Send, Smartphone, Trash2 } from 'lucide-react';
import { api, ago, MODE, STATUS, type Project } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Ask, Btn, Input, LinkBtn, Modal, Page, Problem, Skeleton, StatusDot, TG, useLoad, useToast } from '@/components/ui';
import { ProjectForm } from '@/components/project';
import { Phone } from '@/components/phone';

const LOOP: [string, string][] = [['Откройте код из GitHub', 'Swift или сайт. Если кода ещё нет, добавим стартовое приложение.'], ['Нажмите «Запустить»', 'Настоящий Mac соберёт проект и откроет его на iPhone. Вы увидите видео и снимки экрана.'], ['Подключите своего ИИ-агента', 'Claude, ChatGPT, Cursor и другие сами правят код, запускают его и смотрят на снимки экрана.'], ['Или отдайте ошибку вручную', 'Соберём для ChatGPT или Claude точную задачу: ошибка, строка, нужные файлы.'], ['Вставьте ответ', 'Код сам встанет в нужные файлы. Если ИИ прислал обрывок, предупредим до того, как он сломает проект.'], ['Поставьте на свой iPhone', 'Приложение подписывается вашим бесплатным Apple ID. На iOS 27 можно обойтись без компьютера.'], ['Стало хуже? Верните версию', 'Каждое сохранение можно откатить одним нажатием.']];
function Guest() {
  const me = useMe();
  return <div className="bg-bg">
    <section className="relative min-h-svh flex flex-col justify-between overflow-hidden"><img className="photo" src="/hero.webp" alt="Парень в худи лежит на горе ноутбуков" /><div className="shade" />
      <header className="relative flex items-center justify-between gap-3 px-4 md:px-10 pt-[max(16px,env(safe-area-inset-top))]"><img src="/logo-96.png" alt="Coder Verifure" width={52} height={52} className="rounded-[13px] ring-1 ring-white/40 shadow-xl" /><a href={TG} target="_blank" rel="noopener" className="inline-flex items-center gap-2 rounded-full min-h-11 px-4 bg-black/45 backdrop-blur-md border border-white/15 hover:bg-black/65 transition-colors"><Send size={16} />Telegram</a></header>
      <div className="relative grid gap-5 md:grid-cols-[1fr_minmax(320px,420px)] md:items-end px-4 md:px-10 pb-[max(28px,env(safe-area-inset-bottom))]"><h1 className="show !font-extrabold !leading-[.82] !text-[clamp(72px,27vw,210px)] md:!text-[clamp(110px,15vw,210px)] [@media(max-height:640px)]:!text-[58px]">Coder<br />Verifure</h1>
        <div className="grid gap-4"><p className="text-[17px] leading-snug max-w-[34ch]">Соберите приложение для iPhone и поставьте его себе. Mac не нужен.</p><div className="flex flex-wrap gap-2 max-[359px]:[&>a]:!text-[13px] max-[359px]:[&>a]:!px-3"><LinkBtn href={me?.ready === false ? '/setup' : '/login'} kind="main" className="!min-h-12 !px-4 sm:!px-5 !text-[15px]">{me?.ready === false ? 'Запустить сервис' : 'Войти через GitHub'}</LinkBtn><LinkBtn href="/install/" icon={Smartphone} className="!min-h-12 !bg-black/45 !border-white/15 backdrop-blur-md">Как установить</LinkBtn></div></div></div></section>
    <div className="max-w-[1160px] mx-auto px-4 md:px-10 grid gap-20 md:gap-28 py-20 md:py-28">
      <section className="grid gap-10 md:grid-cols-[1fr_260px] md:gap-16 items-start"><div className="grid gap-6"><h2 className="show !text-[clamp(44px,9vw,84px)]">Как идёт работа</h2><ol className="rows border-y border-line">{LOOP.map(([t, d], i) => <li key={t} className="grid grid-cols-[34px_1fr] gap-x-3 gap-y-1 py-4"><span className="show !leading-none text-lime text-[26px]">{i + 1}</span><span className="font-semibold text-[15px]">{t}</span><span className="text-dim col-start-2 max-w-[56ch]">{d}</span></li>)}</ol></div>
        <div className="md:sticky md:top-10"><Phone max={260} className="w-full h-[430px] md:h-[535px]"><div className="relative size-full"><img className="photo" src="/hero.webp" alt="" /><div className="shade" /><p className="show absolute inset-x-5 bottom-10 text-[46px] text-ink">Ваше<br />приложение</p></div></Phone></div></section>
      <section className="grid gap-6 md:grid-cols-2 md:gap-16"><h2 className="show !text-[clamp(44px,9vw,84px)]">Что важно знать</h2><div className="grid gap-4 text-[15px] text-dim"><p>Сервис бесплатный. Mac даёт GitHub: для открытых репозиториев минуты бесплатны, для закрытых тратится ваш месячный лимит. В часы пик приходится ждать очереди.</p><p>Нажимать на экран iPhone пока нельзя: вы видите запись и снимки. На свой iPhone приложение ставится бесплатной программой: siboot, AltStore, SideStore или Sideloadly. Подписывает его ваш Apple ID.</p><p><Link className="underline underline-offset-2 text-ink" href="/ipa/">Проверить готовый IPA без входа</Link></p></div></section>
      <section className="card !rounded-2xl p-6 md:p-10 grid gap-5 md:grid-cols-[1fr_auto] md:items-end"><div className="grid gap-2"><h2 className="show !text-[clamp(44px,8vw,72px)]">Есть вопрос?</h2><p className="text-dim text-[15px]">Пишите в Telegram: @verifure. Можно сразу со скриншотом.</p></div><Ask className="!min-h-12 !px-5 !text-[15px]" /></section>
      <footer className="text-dim text-[13px] pb-[env(safe-area-inset-bottom)]">Независимый сервис. Не связан с Apple и GitHub.</footer></div></div>;
}
function Card({ p, reload }: { p: Project; reload: () => void }) {
  const toast = useToast(), [menu, setMenu] = useState(false), [edit, setEdit] = useState(false), [del, setDel] = useState(false), [busy, setBusy] = useState(false);
  const act = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); setMenu(false); setDel(false); reload(); } catch (e) { toast((e as Error).message, true); } setBusy(false); };
  return <div className="flex items-center pr-2 hover:bg-card2 transition-colors"><Link href={`/studio/?p=${p.id}`} className="flex flex-1 min-w-0 items-center gap-3 pl-4 py-3.5"><StatusDot s={p.last?.status ?? 'wait'} /><span className="min-w-0 flex-1"><span className="block text-[18px] font-semibold truncate">{p.name}</span><span className="block text-dim truncate">{p.last ? `${STATUS[p.last.status]}, запуск ${ago(p.last.created)}` : MODE[p.mode] === 'Xcode' ? 'Swift, ещё не запускали' : `${MODE[p.mode]}, ещё не запускали`}</span></span></Link>
    <Btn kind="ghost" aria-label={`Действия: ${p.name}`} icon={Ellipsis} onClick={() => setMenu(true)} />
    {menu && !edit && !del && <Modal title={p.name} close={() => setMenu(false)}><p className="text-dim break-all">{p.repo}</p><div className="grid gap-2"><Btn icon={Pencil} onClick={() => setEdit(true)}>Настройки проекта</Btn><LinkBtn href={`/builds/?project=${p.id}`} icon={Play}>Все запуски</LinkBtn><Btn icon={Archive} busy={busy} onClick={() => act(async () => { await api('/projects', { ...p, archived: !p.archived }); toast(p.archived ? 'Проект снова в списке' : 'Проект в архиве'); })}>{p.archived ? 'Вернуть из архива' : 'В архив'}</Btn><Btn kind="danger" icon={Trash2} onClick={() => setDel(true)}>Удалить</Btn></div></Modal>}
    {edit && <ProjectForm project={p} close={() => { setEdit(false); setMenu(false); }} done={() => { setEdit(false); setMenu(false); reload(); }} />}
    {del && <Modal title={`Удалить «${p.name}»?`} close={() => { setDel(false); setMenu(false); }}><p className="text-dim">Удалим проект и историю его запусков из Coder Verifure. Код на GitHub останется.</p><Btn kind="danger" busy={busy} onClick={() => act(() => api('/projects/delete', { id: p.id }))}>Удалить проект</Btn></Modal>}</div>;
}
export default function Home() {
  const me = useMe(), router = useRouter(), params = useSearchParams(), on = !!me?.user, { data, error, reload } = useLoad(() => on ? api<Project[]>('/projects') : Promise.resolve(undefined), [on]), [make, setMake] = useState(false), [q, setQ] = useState(''), [old, setOld] = useState(false);
  useEffect(() => { if (on && (params.get('new') || params.get('installed'))) setMake(true); }, [params, on]);
  if (!me) return <div className="relative h-svh"><img className="photo" src="/hero.webp" alt="" /><div className="shade" /></div>;
  if (!on) return <Guest />;
  if (error) return <Problem error={error} retry={reload} />;
  if (!data) return <Skeleton n={4} h={68} />;
  const list = data.filter(p => p.archived === old && `${p.name} ${p.repo}`.toLowerCase().includes(q.toLowerCase())), arch = data.filter(p => p.archived).length;
  return <Page title={old ? 'Архив' : 'Проекты'} actions={<>{(arch > 0 || old) && <Btn kind="ghost" onClick={() => setOld(!old)}>{old ? 'К проектам' : `Архив (${arch})`}</Btn>}<Btn kind="main" icon={Plus} onClick={() => setMake(true)}>Новый проект</Btn></>}>
    {data.length > 6 && <Input type="search" aria-label="Найти проект" placeholder="Найти проект" value={q} onChange={e => setQ(e.target.value)} className="sm:max-w-xs" />}
    {list.length ? <div className="card rows overflow-hidden">{list.map(p => <Card key={p.id} p={p} reload={reload} />)}</div> : data.length ? <p className="text-dim">Здесь пусто.</p> : <div className="card p-6 md:p-8 grid gap-3 justify-items-start"><FolderGit2 size={24} className="text-lime" /><h2 className="!text-lg">Откройте первый проект</h2><p className="text-dim max-w-[56ch]">Выберите репозиторий с кодом. Если кода ещё нет, подойдёт пустой: мы добавим рабочее приложение, и вы сразу увидите его на iPhone.</p><Btn kind="main" icon={Plus} onClick={() => setMake(true)}>Новый проект</Btn></div>}
    {make && <ProjectForm close={() => { setMake(false); if (params.size) router.replace('/'); }} done={id => router.push(`/studio/?p=${id}`)} />}</Page>;
}
