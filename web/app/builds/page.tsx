'use client';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Download, Hammer, Minus, Square, X, PackageSearch, RotateCw, Smartphone } from 'lucide-react';
import { api, ago, downloadIpa, MODE, size, STATUS, type Build, type BuildFull, type Project } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Btn, Copy, Empty, Label, LinkBtn, Page, Problem, Section, Select, Skeleton, useLoad, useToast, cx } from '@/components/ui';
import { BuildRows } from '@/components/rows';
import { NeedLogin } from '@/components/project';
import { Install } from '@/components/install';
import { Shots } from '@/components/shots';

const PLAN = ['Скачиваем код', 'Собираем приложение', 'Сохраняем IPA', 'Запускаем на iPhone', 'Сохраняем скриншоты'];
function Steps({ b }: { b: BuildFull }) {
  const live = b.status === 'queued' || b.status === 'running', list = b.steps.length ? b.steps.filter(s => s.result !== 'skipped' || !live) : PLAN.map(name => ({ name, status: 'queued', result: null as string | null }));
  return <ol className="card rows">{list.filter(s => !(s.result === 'skipped' && b.status === 'success')).map(s => { const now = s.status === 'in_progress'; return <li key={s.name} className="flex items-center gap-3 px-4 py-2.5"><span className={cx('size-5 rounded-full grid place-items-center shrink-0', s.result === 'success' ? 'bg-good text-bg' : s.result === 'failure' ? 'bg-bad text-bg' : now ? 'bg-lime live' : 'border border-line2')}>{s.result === 'success' ? <Check size={13} strokeWidth={3} /> : s.result === 'failure' ? <X size={13} strokeWidth={3} /> : s.result === 'skipped' && <Minus size={12} className="text-dim" />}</span><span className={cx(!now && s.result !== 'success' && s.result !== 'failure' && 'text-dim', now && 'font-medium')}>{s.name}</span></li>; })}</ol>;
}
function One({ id }: { id: string }) {
  const toast = useToast(), router = useRouter(), { data: b, error, reload } = useLoad(() => api<BuildFull>('/builds/' + id), [id]), [busy, setBusy] = useState(''), [inst, setInst] = useState(useSearchParams().get('install') === '1'), live = b?.status === 'queued' || b?.status === 'running';
  useEffect(() => { if (!live) return; const t = setTimeout(reload, b?.status === 'queued' ? 9000 : 6000); return () => clearTimeout(t); }, [b, live, reload]);
  const act = async (k: string, f: () => Promise<unknown>) => { setBusy(k); try { await f(); } catch (e) { toast((e as Error).message, true); } setBusy(''); };
  if (error && !b) return <Problem error={error} retry={reload} />;
  if (!b) return <Skeleton n={4} />;
  return <Page title={<>{b.name}: {STATUS[b.status].toLowerCase()}</>} text={`${b.repo}, ${MODE[b.mode]}${b.configuration ? `, ${b.configuration}` : ''}, ${ago(b.created)}${b.agent ? `, запустил ${b.agent}` : ''}`} actions={<>{live ? <Btn icon={Square} busy={busy === 'stop'} disabled={!b.steps.length && !b.link} onClick={() => act('stop', async () => { await api(`/builds/${id}/cancel`, {}); toast('Останавливаем'); reload(); })}>Остановить</Btn> : <Btn icon={RotateCw} busy={busy === 'again'} onClick={() => act('again', async () => { const r = await api('/builds', { project: b.project, scheme: b.scheme, configuration: b.configuration, sim: b.sim, flow: b.flow }); router.push(`/builds/?id=${r.id}`); })}>Собрать ещё раз</Btn>}{b.project && <LinkBtn href={`/studio/?p=${b.project}`}>Открыть в студии</LinkBtn>}{b.files?.ipa && <Btn kind="main" icon={Smartphone} onClick={() => setInst(true)}>Установить на iPhone</Btn>}{b.files?.ipa && <Btn icon={Download} busy={busy === 'ipa'} onClick={() => act('ipa', () => downloadIpa(id, b.name))}>Скачать IPA, {size(b.files.ipa)}</Btn>}</>}>
    {error ? <Problem error={error} retry={reload} /> : null}{inst && b.files?.ipa && <Install id={id} name={b.name} close={() => setInst(false)} />}
    {live && <p className="text-dim max-w-[68ch]">{b.status === 'queued' ? 'Ждём свободный Mac у GitHub. Обычно это минуты, но в часы пик бывает дольше.' : 'Страницу можно закрыть, сборка продолжится.'}</p>}
    {b.why && <div role="alert" className="card border-[#5a2c30] p-4 grid gap-1"><p className="text-bad font-medium">{b.why.title}</p><p className="max-w-[70ch]">{b.why.text}</p></div>}
    {b.status === 'success' && (b.files?.screens ? <Section title="На iPhone"><Shots id={id} /></Section> : <p className="text-dim">Файлов уже нет: GitHub хранит их 14 дней.</p>)}
    <div className="grid gap-6 lg:grid-cols-[320px_1fr] items-start"><Section title="Шаги"><Steps b={b} /></Section>
      <Section title="Что дальше" className={b.log ? 'hidden' : ''}><div className="card rows">{b.files?.ipa && <div className="p-4 grid gap-2 justify-items-start"><p>Нажмите «Установить на iPhone»: приложение подпишется вашим Apple ID. С бесплатным аккаунтом оно работает 7 дней.</p><LinkBtn href={`/install/?id=${id}`} icon={Smartphone}>Инструкция с картинками</LinkBtn><LinkBtn href="/ipa/" icon={PackageSearch}>Проверить IPA</LinkBtn></div>}<div className="p-4"><p className="text-dim">Полный журнал хранится на GitHub.</p>{b.link && <a className="underline" href={b.link} target="_blank" rel="noopener">Открыть сборку на GitHub</a>}</div></div></Section>
      {b.log && <Section title="Журнал" actions={<Copy text={b.log} />}><pre tabIndex={0} className="code max-h-[520px]">{b.log.split('\n').map((l, i) => <span key={i} className={cx('block', /error/i.test(l) && 'text-bad', /warning/i.test(l) && 'text-warn')}>{l}</span>)}</pre>{b.link && <a className="underline text-dim" href={b.link} target="_blank" rel="noopener">Полный журнал на GitHub</a>}</Section>}</div></Page>;
}
function List() {
  const router = useRouter(), params = useSearchParams(), toast = useToast(), builds = useLoad(() => api<Build[]>('/builds'), []), projects = useLoad(() => api<Project[]>('/projects'), []), [pid, setPid] = useState(params.get('project') ?? ''), [conf, setConf] = useState(''), [busy, setBusy] = useState(false), [show, setShow] = useState('');
  const p = projects.data?.find(x => x.id === pid), open = projects.data?.filter(x => !x.archived) ?? [], list = builds.data?.filter(b => (!show || b.status === show) && (!pid || b.project === pid));
  return <Page title="Запуски" text="Все сборки ваших проектов. Работать с кодом удобнее в студии.">
    {projects.error ? <Problem error={projects.error} retry={projects.reload} /> : !projects.data ? <Skeleton n={1} h={90} /> : !open.length ? <Empty icon={Hammer} title="Сначала создайте проект" text="Проект связывает репозиторий и настройки сборки."><LinkBtn kind="main" href="/?new=1">Новый проект</LinkBtn></Empty> :
      <form className="card p-4 grid gap-4 sm:grid-cols-[1fr_180px_auto] items-end" onSubmit={async e => { e.preventDefault(); setBusy(true); try { router.push(`/builds/?id=${(await api('/builds', { project: pid, configuration: conf || undefined })).id}`); } catch (x) { toast((x as Error).message, true); } setBusy(false); }}>
        <Label label="Проект"><Select required value={pid} onChange={e => setPid(e.target.value)}><option value="">Выберите</option>{open.map(x => <option key={x.id} value={x.id}>{x.name} ({x.repo})</option>)}</Select></Label>
        <Label label="Конфигурация"><Select disabled={!!p && p.mode !== 'xcode'} value={conf || p?.configuration || 'Release'} onChange={e => setConf(e.target.value)}><option>Release</option><option>Debug</option></Select></Label><Btn type="submit" kind="main" icon={Hammer} busy={busy}>Собрать</Btn></form>}
    <Section title="История" actions={!!builds.data?.length && <Select aria-label="Фильтр по статусу" className="!w-auto" value={show} onChange={e => setShow(e.target.value)}><option value="">Все</option>{Object.entries(STATUS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select>}>{builds.error ? <Problem error={builds.error} retry={builds.reload} /> : !list ? <Skeleton /> : list.length ? <BuildRows list={list} /> : <p className="text-dim">{show || pid ? 'Таких запусков нет.' : 'Запусков ещё не было.'}</p>}</Section></Page>;
}
export default function Builds() { const id = useSearchParams().get('id'), me = useMe(); return !me ? <Skeleton /> : !me.user ? <Page title="Запуски"><NeedLogin what="Сборка идёт в вашем аккаунте GitHub, поэтому без входа её не запустить." /></Page> : id ? <One key={id} id={id} /> : <List />; }
