'use client';
import { api, ago, type Status } from '@/lib/api';
import { titleOf } from '@/lib/errors';
import { useMe } from '@/lib/me';
import { Badge, Btn, Page, Problem, Section, Skeleton, useLoad, useToast } from '@/components/ui';
type D = { users: { id: number; login: string; last: number; blocked: number; builds: number }[]; builds: { id: string; repo: string; name: string; status: Status; error: string | null; created: number; login: string }[]; sum: { users: number; builds: number; ok: number; bad: number }; errors: { error: string; n: number }[] };
export default function Admin() {
  const me = useMe(), toast = useToast(), { data: d, error, reload } = useLoad(() => api<D>('/admin'), []);
  if (error) return <Problem error={error} retry={reload} />;
  if (!d) return <Skeleton n={5} />;
  return <Page title="Админка"><dl className="card grid grid-cols-2 md:grid-cols-4">{[['Людей всего', d.sum.users], ['Сборок за 7 дней', d.sum.builds], ['Удачных', d.sum.ok || 0], ['С ошибкой', d.sum.bad || 0]].map(([t, v]) => <div key={t} className="p-4"><dt className="text-dim">{t}</dt><dd className="text-2xl font-semibold tabular-nums">{v}</dd></div>)}</dl>
    <div className="grid gap-8 lg:grid-cols-2 items-start"><Section title="Последние сборки"><div className="card rows">{d.builds.map(b => <div key={b.id} className="flex items-center gap-3 px-4 py-3"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{b.name || b.repo}</span><span className="block text-dim text-[13px]">{b.login}, {ago(b.created)}{b.error && `, ${titleOf(b.error)}`}</span></span><Badge status={b.status} /></div>)}{!d.builds.length && <p className="p-4 text-dim">Сборок пока нет.</p>}</div></Section>
      <div className="grid gap-8">{!!d.errors.length && <Section title="Частые ошибки за 7 дней"><div className="card rows">{d.errors.map(e => <div key={e.error} className="flex justify-between px-4 py-2.5"><span>{titleOf(e.error)}</span><span className="text-dim">{e.n}</span></div>)}</div></Section>}
        <Section title="Люди"><div className="card rows">{d.users.map(u => <div key={u.id} className="flex items-center gap-3 px-4 py-3"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{u.login}</span><span className="block text-dim text-[13px]">Сборок: {u.builds}, был {ago(u.last)}</span></span>{u.login === me?.user?.login ? <span className="text-dim">Это вы</span> : <Btn onClick={async () => { try { await api('/admin/block', { id: u.id, on: !u.blocked }); reload(); } catch (e) { toast((e as Error).message, true); } }}>{u.blocked ? 'Открыть доступ' : 'Закрыть доступ'}</Btn>}</div>)}</div></Section></div></div></Page>;
}
