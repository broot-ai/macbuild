'use client';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Download, Hammer, Square, PackageSearch, RotateCw, Smartphone } from 'lucide-react';
import { api, ago, downloadIpa, MODE, size, spent, STATUS, type Build, type BuildFull, type Project } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Btn, Copy, Empty, Label, LinkBtn, Modal, Page, Problem, Section, Select, Skeleton, Led, cx, useLoad, useToast } from '@/components/ui';
import { BuildRows, StepList } from '@/components/rows';
import { NeedLogin } from '@/components/project';
import { Install } from '@/components/install';
import { Shots } from '@/components/shots';

const PLAN = ['Скачиваем код', 'Собираем приложение', 'Сохраняем IPA', 'Готовим копию для снимков', 'Запускаем на iPhone', 'Сохраняем скриншоты'];
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), p = (n: number) => String(n).padStart(2, '0'); return h ? `${h}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };
function One({ id }: { id: string }) {
  const toast = useToast(), router = useRouter(), { data: b, error, reload } = useLoad(() => api<BuildFull>('/builds/' + id), [id]), [busy, setBusy] = useState(''), [inst, setInst] = useState(useSearchParams().get('install') === '1'), live = b?.status === 'queued' || b?.status === 'running', [now, setNow] = useState(Date.now());
  useEffect(() => { if (!live) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [live]);
  useEffect(() => { if (!live) return; const t = setTimeout(reload, b?.status === 'queued' ? 9000 : 6000); return () => clearTimeout(t); }, [b, live, reload]);
  const act = async (k: string, f: () => Promise<unknown>) => { setBusy(k); try { await f(); } catch (e) { toast((e as Error).message, true); } setBusy(''); };
  if (error && !b) return <Problem error={error} retry={reload} />;
  if (!b) return <Skeleton n={4} />;
  const steps = b.steps.length ? b.steps.filter(x => live || x.result !== 'skipped') : PLAN.map(name => ({ name, status: 'queued', result: null as string | null })), from = b.started ? Date.parse(b.started) : 0;
  return <div className="enter grid gap-7 min-w-0 [&>*]:min-w-0">
    <header className="grid gap-5"><Link href="/builds/" className="inline-flex items-center gap-2 text-dim hover:text-ink font-semibold justify-self-start min-h-11 -mb-3"><ArrowLeft size={20} />Все запуски</Link>
      <div><h1 className="break-words">{b.name}</h1><p className="text-dim text-[18px] mt-2">Запуск {b.num ?? 1}, {MODE[b.mode]}{b.configuration ? `, ${b.configuration}` : ''}, {ago(b.created)}{b.agent ? `, запустил ${b.agent}` : ''}</p></div>
      <div className="card px-5 pt-5 pb-8 relative"><p className="show !leading-[.78] !tracking-[-.02em] tabular-nums text-[clamp(104px,34vw,190px)]" role="timer">{clock(live ? now - (from && b.status === 'running' ? from : b.created) : (b.finished ?? b.created) - (from || b.created))}</p>
        <p className={cx('mt-4 text-[20px] font-bold', b.status === 'failure' && 'text-bad')}>{b.status === 'queued' ? 'Ждём свободный Mac' : live ? b.steps.find(x => x.status === 'in_progress')?.name ?? 'Готовим Mac' : b.status === 'success' ? 'Собрано' : STATUS[b.status]}</p>
        <p className="text-dim max-w-[60ch]">{b.status === 'queued' ? ((b.attempt ?? 1) > 1 ? 'GitHub не нашёл Mac за 15 минут, мы сами встали в очередь ещё раз. Ничего нажимать не нужно.' : 'Обычно 5–10 минут, в часы пик дольше.') : live ? (b.files?.ipa ? 'IPA готов, его уже можно ставить. Mac ещё делает снимки экрана.' : 'Страницу можно закрыть, сборка продолжится.') : from && from - b.created > 6e4 ? `До этого ждали Mac ${spent(from - b.created)}` : from ? '' : 'Mac так и не начал работу.'}</p><Led s={b.status} className="absolute bottom-3 left-1/2 -translate-x-1/2 w-24" /></div>
      <div className="flex flex-wrap gap-2">{b.files?.ipa && <Btn kind="main" icon={Smartphone} onClick={() => setInst(true)}>Установить на iPhone</Btn>}{b.files?.ipa && <Btn icon={Download} busy={busy === 'ipa'} onClick={() => act('ipa', () => downloadIpa(id, b.name))}>Скачать IPA, {size(b.files.ipa)}</Btn>}{live ? <Btn icon={Square} busy={busy === 'stop'} disabled={!b.steps.length && !b.link} onClick={() => act('stop', async () => { await api(`/builds/${id}/cancel`, {}); toast('Останавливаем'); reload(); })}>Остановить</Btn> : <Btn icon={RotateCw} busy={busy === 'again'} onClick={() => act('again', async () => { const r = await api('/builds', { project: b.project, scheme: b.scheme, configuration: b.configuration, sim: b.sim, flow: b.flow }); router.push(`/builds/?id=${r.id}`); })}>Собрать ещё раз</Btn>}{b.project && <LinkBtn href={`/studio/?p=${b.project}`}>Открыть в студии</LinkBtn>}</div></header>
    {error ? <Problem error={error} retry={reload} /> : null}{inst && b.files?.ipa && <Install id={id} name={b.name} close={() => setInst(false)} />}
    {b.why && <div role="alert" className="card alarm p-4 grid gap-1"><p className="text-bad font-semibold text-[17px]">{b.why.title}</p><p className="max-w-[70ch]">{b.why.text}</p></div>}
    {b.status === 'success' && (b.files?.screens ? <Section title="На iPhone"><Shots id={id} /></Section> : <p className="text-dim">{b.files?.ipa ? 'В этот раз собрали только IPA, без снимков экрана.' : 'Файлов уже нет: GitHub хранит их 14 дней.'}</p>)}
    <Section title="Куда ушло время"><StepList id={id} steps={steps} live={live} link={b.link} /></Section>
    <Section title="Что дальше"><div className="card rows">{b.files?.ipa && <div className="p-4 grid gap-3 justify-items-start"><p>Нажмите «Установить на iPhone»: приложение подпишется вашим Apple ID. С бесплатным аккаунтом оно работает 7 дней.</p><div className="flex flex-wrap gap-2"><LinkBtn href={`/install/?id=${id}`} icon={Smartphone}>Инструкция с картинками</LinkBtn><LinkBtn href="/ipa/" icon={PackageSearch}>Проверить IPA</LinkBtn></div></div>}{b.log && <div className="p-4 flex flex-wrap items-center gap-3"><p className="flex-1 min-w-48">Журнал ошибки можно отдать своему ИИ.</p><Copy text={b.log} label="Скопировать журнал" /></div>}{b.link ? <a className="p-4 flex items-center justify-between hover:bg-card2" href={b.link} target="_blank" rel="noopener">Открыть сборку на GitHub<ArrowUpRight size={18} className="text-dim" /></a> : <p className="p-4 text-dim">Ссылка на GitHub появится, когда запуск встанет в очередь.</p>}</div></Section></div>;
}
function List() {
  const router = useRouter(), params = useSearchParams(), toast = useToast(), builds = useLoad(() => api<Build[]>('/builds'), []), projects = useLoad(() => api<Project[]>('/projects'), []), [pid, setPid] = useState(params.get('project') ?? ''), [conf, setConf] = useState(''), [busy, setBusy] = useState(false), [show, setShow] = useState(''), [q, setQ] = useState(''), [make, setMake] = useState(false);
  const p = projects.data?.find(x => x.id === pid), open = projects.data?.filter(x => !x.archived) ?? [], list = builds.data?.filter(b => (!show || b.status === show) && (!pid || b.project === pid) && `${b.name} ${b.repo} ${b.num}`.toLowerCase().includes(q.trim().toLowerCase()));
  const moving = builds.data?.some(b => b.status === 'queued' || b.status === 'running');
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible') api<Build[]>('/builds').then(builds.setData, () => {}); }, moving ? 15000 : 60000); return () => clearInterval(t); }, [moving]); // eslint-disable-line
  return <Page title="Запуски" actions={!!open.length && <Btn kind="main" icon={Hammer} onClick={() => setMake(true)}>Собрать</Btn>}>
    {projects.error ? <Problem error={projects.error} retry={projects.reload} /> : !projects.data ? <Skeleton n={1} h={90} /> : !open.length ? <Empty icon={Hammer} title="Сначала создайте проект" text="Проект связывает репозиторий и настройки сборки."><LinkBtn kind="main" href="/?new=1">Новый проект</LinkBtn></Empty> :
      make && <Modal title="Новая сборка" close={() => setMake(false)}><form className="grid gap-4" onSubmit={async e => { e.preventDefault(); setBusy(true); try { router.push(`/builds/?id=${(await api('/builds', { project: pid, configuration: conf || undefined })).id}`); } catch (x) { toast((x as Error).message, true); } setBusy(false); }}>
        <Label label="Проект"><Select required value={pid} onChange={e => setPid(e.target.value)}><option value="">Выберите</option>{open.map(x => <option key={x.id} value={x.id}>{x.name} ({x.repo})</option>)}</Select></Label>
        <Label label="Конфигурация"><Select disabled={!!p && p.mode !== 'xcode'} value={conf || p?.configuration || 'Release'} onChange={e => setConf(e.target.value)}><option>Release</option><option>Debug</option></Select></Label><Btn type="submit" kind="main" icon={Hammer} busy={busy}>Собрать</Btn></form></Modal>}
    <div className="flex flex-wrap gap-2.5"><input type="search" aria-label="Найти запуск" placeholder="Найти запуск" value={q} onChange={e => setQ(e.target.value)} className="field flex-1 min-w-40" />{!!builds.data?.length && <Select aria-label="Фильтр по статусу" className="!w-auto" value={show} onChange={e => setShow(e.target.value)}><option value="">Все</option>{Object.entries(STATUS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select>}</div>
    {builds.error ? <Problem error={builds.error} retry={builds.reload} /> : !list ? <Skeleton /> : list.length ? <BuildRows list={list} /> : <p className="text-dim">{show || pid || q ? 'Таких запусков нет.' : 'Запусков ещё не было.'}</p>}</Page>;
}
export default function Builds() { const id = useSearchParams().get('id'), me = useMe(); return !me ? <Skeleton /> : !me.user ? <Page title="Запуски"><NeedLogin what="Сборка идёт в вашем аккаунте GitHub, поэтому без входа её не запустить." /></Page> : id ? <One key={id} id={id} /> : <List />; }
