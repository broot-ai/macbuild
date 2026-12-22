'use client';
import { useCallback, useEffect, useRef, useState, createContext, useContext, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes } from 'react';
import Link from 'next/link';
import { Send, AlertTriangle, CheckCircle2, Clock, Loader2, Upload, XCircle, CircleSlash, X, type LucideIcon } from 'lucide-react';
import { STATUS, ApiError, type Status } from '@/lib/api';

const cx = (...a: (string | false | undefined | null)[]) => a.filter(Boolean).join(' ');
const kinds = { main: 'bg-lime text-[#17130c] hover:bg-lime2 border-transparent font-semibold', plain: 'bg-card2 border-line2 hover:border-[#56565f]', ghost: 'border-transparent text-dim hover:text-ink hover:bg-card2', danger: 'border-line2 text-bad hover:border-bad' };
const base = 'inline-flex items-center justify-center gap-2 rounded-lg border px-3.5 min-h-10 text-sm transition-colors disabled:opacity-50 disabled:cursor-default whitespace-nowrap';
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof kinds; icon?: LucideIcon; busy?: boolean };
export const Btn = ({ kind = 'plain', icon: I, busy, children, className, ...p }: BtnProps) => <button type="button" {...p} disabled={busy || p.disabled} className={cx(base, kinds[kind], className)}>{busy ? <Loader2 size={16} className="animate-spin" /> : I && <I size={16} />}{children}</button>;
export const LinkBtn = ({ href, kind = 'plain', icon: I, children, className }: { href: string; kind?: keyof typeof kinds; icon?: LucideIcon; children: ReactNode; className?: string }) => {
  const c = cx(base, kinds[kind], className), inner = <>{I && <I size={16} />}{children}</>;
  return href.startsWith('/') && !href.startsWith('/login') && !href.startsWith('/setup') ? <Link href={href} className={c}>{inner}</Link> : <a href={href} className={c} {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {})}>{inner}</a>;
};
export const Page = ({ title, text, actions, children }: { title: ReactNode; text?: ReactNode; actions?: ReactNode; children: ReactNode }) => (
  <div className="enter grid gap-6 min-w-0 [&>*]:min-w-0"><header className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h1 className="break-words">{title}</h1>{text && <p className="text-dim mt-1 max-w-[68ch]">{text}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</header>{children}</div>);
export const Section = ({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cx('grid gap-3 min-w-0 content-start [&>*]:min-w-0', className)}>{(title || actions) && <div className="flex items-center justify-between gap-3 min-h-8"><h2>{title}</h2>{actions}</div>}{children}</section>);
export const Label = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => <label className="grid gap-1.5 min-w-0 content-start"><span className="font-medium">{label}</span>{children}{hint && <span className="text-dim text-[13px]">{hint}</span>}</label>;
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx('field', p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx('field', p.className)} />;
export const Toggle = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="flex items-center justify-between gap-3 min-h-10 text-left"><span>{label}</span><span className={cx('w-10 h-6 rounded-full p-0.5 transition-colors shrink-0', on ? 'bg-lime' : 'bg-line2')}><span className={cx('block size-5 rounded-full transition-transform', on ? 'translate-x-4 bg-[#17130c]' : 'bg-dim')} /></span></button>);
export const Tabs = <T extends string>({ items, value, set }: { items: [T, string][]; value: T; set: (v: T) => void }) => (
  <div role="tablist" className="flex gap-1 border-b border-line overflow-x-auto overflow-y-hidden">{items.map(([k, t]) => <button key={k} role="tab" aria-selected={k === value} onClick={() => set(k)} className={cx('px-3 min-h-10 -mb-px border-b-2 whitespace-nowrap transition-colors', k === value ? 'border-lime text-ink' : 'border-transparent text-dim hover:text-ink')}>{t}</button>)}</div>);
const look: Record<Status, [string, LucideIcon]> = { queued: ['text-info', Clock], running: ['text-warn', Loader2], success: ['text-good', CheckCircle2], failure: ['text-bad', XCircle], cancelled: ['text-dim', CircleSlash] };
export const Badge = ({ status }: { status: Status }) => { const [c, I] = look[status]; return <span className={cx('inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap', c)}><I size={15} className={status === 'running' ? 'animate-spin' : ''} />{STATUS[status]}</span>; };
export const Empty = ({ icon: I, title, text, children }: { icon: LucideIcon; title: string; text: ReactNode; children?: ReactNode }) => (
  <div className="card grid justify-items-start gap-2 p-6"><I size={22} className="text-dim" /><h2>{title}</h2><p className="text-dim max-w-[60ch]">{text}</p>{children && <div className="flex flex-wrap gap-2 mt-2">{children}</div>}</div>);
