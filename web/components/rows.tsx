'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Ellipsis, FolderGit2, Eye, RotateCw } from 'lucide-react';
import { api, ago, spent, STATUS, type Build } from '@/lib/api';
import { Btn, LinkBtn, Led, Modal, cx, useToast } from './ui';

function Row({ b }: { b: Build }) {
  const [menu, setMenu] = useState(false), [busy, setBusy] = useState(false), router = useRouter(), toast = useToast(), live = b.status === 'queued' || b.status === 'running';
  const again = async () => { setBusy(true); try { router.push(`/builds/?id=${(await api('/builds', { project: b.project, scheme: b.scheme, configuration: b.configuration, sim: b.sim, flow: b.flow })).id}`); } catch (e) { toast((e as Error).message, true); } setBusy(false); };
  return <li className="card relative px-5 pt-4 pb-6 grid grid-cols-[1fr_auto] gap-x-3 items-start"><div className="min-w-0"><Link href={`/builds/?id=${b.id}`} className="block font-[family-name:var(--font-show)] text-[36px] leading-[1.02] font-[750] truncate after:absolute after:inset-0 after:rounded-[16px]">{b.name}</Link>
      <p className={b.status === 'failure' ? 'text-bad font-semibold' : 'font-semibold'}>{STATUS[b.status]}{!live && b.finished ? ` ${b.status === 'success' ? 'за' : 'через'} ${spent(b.finished - b.created)}` : ''}{b.sim?.fast ? ', только IPA' : ''}</p><p className="text-dim truncate">Запуск {b.num ?? 1}, {ago(b.created)}{b.agent ? `, запустил ${b.agent}` : ''}</p></div>
    <button aria-label={`Действия: ${b.name}, запуск ${b.num ?? ''}`} onClick={() => setMenu(true)} className="relative z-10 size-11 -mr-2 grid place-items-center text-dim hover:text-ink"><Ellipsis size={24} /></button>
    <Led s={b.status} className="absolute bottom-2 left-1/2 -translate-x-1/2 w-16" />
    {menu && <div className="relative z-10"><Modal title={`${b.name} #${b.num ?? 1}`} close={() => setMenu(false)}><div className="grid gap-2"><LinkBtn href={`/builds/?id=${b.id}`} icon={Eye}>Открыть запуск</LinkBtn>{b.project && <LinkBtn href={`/studio/?p=${b.project}`} icon={FolderGit2}>Открыть в студии</LinkBtn>}{!live && b.project && <Btn icon={RotateCw} busy={busy} onClick={again}>Собрать ещё раз</Btn>}</div></Modal></div>}</li>;
}
export const BuildRows = ({ list }: { list: Build[] }) => <ul className="grid gap-3 lg:grid-cols-2">{list.map(b => <Row key={b.id} b={b} />)}</ul>;

type Steps = { name: string; status: string; result: string | null; from?: number | null; to?: number | null }[];
/** Шаги сборки: раскрываются, справа время, внутри журнал с номерами строк */
export function StepList({ id, steps, live, link }: { id: string; steps: Steps; live: boolean; link?: string }) {
  const now = steps.find(s => s.status === 'in_progress')?.name, broken = steps.find(s => s.result === 'failure')?.name, [open, setOpen] = useState<string | null>(null), [log, setLog] = useState<{ ready: boolean; gone?: boolean; steps?: Record<string, string[]> }>(), [, tick] = useState(0), at = open ?? broken ?? now ?? '';
  useEffect(() => { if (!live) return; const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, [live]);
  useEffect(() => { if (live || !at || log?.ready) return; let on = true; api(`/builds/${id}/log`).then(x => on && setLog(x), () => on && setLog({ ready: false, gone: true })); return () => { on = false; }; }, [live, at, id]); // eslint-disable-line
  const took = (s: Steps[number]) => s.from && s.status !== 'queued' ? (s.to ?? Date.now()) - s.from : 0, longest = Math.max(1000, ...steps.map(took));
  // Ширина светлой полосы показывает, какую часть времени съел шаг
  return <ol className="card rows overflow-hidden">{steps.map(s => { const run = s.status === 'in_progress', done = s.status === 'completed', dead = s.result === 'skipped', can = run || (done && !dead), on = can && at === s.name, lines = log?.steps?.[s.name], bad = s.result === 'failure';
    return <li key={s.name} className="min-w-0"><button type="button" disabled={!can} aria-expanded={can ? on : undefined} onClick={() => setOpen(on ? '-' : s.name)} className="relative w-full flex items-center gap-3 px-4 min-h-14 text-left text-[18px]"><span aria-hidden className={cx('absolute inset-y-0 left-0', bad ? 'bg-[#ff827230]' : 'bg-[#dfc39c26]')} style={{ width: `${can ? Math.max(1.5, took(s) / longest * 100) : 0}%` }} />
      <Led s={run ? 'running' : bad ? 'failure' : s.result === 'cancelled' ? 'cancelled' : dead ? 'skip' : done ? 'done' : 'wait'} className="relative w-6" /><span className={cx('relative flex-1 truncate', can ? 'font-semibold' : 'text-dim')}>{s.name}</span><span className="relative font-[family-name:var(--font-show)] text-[24px] font-[650] tabular-nums">{can && s.from ? spent(took(s)) : ''}</span></button>
      {on && <div className="bg-bg2 px-4 py-3 font-mono text-[13.5px] leading-[1.7] max-h-[60vh] overflow-auto">{lines?.length ? lines.map((l, i) => <p key={i} className={cx('whitespace-pre-wrap [overflow-wrap:anywhere]', /^Ошибка|error:/i.test(l) ? 'text-bad' : /^Внимание|warning:/i.test(l) ? 'text-warn' : '')}>{l}</p>) : <p className="font-sans text-[16px] text-dim">{live ? 'Шаг идёт. Подробный журнал GitHub отдаст, когда сборка закончится.' : log?.gone ? 'GitHub уже удалил этот журнал.' : log ? 'На этом шаге ничего не выводилось.' : 'Загружаем журнал…'}{live && link && <> <a className="underline text-ink" href={link} target="_blank" rel="noopener">Смотреть на GitHub</a></>}</p>}</div>}</li>; })}</ol>;
}
