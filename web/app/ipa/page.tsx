'use client';
import { useEffect, useState } from 'react';
import { Download, FileSearch } from 'lucide-react';
import { inspect, type Check, type Report } from '@/lib/ipa';
import { parsePlist, plain } from '@/lib/plist';
import { normalPng } from '@/lib/png';
import { save, size } from '@/lib/api';
import { Checks } from '@/components/checks';
import { Btn, Drop, Input, Page, Pic, Problem, Section, Skeleton, Tabs, cx } from '@/components/ui';
type Hist = { file: string; name: string; bundle: string; version: string; score: number; fails: number; at: number };
const GROUP: Record<Check['group'], string> = { tech: 'Техническая часть', sign: 'Подпись', store: 'Требования App Store' };
function Files({ r }: { r: Report }) {
  const [q, setQ] = useState(''), [open, setOpen] = useState<{ name: string; text?: string; img?: Blob; error?: string }>();
  const list = r.entries.filter(e => !e.dir && e.name.toLowerCase().includes(q.toLowerCase())), short = (n: string) => n.replace(r.app, '');
  const show = async (e: Report['entries'][0]) => {
    setOpen({ name: e.name });
    try {
      if (e.size > 5e6) throw new Error('Файл больше 5 МБ, просмотр отключён.');
      const b = await e.data(), n = e.name.toLowerCase();
      if (/\.png$/.test(n)) return setOpen({ name: e.name, img: await normalPng(b) });
      if (/\.(jpe?g|gif|webp)$/.test(n)) return setOpen({ name: e.name, img: new Blob([b]) });
      if (/\.(plist|xcprivacy|strings|stringsdict|loctable)$/.test(n)) { try { return setOpen({ name: e.name, text: JSON.stringify(plain(parsePlist(b)), null, 2) }); } catch {} }
      const t = new TextDecoder().decode(b.subarray(0, 200000)); if (t.includes('\0')) throw new Error('Двоичный файл, показать нечего.'); setOpen({ name: e.name, text: t });
    } catch (x) { setOpen({ name: e.name, error: (x as Error).message }); }
  };
  return <div className="grid gap-4 lg:grid-cols-2 items-start"><div className="grid gap-2 min-w-0"><Input type="search" aria-label="Найти файл" placeholder="Найти файл" value={q} onChange={e => setQ(e.target.value)} /><div className="card rows max-h-[480px] overflow-auto">{list.slice(0, 400).map(e => <button key={e.name} onClick={() => show(e)} className={cx('w-full flex justify-between gap-3 px-3 py-2 text-left hover:bg-card2', open?.name === e.name && 'bg-card2')}><span className="min-w-0 break-all">{short(e.name)}</span><span className="text-dim shrink-0 tabular-nums">{size(e.size)}</span></button>)}{!list.length && <p className="p-3 text-dim">Ничего не нашлось.</p>}</div>{list.length > 400 && <p className="text-dim">Показаны первые 400 из {list.length}. Уточните поиск.</p>}</div>
    <div className="min-w-0">{!open ? <p className="text-dim">Выберите файл, чтобы посмотреть его.</p> : <div className="grid gap-2"><p className="font-medium break-all">{short(open.name)}</p>{open.error ? <p className="text-dim">{open.error}</p> : open.img ? <Pic blob={open.img} alt={open.name} className="max-h-80 max-w-full rounded-lg bg-card2" /> : open.text !== undefined ? <pre tabIndex={0} className="code max-h-[440px]">{open.text}</pre> : <Skeleton n={1} h={160} />}</div>}</div></div>;
}
function Result({ r }: { r: Report }) {
  const [tab, setTab] = useState<'checks' | 'sign' | 'plist' | 'files'>('checks'), n = (l: Check['level']) => r.checks.filter(c => c.level === l).length, s = r.slices.find(x => x.arch.startsWith('arm64')) ?? r.slices[0];
  const facts: [string, string][] = [['Bundle ID', r.bundle], ['Version', r.version], ['Build', r.build], ['Минимальная iOS', r.minOS], ['Собрано с SDK', s?.sdk ?? ''], ['Архитектуры', r.slices.map(x => x.arch).join(', ')], ['Размер', size(r.size)], ['Библиотеки', r.frameworks.length ? r.frameworks.join(', ') : 'Нет'], ['Расширения', r.extensions.length ? r.extensions.join(', ') : 'Нет']];
  return <div className="enter grid gap-6 min-w-0"><div className="grid gap-6 md:grid-cols-[1fr_320px] items-start"><div className="flex gap-4 min-w-0">{r.icon ? <Pic blob={r.icon} alt="Иконка приложения" className="size-20 rounded-[18px] border border-line2 shrink-0" /> : <div className="size-20 rounded-[18px] border border-line2 bg-card2 grid place-items-center text-dim text-[12px] text-center shrink-0">Иконки нет</div>}<div className="min-w-0"><h1 className="break-words">{r.name}</h1><p className="text-dim break-all">{r.file}</p>{r.icon && <Btn kind="ghost" className="-ml-3.5" icon={Download} onClick={() => save(r.icon!, `${r.name} icon.png`)}>Скачать иконку</Btn>}</div></div>
      <div className="card p-4"><div className="flex items-baseline justify-between"><span className="text-dim">Состояние сборки</span><b className={cx('text-3xl font-semibold tabular-nums', n('fail') ? 'text-bad' : n('warn') ? 'text-warn' : 'text-good')}>{r.score}%</b></div><p className="mt-1"><span className="text-bad">{n('fail')} Failed</span>, <span className="text-warn">{n('warn')} Warning</span>, <span className="text-good">{n('pass')} Passed</span></p><p className="text-dim text-[13px] mt-2">Доля пройденных проверок. Одобрение App Store она не гарантирует: Apple смотрит и само приложение.</p></div></div>
    <dl className="card grid sm:grid-cols-2 lg:grid-cols-3">{facts.map(([k, v]) => <div key={k} className="px-4 py-3 min-w-0"><dt className="text-dim text-[13px]">{k}</dt><dd className="break-words">{v || 'Не указано'}</dd></div>)}</dl>
    <Tabs value={tab} set={setTab} items={[['checks', 'Проверки'], ['sign', 'Подпись'], ['plist', 'Info.plist'], ['files', 'Содержимое']]} />
    {tab === 'checks' && (['tech', 'sign', 'store'] as const).map(g => <Section key={g} title={GROUP[g]}><Checks list={r.checks.filter(c => c.group === g)} /></Section>)}
    {tab === 'sign' && <><Section title="Signing Information"><p>{s?.signed === 'cert' ? `Подписано сертификатом${s.team ? `, команда ${s.team}` : ''}` : s?.signed === 'adhoc' ? 'Только техническая подпись, без сертификата' : 'Не подписано'}</p></Section><Section title="Provisioning Profile">{r.profile ? <dl className="card rows">{([['Название', r.profile.name], ['Тип', r.profile.kind], ['Команда', r.profile.team], ['Действует до', r.profile.expires?.toLocaleDateString('ru') ?? ''], ['Устройств', String(r.profile.devices)]] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-dim">{k}</dt><dd>{v}</dd></div>)}</dl> : <p className="text-dim">Профиля в IPA нет.</p>}</Section><Section title="Entitlements">{s?.entitlements ? <pre tabIndex={0} className="code">{JSON.stringify(plain(s.entitlements), null, 2)}</pre> : <p className="text-dim">Права в подписи не найдены.</p>}</Section><Section title="Privacy Manifest">{r.privacy ? <pre tabIndex={0} className="code">{JSON.stringify(plain(r.privacy), null, 2)}</pre> : <p className="text-dim">Файла PrivacyInfo.xcprivacy нет.</p>}</Section></>}
    {tab === 'plist' && <pre tabIndex={0} className="code max-h-[600px]">{JSON.stringify(plain(r.info), null, 2)}</pre>}{tab === 'files' && <Files r={r} />}</div>;
}
export default function Ipa() {
  const [r, setR] = useState<Report>(), [error, setError] = useState<unknown>(), [busy, setBusy] = useState(false), [hist, setHist] = useState<Hist[]>([]);
  useEffect(() => { try { setHist(JSON.parse(localStorage.getItem('vm-ipa') || '[]')); } catch {} }, []);
  const keep = (h: Hist[]) => { setHist(h); try { localStorage.setItem('vm-ipa', JSON.stringify(h)); } catch {} };
  const run = async (f: File) => { setBusy(true); setError(undefined); setR(undefined); try { const x = await inspect(f); setR(x); keep([{ file: f.name, name: x.name, bundle: x.bundle, version: x.version, score: x.score, fails: x.checks.filter(c => c.level === 'fail').length, at: Date.now() }, ...hist].slice(0, 15)); } catch (e) { setError(e); } setBusy(false); };
  if (r) return <div className="grid gap-6"><div><Btn icon={FileSearch} onClick={() => setR(undefined)}>Проверить другой файл</Btn></div><Result r={r} /></div>;
  return <Page title="IPA Inspector" text="Показывает, что внутри приложения и что помешает установить его или отправить в App Store. Файл разбирается в браузере и никуда не отправляется.">
    {busy ? <Skeleton n={3} h={90} /> : <Drop accept=".ipa" title="Выберите IPA или перетащите сюда" hint="До 1,5 ГБ" onFiles={f => run(f[0])} />}{!!error && <Problem error={error} />}
    {!!hist.length && <Section title="История проверок" actions={<Btn kind="ghost" onClick={() => keep([])}>Очистить</Btn>}><div className="card rows">{hist.map(h => <div key={h.at} className="flex items-center gap-3 px-4 py-3"><span className="min-w-0 flex-1"><span className="block font-medium truncate">{h.name} {h.version}</span><span className="block text-dim text-[13px] truncate">{h.bundle}, {new Date(h.at).toLocaleString('ru', { dateStyle: 'short', timeStyle: 'short' })}</span></span><span className={h.fails ? 'text-bad' : 'text-good'}>{h.fails ? `Проблем: ${h.fails}` : 'Без ошибок'}</span></div>)}</div></Section>}</Page>;
}