export const Problem = ({ error, retry }: { error: unknown; retry?: () => void }) => {
  const e = error as ApiError;
  return <div role="alert" className="card border-[#5a2c30] p-4 flex flex-wrap items-center gap-3"><AlertTriangle size={18} className="text-bad shrink-0" /><span className="flex-1 min-w-48">{e?.message || 'Что-то пошло не так.'}</span>{e?.status === 401 ? <LinkBtn href="/login" kind="main">Войти через GitHub</LinkBtn> : retry && <Btn onClick={retry}>Повторить</Btn>}</div>;
};
export const Skeleton = ({ n = 3, h = 56 }: { n?: number; h?: number }) => <div className="grid gap-2" aria-label="Загрузка">{Array.from({ length: n }, (_, i) => <div key={i} className="skeleton" style={{ height: h }} />)}</div>;
export function Drop({ accept, onFiles, title, hint, multiple, max = 1.5e9 }: { accept: string; onFiles: (f: File[]) => void; title: string; hint: string; multiple?: boolean; max?: number }) {
  const [over, setOver] = useState(false), [bad, setBad] = useState(''), ref = useRef<HTMLInputElement>(null), exts = accept.split(',').map(x => x.trim().toLowerCase());
  const take = (l: FileList | null) => {
    const all = [...(l ?? [])]; if (!all.length) return;
    const f = (multiple ? all : all.slice(0, 1)), wrong = f.find(x => !exts.some(e => x.name.toLowerCase().endsWith(e))), big = f.find(x => x.size > max);
    if (wrong) return setBad(`Файл ${wrong.name} не подходит. Нужен ${exts.join(', ')}.`);
    if (big) return setBad(`Файл ${big.name} слишком большой.`);
    setBad(''); onFiles(f);
  };
  return <div><button type="button" onClick={() => ref.current?.click()} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
    className={cx('w-full rounded-[10px] border border-dashed p-8 grid justify-items-center gap-2 text-center transition-colors', over ? 'border-lime bg-card2' : 'border-line2 bg-bg2 hover:border-[#4b554e]')}><Upload size={22} className="text-lime" /><span className="font-medium">{title}</span><span className="text-dim text-[13px]">{hint}</span></button>
    {/* на iPhone фильтр по расширению .ipa скрывает файлы, поэтому тип проверяем сами */}
    <input ref={ref} type="file" hidden multiple={multiple} onChange={e => { take(e.target.files); e.target.value = ''; }} />{bad && <p role="alert" className="text-bad mt-2">{bad}</p>}</div>;
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} onClose={close} onClick={e => { if (e.target === ref.current) ref.current?.close(); }} className="enter m-auto w-[min(560px,calc(100vw-24px))] max-h-[90dvh] rounded-xl border border-line2 bg-card text-ink p-0 backdrop:bg-black/65"><div className="p-5 grid gap-4"><div className="flex items-center justify-between"><h2>{title}</h2><button aria-label="Закрыть" className="text-dim hover:text-ink p-2 -m-2" onClick={() => ref.current?.close()}><X size={18} /></button></div>{children}</div></dialog>;
}
const Toasts = createContext<(t: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(Toasts);
export function ToastBox({ children }: { children: ReactNode }) {
  const [list, setList] = useState<{ id: number; t: string; bad?: boolean }[]>([]);
  const push = useCallback((t: string, bad?: boolean) => { const id = Math.random(); setList(l => [...l.slice(-2), { id, t, bad }]); setTimeout(() => setList(l => l.filter(x => x.id !== id)), bad ? 7000 : 3500); }, []);
  return <Toasts.Provider value={push}>{children}<div role="status" className="fixed z-50 bottom-4 right-4 left-4 sm:left-auto grid gap-2 sm:w-80">{list.map(x => <div key={x.id} className={cx('enter card bg-card2 shadow-xl px-4 py-3', x.bad ? 'border-bad' : 'border-line2')}>{x.t}</div>)}</div></Toasts.Provider>;
}
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T>(), [error, setError] = useState<unknown>(), [n, setN] = useState(0), last = useRef(fn); last.current = fn;
  useEffect(() => { let on = true; setError(undefined); last.current().then(d => on && setData(d), e => on && setError(e)); return () => { on = false; }; }, [...deps, n]); // eslint-disable-line
  return { data, error, reload: useCallback(() => setN(x => x + 1), []), setData };
}
export function useUrl(blob: Blob | null | undefined) { const [u, set] = useState(''); useEffect(() => { if (!blob) return set(''); const x = URL.createObjectURL(blob); set(x); return () => URL.revokeObjectURL(x); }, [blob]); return u; }
export const Pic = ({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) => { const u = useUrl(blob); return u ? <img src={u} alt={alt} className={className} /> : null; };
export const Copy = ({ text, label = 'Скопировать' }: { text: string; label?: string }) => { const toast = useToast(); return <Btn onClick={() => navigator.clipboard.writeText(text).then(() => toast('Скопировано'), () => toast('Браузер не дал скопировать. Выделите текст вручную.', true))}>{label}</Btn>; };
export const TG = 'https://t.me/verifure';
export const Ask = ({ className }: { className?: string }) => <a href={TG} target="_blank" rel="noopener" className={cx(base, kinds.plain, 'min-h-11', className)}><Send size={16} />Написать в Telegram</a>;
export { cx };
