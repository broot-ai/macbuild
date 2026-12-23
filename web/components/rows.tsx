'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, Ellipsis, FolderGit2, Eye, RotateCw } from 'lucide-react';
import { api, ago, spent, STATUS, type Build } from '@/lib/api';
import { Btn, LinkBtn, Mark, Modal, cx, useToast } from './ui';

function Row({ b }: { b: Build }) {
  const [menu, setMenu] = useState(false), [busy, setBusy] = useState(false), router = useRouter(), toast = useToast(), live = b.status === 'queued' || b.status === 'running';
  const again = async () => { setBusy(true); try { router.push(`/builds/?id=${(await api('/builds', { project: b.project, scheme: b.scheme, configuration: b.configuration, sim: b.sim, flow: b.flow })).id}`); } catch (e) { toast((e as Error).message, true); } setBusy(false); };
  return <li className="relative flex items-center gap-3.5 pl-4 pr-2 py-3.5 hover:bg-card2/60 transition-colors"><Mark s={b.status} box size={20} />
    <div className="min-w-0 flex-1"><Link href={`/builds/?id=${b.id}`} className="block text-[17px] leading-snug font-semibold tracking-[-.02em] truncate after:absolute after:inset-0">{b.name} <span className="font-normal text-dim">#{b.num ?? 1}</span></Link><p className="text-dim text-[14.5px] leading-snug">{STATUS[b.status]}, {ago(b.created)}{b.sim?.live ? ', живой iPhone' : b.sim?.fast ? ', только IPA' : ''}{b.agent ? `, ${b.agent}` : ''}</p></div>
    {!live && !!b.finished && <span className="text-dim text-[14.5px] tabular-nums whitespace-nowrap">{spent(b.finished - b.created, true)}</span>}
    <button aria-label={`Действия: ${b.name}, запуск ${b.num ?? ''}`} onClick={() => setMenu(true)} className="relative z-10 w-10 h-11 grid place-items-center text-dim hover:text-ink"><Ellipsis size={20} /></button>
    {menu && <div className="relative z-10"><Modal title={`${b.name} #${b.num ?? 1}`} close={() => setMenu(false)}><div className="grid gap-2"><LinkBtn href={`/builds/?id=${b.id}`} icon={Eye}>Открыть запуск</LinkBtn>{b.project && <LinkBtn href={`/studio/?p=${b.project}`} icon={FolderGit2}>Открыть в студии</LinkBtn>}{!live && b.project && <Btn icon={RotateCw} busy={busy} onClick={again}>Собрать ещё раз</Btn>}</div></Modal></div>}</li>;
}
export const BuildRows = ({ list }: { list: Build[] }) => <ul className="card rows overflow-hidden">{list.map(b => <Row key={b.id} b={b} />)}</ul>;

type Steps = { name: string; status: string; result: string | null; from?: number | null; to?: number | null }[];
/** Шаги сборки: раскрываются, справа время, внутри журнал с номерами строк */
export function StepList({ id, steps, live, link }: { id: string; steps: Steps; live: boolean; link?: string }) {
  const now = steps.find(s => s.status === 'in_progress')?.name, broken = steps.find(s => s.result === 'failure')?.name, [open, setOpen] = useState<string | null>(null), [log, setLog] = useState<{ ready: boolean; gone?: boolean; steps?: Record<string, string[]> }>(), [, tick] = useState(0), at = open ?? broken ?? now ?? '';
  useEffect(() => { if (!live) return; const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, [live]);
  useEffect(() => { if (live || !at || log?.ready) return; let on = true; api(`/builds/${id}/log`).then(x => on && setLog(x), () => on && setLog({ ready: false, gone: true })); return () => { on = false; }; }, [live, at, id]); // eslint-disable-line
  return <ol className="card overflow-hidden py-1.5">{steps.map((s, n) => { const run = s.status === 'in_progress', done = s.status === 'completed', dead = s.result === 'skipped', can = run || (done && !dead), on = can && at === s.name, lines = log?.steps?.[s.name], bad = s.result === 'failure';
    return <li key={s.name} className="min-w-0 relative">{n < steps.length - 1 && <span aria-hidden className={cx('absolute left-[27px] top-[38px] bottom-[-14px] w-px', done && !bad ? 'bg-[#6fe0a34d]' : 'bg-line2')} />}
      <button type="button" disabled={!can} aria-expanded={can ? on : undefined} onClick={() => setOpen(on ? '-' : s.name)} className="w-full flex items-center gap-3.5 pl-[18px] pr-4 min-h-[52px] text-left text-[16px]"><Mark s={run ? 'running' : bad ? 'failure' : s.result === 'cancelled' ? 'cancelled' : dead ? 'skip' : done ? 'done' : 'wait'} size={19} /><span className={cx('flex-1 truncate', run ? 'font-semibold' : can ? 'font-medium' : 'text-dim')}>{s.name}</span><span className="text-dim text-[14.5px] tabular-nums">{can && s.from ? spent((s.to ?? Date.now()) - s.from, true) : ''}</span>{can && <ChevronDown size={18} aria-hidden className={cx('text-dim transition-transform', on && 'rotate-180')} />}</button>
      {on && <div className="ml-[50px] mr-4 mb-3 code max-h-[56vh]">{lines?.length ? lines.map((l, i) => <p key={i} className="grid grid-cols-[28px_1fr] gap-3"><span aria-hidden className="text-right text-[#6d6d77] select-none">{i + 1}</span><span className={cx('min-w-0 [overflow-wrap:anywhere]', /^Ошибка|error:/i.test(l) ? 'text-bad' : /^Внимание|warning:/i.test(l) ? 'text-warn' : 'text-[#d4d4da]')}>{l}</span></p>) : <p className="font-sans text-[15px] text-dim">{live ? 'Шаг идёт. Подробный журнал GitHub отдаст, когда сборка закончится.' : log?.gone ? 'GitHub уже удалил этот журнал.' : log ? 'На этом шаге ничего не выводилось.' : 'Загружаем журнал…'}{live && link && <> <a className="underline underline-offset-2 text-ink" href={link} target="_blank" rel="noopener">Смотреть на GitHub</a></>}</p>}</div>}</li>; })}</ol>;
}
