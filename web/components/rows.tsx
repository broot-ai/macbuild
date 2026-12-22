'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Calendar, Ellipsis, FolderGit2, Eye, RotateCw, Timer } from 'lucide-react';
import { api, ago, spent, type Build } from '@/lib/api';
import { Btn, LinkBtn, Modal, StatusDot, useToast } from './ui';

function Row({ b }: { b: Build }) {
  const [menu, setMenu] = useState(false), [busy, setBusy] = useState(false), router = useRouter(), toast = useToast(), live = b.status === 'queued' || b.status === 'running';
  const again = async () => { setBusy(true); try { router.push(`/builds/?id=${(await api('/builds', { project: b.project, scheme: b.scheme, configuration: b.configuration, sim: b.sim, flow: b.flow })).id}`); } catch (e) { toast((e as Error).message, true); } setBusy(false); };
  return <div className="relative grid grid-cols-[24px_1fr_40px] gap-x-3.5 px-4 py-4 hover:bg-card2 transition-colors"><StatusDot s={b.status} className="mt-0.5" />
    <div className="min-w-0 grid gap-2.5 md:grid-cols-[1fr_auto] md:items-center md:gap-x-8"><div className="min-w-0"><Link href={`/builds/?id=${b.id}`} className="block text-[18px] leading-snug font-semibold truncate after:absolute after:inset-0">{b.name}</Link><p className="text-dim"><b className="font-semibold">Запуск #{b.num ?? 1}</b>: {b.agent ? `запустил ${b.agent}` : 'вы запустили сами'}{b.sim?.fast ? ', только IPA' : ''}</p></div>
      <div className="grid gap-1.5 md:min-w-44 md:row-span-2"><p className="flex items-center gap-2.5 text-dim"><Calendar size={18} aria-hidden />{ago(b.created)}</p><p className="flex items-center gap-2.5 text-dim"><Timer size={18} aria-hidden />{live ? <i>{b.status === 'queued' ? 'В очереди' : 'Идёт сборка'}</i> : b.finished ? spent(b.finished - b.created) : 'Нет данных'}</p></div>
      <div className="min-w-0 max-md:row-start-2"><span className="chip">{b.repo}</span></div></div>
    <button aria-label={`Действия: ${b.name}, запуск ${b.num ?? ''}`} onClick={() => setMenu(true)} className="relative z-10 size-10 -mt-2 grid place-items-center rounded-lg text-dim hover:text-ink"><Ellipsis size={22} /></button>
    {menu && <div className="relative z-10"><Modal title={`${b.name} #${b.num ?? 1}`} close={() => setMenu(false)}><div className="grid gap-2"><LinkBtn href={`/builds/?id=${b.id}`} icon={Eye}>Открыть запуск</LinkBtn>{b.project && <LinkBtn href={`/studio/?p=${b.project}`} icon={FolderGit2}>Открыть в студии</LinkBtn>}{!live && b.project && <Btn icon={RotateCw} busy={busy} onClick={again}>Собрать ещё раз</Btn>}</div></Modal></div>}</div>;
}
export const BuildRows = ({ list }: { list: Build[] }) => <div className="card rows overflow-hidden">{list.map(b => <Row key={b.id} b={b} />)}</div>;

type Steps = { name: string; status: string; result: string | null; from?: number | null; to?: number | null }[];
/** Шаги сборки: раскрываются, справа время, внутри журнал с номерами строк */
export function StepList({ id, steps, live, link }: { id: string; steps: Steps; live: boolean; link?: string }) {
  const now = steps.find(s => s.status === 'in_progress')?.name, broken = steps.find(s => s.result === 'failure')?.name, [open, setOpen] = useState<string | null>(null), [log, setLog] = useState<{ ready: boolean; gone?: boolean; steps?: Record<string, string[]> }>(), [, tick] = useState(0), at = open ?? broken ?? now ?? '';
  useEffect(() => { if (!live) return; const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, [live]);
  useEffect(() => { if (live || !at || log?.ready) return; let on = true; api(`/builds/${id}/log`).then(x => on && setLog(x), () => on && setLog({ ready: false, gone: true })); return () => { on = false; }; }, [live, at, id]); // eslint-disable-line
  return <ol className="grid gap-1 -mx-2">{steps.map(s => { const run = s.status === 'in_progress', done = s.status === 'completed', dead = s.result === 'skipped', can = run || (done && !dead), on = can && at === s.name, lines = log?.steps?.[s.name];
    return <li key={s.name} className="min-w-0"><button type="button" disabled={!can} aria-expanded={can ? on : undefined} onClick={() => setOpen(on ? '-' : s.name)} className={`w-full grid grid-cols-[20px_24px_1fr_auto] items-center gap-3 rounded-lg px-2 sm:px-3 min-h-13 text-left text-[17px] ${on ? 'bg-[#2c333d]' : can ? 'hover:bg-card2' : ''}`}>
      {can ? <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden className={`text-dim transition-transform ${on ? 'rotate-90' : ''}`}><path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.8" fill="none" /></svg> : <span />}<StatusDot s={run ? 'running' : s.result === 'failure' ? 'failure' : s.result === 'cancelled' ? 'cancelled' : dead ? 'skip' : done ? 'done' : 'wait'} />
      <span className={`truncate ${run ? 'font-semibold' : can ? '' : 'text-dim'}`}>{s.name}</span><span className="text-dim text-[15px] tabular-nums">{can && s.from ? spent((s.to ?? Date.now()) - s.from) : ''}</span></button>
      {on && <div className="px-2 sm:px-3 py-3 font-mono text-[13.5px] leading-[1.7] max-h-[60vh] overflow-auto">{lines?.length ? lines.map((l, i) => <p key={i} className="grid grid-cols-[34px_1fr] gap-4"><span className="text-dim text-right select-none">{i + 1}</span><span className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${/^Ошибка|error:/i.test(l) ? 'text-bad' : /^Внимание|warning:/i.test(l) ? 'text-warn' : ''}`}>{l}</span></p>) : <p className="font-sans text-[15px] text-dim pl-[52px]">{live ? 'Шаг идёт. Подробный журнал GitHub отдаст, когда сборка закончится.' : log?.gone ? 'GitHub уже удалил этот журнал.' : log ? 'На этом шаге ничего не выводилось.' : 'Загружаем журнал…'}{live && link && <> <a className="underline text-ink" href={link} target="_blank" rel="noopener">Смотреть на GitHub</a></>}</p>}</div>}</li>; })}</ol>;
}
