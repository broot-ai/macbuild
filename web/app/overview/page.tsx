'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FolderGit2, Hammer, Monitor, PackageSearch, Plus, Image as Img, Smartphone } from 'lucide-react';
import { api, type Build, type Project } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Badge, Btn, Empty, LinkBtn, Page, Problem, Section, Skeleton, useLoad, cx } from '@/components/ui';
import { BuildRows, ProjectRows } from '@/components/rows';
import { ProjectForm } from '@/components/project';
import type { Cloud } from '@/components/shell';

function Guest() {
  const me = useMe();
  const L = ({ icon: I, t, d }: { icon: typeof Hammer; t: string; d: string }) => <div className="flex gap-3 py-4"><I size={18} className="text-lime shrink-0 mt-0.5" /><div><h2>{t}</h2><p className="text-dim mt-0.5">{d}</p></div></div>;
  return <div className="enter grid gap-8 max-w-3xl pt-4 md:pt-10"><div className="grid gap-4"><h1 className="!text-[clamp(28px,6vw,44px)] !leading-[1.08] !tracking-[-.035em]">Соберите iOS-приложение без своего Mac</h1><p className="text-dim text-base max-w-[60ch]">Подключите GitHub. VibeMac соберёт проект на Mac от GitHub, запустит его в iPhone и отдаст IPA, скриншоты и видео.</p>
    <div className="flex flex-wrap gap-2"><LinkBtn href={me?.ready ? '/login' : '/setup'} kind="main">{me?.ready ? 'Войти через GitHub' : 'Запустить сервис'}</LinkBtn><LinkBtn href="/ipa/" icon={PackageSearch}>Проверить IPA без входа</LinkBtn></div></div>
    <div className="rows border-y border-line"><L icon={Hammer} t="Сборка Swift и сайтов" d="Если что-то сломалось, причина написана простыми словами." /><L icon={Smartphone} t="Приложение на iPhone" d="Видео и скриншоты из настоящего iOS Simulator с вашими настройками." /><L icon={Img} t="Скриншоты для App Store" d="Рамка iPhone, фон, заголовок и нужные размеры. Работает без входа." /></div>
    <p className="text-dim">Сервис бесплатный. Для открытых репозиториев минуты Mac бесплатны, для закрытых GitHub тратит ваш месячный лимит.</p></div>;
}
export default function Overview() {
  const me = useMe(), router = useRouter(), [make, setMake] = useState(false), on = !!me?.user;
  const projects = useLoad(() => on ? api<Project[]>('/projects') : Promise.resolve(undefined), [on]), builds = useLoad(() => on ? api<Build[]>('/builds') : Promise.resolve(undefined), [on]), cloud = useLoad(() => api<Cloud>('/cloud'), []);
  if (!me) return <Skeleton n={4} />;
  if (!me.user) return <Guest />;
  const month = builds.data?.filter(b => b.created > Date.now() - 30 * 864e5) ?? [], n = (s: string) => month.filter(b => b.status === s).length, mins = month.reduce((a, b) => a + (b.finished ? Math.round((b.finished - b.created) / 6e4) : 0), 0);
  const err = projects.error || builds.error;
  return <Page title={`Здравствуйте, ${me.user.login}`} actions={<><LinkBtn href="/mac/" icon={Monitor}>Virtual Mac</LinkBtn><Btn kind="main" icon={Plus} onClick={() => setMake(true)}>Новый проект</Btn></>}>
    {err ? <Problem error={err} retry={() => { projects.reload(); builds.reload(); }} /> : <div className="grid gap-8 lg:grid-cols-[1fr_300px]"><div className="grid gap-8 min-w-0 content-start">
      <Section title="Проекты" actions={!!projects.data?.length && <LinkBtn kind="ghost" href="/projects/">Все</LinkBtn>}>{!projects.data ? <Skeleton /> : projects.data.filter(p => !p.archived).length ? <ProjectRows list={projects.data.filter(p => !p.archived).slice(0, 5)} /> : <Empty icon={FolderGit2} title="Пока нет проектов" text="Выберите репозиторий с кодом. VibeMac сам поймёт, Swift это или сайт."><Btn kind="main" onClick={() => setMake(true)}>Новый проект</Btn></Empty>}</Section>
      <Section title="Последние сборки" actions={!!builds.data?.length && <LinkBtn kind="ghost" href="/builds/">Все</LinkBtn>}>{!builds.data ? <Skeleton /> : builds.data.length ? <BuildRows list={builds.data.slice(0, 6)} /> : <Empty icon={Hammer} title="Сборок ещё не было" text="Откройте проект и нажмите «Собрать»." />}</Section></div>
      <aside className="grid gap-8 content-start"><Section title="За 30 дней"><dl className="card rows">{[['Сборок', month.length], ['Удачных', n('success')], ['С ошибкой', n('failure')], ['Минут, с ожиданием', mins]].map(([t, v]) => <div key={t} className="flex justify-between px-4 py-2.5"><dt className="text-dim">{t}</dt><dd className="font-medium tabular-nums">{v}</dd></div>)}</dl></Section>
        <Section title="Серверы GitHub"><div className="card rows">{!cloud.data ? <div className="p-4 text-dim">{cloud.error ? 'Не удалось узнать состояние' : 'Проверяем…'}</div> : cloud.data.length ? cloud.data.map(c => <div key={c.name} className="flex items-center justify-between px-4 py-2.5"><span>{c.name === 'Actions' ? 'Сборка на Mac' : c.name === 'API Requests' ? 'Связь с GitHub' : 'Доступ к коду'}</span><span className="flex items-center gap-2 text-dim text-[13px]"><span className={cx('size-2 rounded-full', c.ok ? 'bg-good' : 'bg-warn')} />{c.ok ? 'Работает' : 'Есть сбои'}</span></div>) : <div className="p-4 text-dim">Не удалось узнать состояние</div>}</div></Section>
        <LinkBtn href="/simulator/" icon={Smartphone}>Открыть iPhone Simulator</LinkBtn></aside></div>}
    {make && <ProjectForm close={() => setMake(false)} done={id => router.push(`/projects/?id=${id}`)} />}</Page>;
}
