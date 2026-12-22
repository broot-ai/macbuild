'use client';
import { useMemo, useState } from 'react';
import { diffLines } from 'diff';
import { AlertTriangle, ChevronRight, ClipboardPaste, Copy as CopyIcon, FileCode2, Folder, History, Search, XCircle } from 'lucide-react';
import { ago, type CodeFile, type Issue, type Version } from '@/lib/api';
import { makeTask, readAnswer, suspicious, type Change } from '@/lib/ai';
import { Btn, LinkBtn, Modal, Problem, Skeleton, useLoad, useToast, cx } from './ui';
import { api } from '@/lib/api';

export function Files({ files, open, drafts, bad, pick }: { files: CodeFile[]; open: string; drafts: Set<string>; bad: Set<string>; pick: (p: string) => void }) {
  const [q, setQ] = useState(''), [shut, setShut] = useState<Set<string>>(new Set());
  type Row = { key: string; name: string; deep: number; file?: CodeFile; shut?: boolean };
  const rows = useMemo((): Row[] => {
    if (q.trim()) return files.filter(f => f.path.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 200).map(f => ({ key: f.path, name: f.path, deep: 0, file: f }));
    type N = { dirs: Map<string, N>; files: CodeFile[] }; const root: N = { dirs: new Map(), files: [] };
    for (const f of files) { let n = root; const parts = f.path.split('/'); for (const d of parts.slice(0, -1)) { if (!n.dirs.has(d)) n.dirs.set(d, { dirs: new Map(), files: [] }); n = n.dirs.get(d)!; } n.files.push(f); }
    const out: Row[] = [];
    const quiet = (p: string) => /(\.xcodeproj|\.xcassets|\.xcworkspace|\.github)$/.test(p);
    const walk = (n: N, at: string, deep: number) => {
      for (const [d, c] of [...n.dirs].sort((a, b) => a[0].localeCompare(b[0]))) { const p = at + d, closed = quiet(p) !== shut.has(p); out.push({ key: p, name: d, deep, shut: closed }); if (!closed) walk(c, p + '/', deep + 1); }
      for (const f of n.files.sort((a, b) => a.path.localeCompare(b.path))) out.push({ key: f.path, name: f.path.slice(at.length), deep, file: f });
    };
    walk(root, '', 0); return out;
  }, [files, q, shut]);
  return <div className="flex flex-col min-h-0 h-full"><label className="flex items-center gap-2 px-3 border-b border-line text-dim"><Search size={15} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Найти файл" aria-label="Найти файл" className="bg-transparent outline-none min-h-10 flex-1 min-w-0 text-ink" /></label>
    <div className="overflow-auto flex-1 py-1">{rows.map(r => r.file ? <button key={r.key} disabled={!r.file.text} title={r.file.text ? r.key : 'Этот файл редактор не открывает'} onClick={() => pick(r.key)} style={{ paddingLeft: 12 + r.deep * 14 + 18 }} className={cx('w-full flex items-center gap-2 pr-3 min-h-9 md:min-h-7 text-left disabled:opacity-45', open === r.key ? 'bg-card2 text-ink' : 'text-[#c3cac5] hover:bg-card')}><FileCode2 size={14} className={cx('shrink-0', bad.has(r.key) ? 'text-bad' : 'text-dim')} /><span className={cx('truncate', bad.has(r.key) && 'text-bad')}>{r.name}</span>{drafts.has(r.key) && <span title="Не сохранено" className="ml-auto size-2 rounded-full bg-lime shrink-0" />}</button>
      : <button key={r.key} aria-expanded={!r.shut} onClick={() => setShut(s => { const n = new Set(s); n.has(r.key) ? n.delete(r.key) : n.add(r.key); return n; })} style={{ paddingLeft: 12 + r.deep * 14 }} className="w-full flex items-center gap-1.5 pr-3 min-h-9 md:min-h-7 text-left hover:bg-card"><ChevronRight size={13} className={cx('text-dim transition-transform shrink-0', !r.shut && 'rotate-90')} /><Folder size={14} className="text-dim shrink-0" /><span className="truncate">{r.name}</span></button>)}{!rows.length && <p className="p-3 text-dim">Файлов нет</p>}</div></div>;
}

