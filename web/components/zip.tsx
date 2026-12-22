'use client';
import { useState } from 'react';
import { Archive } from 'lucide-react';
import { size } from '@/lib/api';
import { readPlan, sendPlan, type Plan } from '@/lib/import';
import { Btn, Drop, Problem } from './ui';
const count = (n: number, a: string, b: string, c: string) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c}`;
/** Выбрать ZIP, увидеть, что получится, и отправить в репозиторий */
export function ZipBox({ repo, known, done }: { repo: string; known: string[]; done: (paths: string[]) => void | Promise<void> }) {
  const [plan, setPlan] = useState<Plan>(), [part, setPart] = useState<number>(), [err, setErr] = useState<unknown>();
  const same = plan ? plan.files.filter(f => known.includes(f.path)).length : 0, busy = part !== undefined;
  if (!plan) return <div className="grid gap-3"><Drop accept=".zip" max={2e8} title="Выберите ZIP" hint="Архив распакуем сами и разложим по папкам" onFiles={async f => { setErr(undefined); try { setPlan(await readPlan(f[0])); } catch (e) { setErr(e); } }} />{!!err && <Problem error={err} />}</div>;
  return <div className="grid gap-4"><div className="card bg-bg2 p-4 grid gap-1 min-w-0"><p className="font-semibold break-words">{plan.name}</p><p className="text-dim">{count(plan.files.length, 'файл', 'файла', 'файлов')}, {size(plan.size)}{same ? `. Заменим: ${same}` : ''}{plan.skipped ? `. Лишних пропустим: ${plan.skipped}` : ''}</p><p className="font-mono text-[13px] text-dim break-all">{plan.files.slice(0, 4).map(f => f.path).join(', ')}{plan.files.length > 4 && '…'}</p></div>
    {!!plan.secrets.length && <p className="text-warn break-words">Не загрузим файлы с ключами: {plan.secrets.slice(0, 3).join(', ')}{plan.secrets.length > 3 && ` и ещё ${plan.secrets.length - 3}`}. На GitHub их хранить опасно.</p>}
    {!!err && <Problem error={err} />}
    {busy && <div role="progressbar" aria-label="Загрузка" aria-valuenow={Math.round(part * 100)} className="h-1.5 rounded-full bg-card2 overflow-hidden"><div className="h-full bg-lime rounded-full transition-[width]" style={{ width: `${Math.max(4, part * 100)}%` }} /></div>}
    <div className="flex flex-wrap gap-2"><Btn kind="main" icon={Archive} busy={busy} onClick={async () => { setErr(undefined); setPart(0); try { await sendPlan(repo, plan, setPart); await done(plan.files.map(f => f.path)); } catch (e) { setErr(e); } setPart(undefined); }}>Загрузить в проект</Btn><Btn disabled={busy} onClick={() => { setPlan(undefined); setErr(undefined); }}>Другой файл</Btn></div></div>;
}
