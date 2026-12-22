'use client';
import { useState } from 'react';
import { api, ago, type Status } from '@/lib/api';
import { titleOf } from '@/lib/errors';
import { useMe } from '@/lib/me';
import { Badge, Btn, Input, Page, Problem, Section, Skeleton, useLoad, useToast } from '@/components/ui';
type D = { users: { id: number; login: string; last: number; blocked: number; builds: number }[]; builds: { id: string; repo: string; name: string; status: Status; error: string | null; created: number; login: string }[]; sum: { users: number; builds: number; ok: number; bad: number }; errors: { error: string; n: number }[] };
function Bot() {
  const me = useMe(), toast = useToast(), [name, setName] = useState<string | null>(), [key, setKey] = useState(''), [busy, setBusy] = useState(false), bot = name === undefined ? me?.tg?.bot : name;
  const go = async (b: object) => { setBusy(true); try { setName((await api<{ bot: string | null }>('/admin/telegram', b)).bot); setKey(''); toast('Готово'); } catch (e) { toast((e as Error).message, true); } setBusy(false); };
  return <Section title="Бот для сообщений"><div className="card p-4 grid gap-3">{bot ? <div className="flex flex-wrap items-center gap-3"><p className="flex-1 min-w-40">Работает <a className="underline" href={`https://t.me/${bot}`} target="_blank" rel="noopener">@{bot}</a></p><Btn busy={busy} onClick={() => go({ off: true })}>Отключить</Btn></div> : <form className="grid gap-3" onSubmit={e => { e.preventDefault(); go({ token: key }); }}><ol className="list-decimal pl-5 grid gap-1 marker:text-dim"><li>Откройте <a className="underline" href="https://t.me/BotFather" target="_blank" rel="noopener">@BotFather</a> и отправьте /newbot.</li><li>Напишите название, потом имя латиницей, которое кончается на bot.</li><li>Скопируйте ключ из ответа и вставьте сюда.</li></ol><Input type="password" autoComplete="off" aria-label="Ключ бота" placeholder="Ключ бота" value={key} onChange={e => setKey(e.target.value)} /><p className="text-dim text-[13px]">Возьмите нового бота, не от другого проекта: старый перестанет отвечать там. Ключ хранится в зашифрованном виде.</p><Btn type="submit" kind="main" busy={busy} disabled={!key.trim()}>Подключить</Btn></form>}</div></Section>;
}
export default function Admin() {
  const me = useMe(), toast = useToast(), { data: d, error, reload } = useLoad(() => api<D>('/admin'), []);
  if (error) return <Problem error={error} retry={reload} />;
  if (!d) return <Skeleton n={5} />;
  return <Page title="Админка"><dl className="card grid grid-cols-2 md:grid-cols-4">{[['Людей всего', d.sum.users], ['Сборок за 7 дней', d.sum.builds], ['Удачных', d.sum.ok || 0], ['С ошибкой', d.sum.bad || 0]].map(([t, v]) => <div key={t} className="p-4"><dt className="text-dim">{t}</dt><dd className="text-2xl font-semibold tabular-nums">{v}</dd></div>)}</dl>
    <Bot />
    <div className="grid gap-8 lg:grid-cols-2 items-start"><Section title="Последние сборки"><div className="card rows">{d.builds.map(b => <div key={b.id} className="flex items-center gap-3 px-4 py-3"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{b.name || b.repo}</span><span className="block text-dim text-[13px]">{b.login}, {ago(b.created)}{b.error && `, ${titleOf(b.error)}`}</span></span><Badge status={b.status} /></div>)}{!d.builds.length && <p className="p-4 text-dim">Сборок пока нет.</p>}</div></Section>
      <div className="grid gap-8">{!!d.errors.length && <Section title="Частые ошибки за 7 дней"><div className="card rows">{d.errors.map(e => <div key={e.error} className="flex justify-between px-4 py-2.5"><span>{titleOf(e.error)}</span><span className="text-dim">{e.n}</span></div>)}</div></Section>}
        <Section title="Люди"><div className="card rows">{d.users.map(u => <div key={u.id} className="flex items-center gap-3 px-4 py-3"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{u.login}</span><span className="block text-dim text-[13px]">Сборок: {u.builds}, был {ago(u.last)}</span></span>{u.login === me?.user?.login ? <span className="text-dim">Это вы</span> : <Btn onClick={async () => { try { await api('/admin/block', { id: u.id, on: !u.blocked }); reload(); } catch (e) { toast((e as Error).message, true); } }}>{u.blocked ? 'Открыть доступ' : 'Закрыть доступ'}</Btn>}</div>)}</div></Section></div></div></Page>;
}
