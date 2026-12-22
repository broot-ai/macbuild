'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Play, Smartphone } from 'lucide-react';
import { api, ago, type Build, type Project, type Sim } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Btn, Empty, Label, LinkBtn, Page, Problem, Section, Select, Skeleton, useLoad, useToast } from '@/components/ui';
import { NeedLogin, SimFields } from '@/components/project';
import { Shots } from '@/components/shots';
export default function Simulator() {
  const me = useMe(), on = !!me?.user, router = useRouter(), toast = useToast();
  const projects = useLoad(() => on ? api<Project[]>('/projects') : Promise.resolve(undefined), [on]), builds = useLoad(() => on ? api<Build[]>('/builds') : Promise.resolve(undefined), [on]);
  const [pid, setPid] = useState(''), [sim, setSim] = useState<Sim>({}), [bid, setBid] = useState(''), [busy, setBusy] = useState(false);
  const open = projects.data?.filter(p => !p.archived) ?? [], runs = builds.data?.filter(b => b.status === 'success' && (!pid || b.project === pid)) ?? [], cur = runs.find(b => b.id === bid) ?? runs[0];
  useEffect(() => { const p = projects.data?.find(x => x.id === pid) ?? projects.data?.find(x => !x.archived); if (p) { setPid(p.id); setSim(p.sim ?? {}); } }, [projects.data]); // eslint-disable-line
  if (!me) return <Skeleton />;
  if (!on) return <Page title="iPhone Simulator"><NeedLogin what="Приложение запускается в iOS Simulator на Mac от GitHub в вашем аккаунте." /></Page>;
  if (projects.error || builds.error) return <Problem error={projects.error || builds.error} retry={() => { projects.reload(); builds.reload(); }} />;
  return <Page title="iPhone Simulator" text="Приложение запускается в настоящем iOS Simulator с вашими настройками. Вы получаете видео и скриншоты. Нажимать на экран пока нельзя.">
    {!projects.data || !builds.data ? <Skeleton n={1} h={420} /> : !open.length ? <Empty icon={Smartphone} title="Нет проектов" text="Создайте проект, чтобы увидеть его на iPhone."><LinkBtn kind="main" href="/projects/?new=1">Новый проект</LinkBtn></Empty> :
      <div className="grid gap-8 lg:grid-cols-[1fr_400px] items-start"><Section title="Экран" actions={runs.length > 1 && <Select aria-label="Запуск" className="!w-auto max-w-52" value={cur?.id} onChange={e => setBid(e.target.value)}>{runs.map(b => <option key={b.id} value={b.id}>{ago(b.created)}{b.sim?.device ? `, ${b.sim.device}` : ''}{b.sim?.dark ? ', тёмная' : ''}</option>)}</Select>}>{cur ? <Shots key={cur.id} id={cur.id} /> : <div className="card p-6"><p className="text-dim">Этот проект ещё не запускали. Выберите настройки и нажмите «Запустить».</p></div>}</Section>
        <form className="card p-4 grid gap-4" onSubmit={async e => { e.preventDefault(); setBusy(true); try { router.push(`/builds/?id=${(await api('/builds', { project: pid, sim })).id}`); } catch (x) { toast((x as Error).message, true); } setBusy(false); }}>
          <Label label="Проект"><Select value={pid} onChange={e => { setPid(e.target.value); setBid(''); setSim(open.find(p => p.id === e.target.value)?.sim ?? {}); }}>{open.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Label><SimFields sim={sim} set={setSim} /><p className="text-dim text-[13px]">Версия iOS: самая новая из тех, что стоят на Mac от GitHub. Каждый запуск собирает проект заново.</p><Btn type="submit" kind="main" icon={Play} busy={busy}>Запустить</Btn></form></div>}</Page>;
}