export function Issues({ list, pick, ask, title, text, log }: { list: Issue[]; pick: (i: Issue) => void; ask: () => void; title?: string; text?: string; log?: string }) {
  const [raw, setRaw] = useState(false);
  if (!list.length && !title) return <p className="p-4 text-dim">Ошибок нет. Если сборка сломается, здесь появится строка кода и причина простыми словами.</p>;
  return <div className="h-full overflow-auto">{title && <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-line"><div className="flex-1 min-w-52"><p className="text-bad font-medium">{title}</p><p className="text-dim">{text}</p></div><Btn kind="main" onClick={ask}>Исправить с ИИ</Btn></div>}
    {list.map((i, k) => <button key={k} onClick={() => pick(i)} className="w-full flex gap-3 px-4 py-2.5 text-left hover:bg-card border-b border-line">{i.level === 'error' ? <XCircle size={16} className="text-bad shrink-0 mt-0.5" /> : <AlertTriangle size={16} className="text-warn shrink-0 mt-0.5" />}<span className="min-w-0"><span className="block break-words">{i.text}</span><span className="block text-dim text-[13px] break-all">{i.path}, строка {i.line}</span></span></button>)}
    {log && <div className="p-3 grid gap-2"><Btn kind="ghost" className="justify-self-start" onClick={() => setRaw(!raw)}>{raw ? 'Скрыть журнал' : 'Показать журнал'}</Btn>{raw && <pre tabIndex={0} className="code">{log}</pre>}</div>}</div>;
}

export function Versions({ project, tick, done }: { project: string; tick: number; done: () => void }) {
  const toast = useToast(), { data, error, reload } = useLoad(() => api<Version[]>(`/code/versions?project=${project}`), [project, tick]), [ask, setAsk] = useState<Version>(), [busy, setBusy] = useState(false);
  if (error) return <div className="p-3"><Problem error={error} retry={reload} /></div>;
  if (!data) return <div className="p-3"><Skeleton /></div>;
  return <div className="h-full overflow-auto"><p className="px-3 py-2.5 text-dim text-[13px] border-b border-line">Каждое сохранение остаётся здесь. Если ИИ всё сломал, вернитесь к рабочей версии.</p>{data.map((v, i) => <div key={v.sha} className="flex items-center gap-2 px-3 py-2.5 border-b border-line"><div className="flex-1 min-w-0"><p className="break-words">{v.message.replace(' [skip ci]', '')}</p><p className="text-dim text-[13px]">{ago(v.at)}{i ? '' : ', сейчас'}</p></div>{i > 0 && <Btn kind="ghost" onClick={() => setAsk(v)}>Вернуть</Btn>}</div>)}{!data.length && <p className="p-3 text-dim">Версий пока нет.</p>}
    {ask && <Modal title="Вернуть эту версию?" close={() => setAsk(undefined)}><p>«{ask.message}», {ago(ask.at)}</p><p className="text-dim">Весь код станет таким, каким был тогда. Текущая версия останется в списке, к ней тоже можно вернуться. Несохранённые правки пропадут.</p><Btn kind="main" icon={History} busy={busy} onClick={async () => { setBusy(true); try { await api('/code/restore', { project, sha: ask.sha }); toast('Версия возвращена'); setAsk(undefined); done(); } catch (e) { toast((e as Error).message, true); } setBusy(false); }}>Вернуть</Btn></Modal>}</div>;
}

function Diff({ was, now }: { was: string; now: string }) {
  const parts = useMemo(() => diffLines(was, now), [was, now]);
  return <pre tabIndex={0} className="code max-h-72 !p-0">{parts.map((p, i) => { const l = p.value.replace(/\n$/, '').split('\n'), show = p.added || p.removed || l.length <= 6 ? l : [...(i ? l.slice(0, 2) : []), `… ещё ${l.length - (i ? 2 : 0) - (i < parts.length - 1 ? 2 : 0)} строк без изменений`, ...(i < parts.length - 1 ? l.slice(-2) : [])]; return show.map((x, k) => <span key={i + '-' + k} className={cx('block px-3', p.added ? 'bg-[#12305a] text-good' : p.removed ? 'bg-[#3a1f22] text-[#ff9aa1]' : 'text-dim')}>{p.added ? '+ ' : p.removed ? '- ' : '  '}{x}</span>); })}</pre>;
}
export function Ai({ name, mode, files, open, issues, fixed, load, apply }: { name: string; mode: string; files: CodeFile[]; open: string; issues: Issue[]; fixed: boolean; load: (p: string) => Promise<string>; apply: (c: Change[]) => void }) {
  const toast = useToast(), errors = issues.filter(i => i.level === 'error'), known = files.map(f => f.path), broken = [...new Set(errors.map(i => i.path))].filter(p => files.some(f => f.path === p && f.text));
  const [want, setWant] = useState(''), [extra, setExtra] = useState<string[]>([]), [off, setOff] = useState<string[]>([]), [add, setAdd] = useState(''), [busy, setBusy] = useState(false), [answer, setAnswer] = useState(''), [plan, setPlan] = useState<{ c: Change; was: string; warn: string; fresh: boolean }[]>(), [sent, setSent] = useState(false);
  const list = [...new Set([...broken.slice(0, 8), ...(open ? [open] : []), ...extra])].filter(p => !off.includes(p)), hits = add.trim() ? files.filter(f => f.text && !list.includes(f.path) && f.path.toLowerCase().includes(add.trim().toLowerCase())).slice(0, 6) : [];
  const small = mode === 'xcode' ? files.filter(f => /\.swift$/.test(f.path)) : [], whole = small.length > 1 && small.reduce((a, f) => a + f.size, 0) < 90000;
  const copy = async () => { setBusy(true); try {
    // Safari даёт копировать только сразу после нажатия, поэтому текст передаём обещанием
    const make = async () => makeTask({ name, mode, want, issues, fixed, all: known.filter(p => !/\.(png|jpe?g|pdf|ttf|otf|mp[34])$|\.xcassets\//.test(p)), files: await Promise.all(list.map(async path => ({ path, text: await load(path) }))) });
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': make().then(t => new Blob([t], { type: 'text/plain' })) })]); else await navigator.clipboard.writeText(await make());
    setSent(true); toast('Задача скопирована. Вставьте её в свой ИИ.'); } catch (e) { toast((e as Error).name === 'NotAllowedError' ? 'Браузер не дал скопировать. Попробуйте ещё раз.' : (e as Error).message, true); } setBusy(false); };
  const check = async (text: string) => { setAnswer(text); if (!text.trim()) return setPlan(undefined); const cs = readAnswer(text, open, known); if (!cs.length) return setPlan([]); try { setPlan(await Promise.all(cs.map(async c => { const has = known.includes(c.path), was = has ? await load(c.path) : ''; return { c, was, fresh: !has, warn: c.text === null ? '' : suspicious(c.text, was || undefined) || (!has && fixed && /\.swift$/.test(c.path) ? 'Новый файл не попадёт в этот проект Xcode. Попросите ИИ перенести код в существующий файл.' : '') }; }))); } catch (e) { toast((e as Error).message, true); } };
  const real = plan?.filter(p => p.c.text === null ? !p.fresh : p.c.text.trimEnd() !== p.was.trimEnd()) ?? [];
  return <div className="h-full overflow-auto p-4 grid gap-6 content-start"><p className="text-dim">Работает с любым ИИ: ChatGPT, Claude, Gemini, DeepSeek. Coder Verifure собирает для него точную задачу и вставляет ответ в нужные файлы.</p><div className="card bg-bg2 p-3 grid gap-2 justify-items-start"><p>Чтобы не копировать вручную, подключите агента: он сам правит код, запускает и смотрит на экран.</p><LinkBtn href="/agents/">Подключить агента</LinkBtn></div>
    <section className="grid gap-3"><h2>1. Задача</h2><textarea className="field" rows={3} aria-label="Что сделать" value={want} onChange={e => setWant(e.target.value)} placeholder={errors.length ? 'Можно оставить пустым: попросим исправить ошибки сборки' : 'Например: добавь экран настроек с тёмной темой'} />
      {!!errors.length && <p className="text-warn text-[13px]">Приложим ошибки сборки: {errors.length}</p>}
      <div className="grid gap-1.5"><span className="text-dim text-[13px]">Файлы, которые увидит ИИ</span><div className="flex flex-wrap gap-1.5">{list.map(p => <button key={p} title={`Убрать ${p}`} onClick={() => { setExtra(e => e.filter(x => x !== p)); setOff(o => [...o, p]); }} className="rounded-md bg-card2 border border-line2 px-2 min-h-8 hover:border-bad">{p.split('/').pop()} ×</button>)}{!list.length && <span className="text-warn">Добавьте хотя бы один файл</span>}</div>
        <input className="field" value={add} onChange={e => setAdd(e.target.value)} placeholder="Добавить файл" aria-label="Добавить файл" />{hits.map(f => <button key={f.path} onClick={() => { setExtra(e => [...e, f.path]); setOff(o => o.filter(x => x !== f.path)); setAdd(''); }} className="text-left px-2 min-h-9 rounded-md hover:bg-card2 truncate">{f.path}</button>)}{whole && small.some(f => !list.includes(f.path)) && <Btn kind="ghost" className="justify-self-start -ml-3" onClick={() => { setExtra(small.map(f => f.path)); setOff([]); }}>Добавить весь код Swift ({small.length})</Btn>}</div>
      <Btn kind={sent ? 'plain' : 'main'} icon={CopyIcon} busy={busy} disabled={!list.length || (!want.trim() && !errors.length)} onClick={copy}>Скопировать задачу</Btn></section>
    <section className="grid gap-3"><h2>2. Ответ</h2><textarea className="field font-mono !text-[13px]" rows={4} aria-label="Ответ ИИ" value={answer} onChange={e => check(e.target.value)} placeholder="Вставьте сюда ответ ИИ целиком" /><Btn icon={ClipboardPaste} onClick={async () => { try { check(await navigator.clipboard.readText()); } catch { toast('Браузер не дал прочитать буфер. Вставьте ответ вручную.', true); } }}>Вставить из буфера</Btn>
      {plan && !plan.length && <p className="text-warn">В ответе нет кода, который понятно куда вставить. Попросите ИИ прислать файлы целиком в том виде, который описан в задаче.</p>}{!!plan?.length && !real.length && <p className="text-dim">Код в ответе такой же, как в проекте.</p>}
      {real.map(p => <div key={p.c.path} className="grid gap-2"><p className="font-medium break-all">{p.c.path} <span className="text-dim font-normal">{p.c.text === null ? 'удалится' : p.fresh ? 'новый файл' : ''}</span></p>{p.warn && <p role="alert" className="text-warn">{p.warn}</p>}{p.c.text !== null && <Diff was={p.was} now={p.c.text} />}</div>)}
      {!!real.length && <Btn kind="main" onClick={() => { apply(real.map(r => r.c)); setAnswer(''); setPlan(undefined); setWant(''); setSent(false); }}>Вставить в проект: {real.length}</Btn>}</section></div>;
}
