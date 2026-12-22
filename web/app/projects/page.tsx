'use client';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Archive, FolderGit2, Hammer, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, MODE, type Build, type Project } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Btn, Empty, Input, LinkBtn, Modal, Page, Problem, Section, Skeleton, Tabs, useLoad, useToast } from '@/components/ui';
import { BuildRows, ProjectRows } from '@/components/rows';
import { NeedLogin, ProjectForm } from '@/components/project';
function One({ p, reload }: { p: Project; reload: () => void }) {
  const router = useRouter(), toast = useToast(), builds = useLoad(() => api<Build[]>('/builds'), [p.id]), [edit, setEdit] = useState(false), [del, setDel] = useState(false), [busy, setBusy] = useState('');
  const act = async (k: string, f: () => Promise<void>) => { setBusy(k); try { await f(); } catch (e) { toast((e as Error).message, true); } setBusy(''); }, mine = builds.data?.filter(b => b.project === p.id);
  const facts: [string, string][] = [['Репозиторий', p.repo], ['Тип', MODE[p.mode]], ...(p.mode === 'url' ? [['Адрес', p.url] as [string, string]] : [['Папка', p.root === '.' ? 'Корень' : p.root] as [string, string]]), ...(p.mode === 'xcode' ? [['Схема', p.scheme || 'Выбирается сама'], ['Конфигурация', p.configuration]] as [string, string][] : [['Bundle ID', p.bundle] as [string, string]]), ['Создан', new Date(p.created).toLocaleDateString('ru')]];
  return <Page title={p.name} text={p.archived ? 'Проект в архиве' : undefined} actions={<><Btn icon={Pencil} onClick={() => setEdit(true)}>Настройки</Btn>{!p.archived && <Btn kind="main" icon={Hammer} busy={busy === 'build'} onClick={() => act('build', async () => { router.push(`/builds/?id=${(await api('/builds', { project: p.id })).id}`); })}>Собрать</Btn>}</>}>
    <div className="grid gap-8 lg:grid-cols-[1fr_340px] items-start"><Section title="Сборки">{builds.error ? <Problem error={builds.error} retry={builds.reload} /> : !mine ? <Skeleton /> : mine.length ? <BuildRows list={mine} /> : <p className="text-dim">Этот проект ещё не собирали.</p>}</Section>
      <Section title="О проекте"><dl className="card rows">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-dim shrink-0">{k}</dt><dd className="text-right min-w-0 break-words">{v}</dd></div>)}</dl><div className="flex flex-wrap gap-2"><LinkBtn href={`https://github.com/${p.repo}/commits`}>Изменения кода</LinkBtn><Btn icon={Archive} busy={busy === 'arch'} onClick={() => act('arch', async () => { await api('/projects', { ...p, archived: !p.archived }); toast(p.archived ? 'Проект снова активен' : 'Проект в архиве'); reload(); })}>{p.archived ? 'Вернуть' : 'В архив'}</Btn><Btn kind="danger" icon={Trash2} onClick={() => setDel(true)}>Удалить</Btn></div></Section></div>
    {edit && <ProjectForm project={p} close={() => setEdit(false)} done={() => { setEdit(false); reload(); }} />}
    {del && <Modal title={`Удалить «${p.name}»?`} close={() => setDel(false)}><p className="text-dim">Удалим проект и историю его сборок из VibeMac. Код и файлы на GitHub останутся.</p><Btn kind="danger" busy={busy === 'del'} onClick={() => act('del', async () => { await api('/projects/delete', { id: p.id }); toast('Проект удалён'); router.push('/projects/'); reload(); })}>Удалить проект</Btn></Modal>}</Page>;
}
export default function Projects() {
  const params = useSearchParams(), router = useRouter(), me = useMe(), on = !!me?.user, { data, error, reload } = useLoad(() => on ? api<Project[]>('/projects') : Promise.resolve(undefined), [on]), [make, setMake] = useState(false), [q, setQ] = useState(''), [tab, setTab] = useState<'all' | 'xcode' | 'web' | 'arch'>('all'), id = params.get('id');
  useEffect(() => { if (params.get('new') || params.get('installed')) setMake(true); }, [params]);
  if (!me) return <Skeleton />;
  if (!on) return <Page title="Projects"><NeedLogin what="Проекты берутся из ваших репозиториев на GitHub." /></Page>;
  if (error) return <Problem error={error} retry={reload} />;
  if (!data) return <Skeleton n={5} />;
  if (id) { const p = data.find(x => x.id === id); return p ? <One key={p.id} p={p} reload={reload} /> : <Empty icon={FolderGit2} title="Проект не найден" text="Возможно, его удалили."><LinkBtn href="/projects/">Все проекты</LinkBtn></Empty>; }
  const list = data.filter(p => (tab === 'arch' ? p.archived : !p.archived) && (tab === 'xcode' ? p.mode === 'xcode' : tab === 'web' ? p.mode !== 'xcode' : true) && `${p.name} ${p.repo} ${p.bundle}`.toLowerCase().includes(q.toLowerCase()));
  return <Page title="Projects" actions={<Btn kind="main" icon={Plus} onClick={() => setMake(true)}>Новый проект</Btn>}>
    {data.length ? <><div className="grid gap-3"><Input type="search" aria-label="Найти проект" placeholder="Найти проект" value={q} onChange={e => setQ(e.target.value)} className="sm:max-w-xs" /><Tabs value={tab} set={setTab} items={[['all', 'Все'], ['xcode', 'Xcode'], ['web', 'Сайты'], ['arch', 'Архив']]} /></div>{list.length ? <ProjectRows list={list} /> : <p className="text-dim">Ничего не нашлось.</p>}</> : <Empty icon={FolderGit2} title="Пока нет проектов" text="Выберите репозиторий с кодом. VibeMac сам поймёт, Swift это или сайт."><Btn kind="main" onClick={() => setMake(true)}>Новый проект</Btn></Empty>}
    {make && <ProjectForm close={() => { setMake(false); if (params.size) router.replace('/projects/'); }} done={x => { setMake(false); reload(); router.push(`/projects/?id=${x}`); }} />}</Page>;
}
