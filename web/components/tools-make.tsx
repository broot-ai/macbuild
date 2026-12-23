'use client';
import { useState, type ReactNode } from 'react';
import { diffLines } from 'diff';
import { Download } from 'lucide-react';
import { save } from '@/lib/api';
import * as M from '@/lib/make';
import { makeZip } from '@/lib/zip';
import { Checks } from './checks';
import { Btn, Copy, Drop, Input, Label, Problem, Section, Select, Toggle, cx } from './ui';

const Text = ({ rows = 5, code, ...p }: { value: string; set: (v: string) => void; label: string; hint?: string; rows?: number; code?: boolean }) => <Label label={p.label}><textarea rows={rows} spellCheck={!code} autoCapitalize={code ? 'none' : undefined} className={cx('field', code && 'font-mono !text-[13px]')} placeholder={p.hint} value={p.value} onChange={e => p.set(e.target.value)} /></Label>;
const Two = ({ children }: { children: ReactNode }) => <div className="grid gap-6 lg:grid-cols-2 items-start [&>*]:min-w-0">{children}</div>;
const Out = ({ text, name, title = 'Результат', note }: { text: string; name: string; title?: string; note?: string }) => <Section title={title} actions={<div className="flex gap-2"><Copy text={text} /><Btn aria-label="Скачать" icon={Download} onClick={() => save(new Blob([text]), name)} /></div>}>{note && <p className="text-dim">{note}</p>}<pre className="code max-h-[60vh] overflow-auto">{text}</pre></Section>;

type Perm = Record<string, string | undefined>;
const chosen = (p: Perm) => M.PERMS.filter(([id]) => p[id] !== undefined).map(([id, , key, hint]): [string, string] => [key, p[id]!.trim() || hint]);
const PermList = ({ p, set }: { p: Perm; set: (p: Perm) => void }) => <div className="card rows">{M.PERMS.map(([id, name, , hint]) => <div key={id} className="px-4 py-2 grid gap-2"><Toggle label={name} on={p[id] !== undefined} set={v => set({ ...p, [id]: v ? hint : undefined })} />{p[id] !== undefined && <Input aria-label={`Зачем: ${name}`} value={p[id]} onChange={e => set({ ...p, [id]: e.target.value })} className="mb-2" />}</div>)}</div>;
const Ios = ({ v, set }: { v: string; set: (v: string) => void }) => <Label label="Самая старая iOS"><Select value={v} onChange={e => set(e.target.value)}><option value="16.0">iOS 16</option><option value="17.0">iOS 17</option><option value="18.0">iOS 18</option><option value="26.0">iOS 26</option></Select></Label>;

export function ProjectTool() {
  const [o, setO] = useState({ name: 'Моё приложение', bundle: 'com.example.app', ios: '17.0', version: '1.0', ipad: false, icon: false }), [p, setP] = useState<Perm>({}), set = (k: string) => (v: string | boolean) => setO(x => ({ ...x, [k]: v })), bad = M.badBundle(o.bundle), ver = !/^\d+(\.\d+){0,2}$/.test(o.version);
  return <Two><Section><Label label="Название под значком"><Input maxLength={30} value={o.name} onChange={e => set('name')(e.target.value)} /></Label>
    <Label label="Идентификатор" hint={bad ? 'Нужны латинские буквы, цифры и хотя бы одна точка: com.ivan.notes' : 'Уникальный адрес приложения. Потом его лучше не менять.'}><Input autoCapitalize="none" spellCheck={false} aria-invalid={bad} value={o.bundle} onChange={e => set('bundle')(e.target.value.trim())} /></Label>
    <div className="grid grid-cols-2 gap-3"><Ios v={o.ios} set={set('ios')} /><Label label="Версия" hint={ver ? 'Например 1.0' : undefined}><Input inputMode="decimal" aria-invalid={ver} value={o.version} onChange={e => set('version')(e.target.value.trim())} /></Label></div>
    <div className="card px-4 py-2"><Toggle label="Работает и на iPad" on={o.ipad} set={set('ipad')} /><Toggle label="Есть своя иконка AppIcon" on={o.icon} set={set('icon')} /></div><h3 className="font-semibold mt-2">Что приложение попросит</h3><PermList p={p} set={setP} /></Section>
    {bad || ver ? <p className="text-warn">Исправьте отмеченное поле, и файл появится здесь.</p> : <Out text={M.projectYml({ ...o, perms: chosen(p) })} name="project.yml" title="project.yml" note="Положите файл в корень проекта, а код в папку App." />}</Two>;
}
export function PermsTool() {
  const [p, setP] = useState<Perm>({ camera: M.PERMS[0][3] }), l = chosen(p);
  return <><p className="text-dim max-w-[68ch]">Без такого текста приложение закроется, как только попросит доступ. Пишите честно, зачем он нужен: общие слова Apple не принимает.</p><Two><PermList p={p} set={setP} /><div className="grid gap-6">{l.length ? <><Out text={M.permPlist(l)} name="permissions.txt" title="Для Info.plist" /><Out text={M.permYml(l)} name="permissions.yml" title="Для project.yml" note="Вставьте в раздел settings." /></> : <p className="text-dim">Включите нужный доступ.</p>}</div></Two></>;
}
export function CodableTool() {
  const [src, setSrc] = useState(''), [root, setRoot] = useState('Response'); let out = '', err: unknown;
  if (src.trim()) { try { out = M.swiftModels(JSON.parse(src), root); } catch (e) { err = e instanceof SyntaxError ? new Error('Это не JSON. Проверьте его в инструменте «Ошибка в JSON».') : e; } }
  return <Two><Section><Text code rows={12} label="Ответ сервера" hint='{"id": 1, "user_name": "Аня"}' value={src} set={setSrc} /><Label label="Имя главной модели"><Input autoCapitalize="none" value={root} onChange={e => setRoot(e.target.value)} /></Label></Section>{err ? <Problem error={err} /> : out ? <Out text={out} name="Models.swift" note="Чем больше записей в примере, тем точнее модели. Поля, которых бывает нет, помечены знаком вопроса." /> : <p className="text-dim">Вставьте пример, и здесь появится код.</p>}</Two>;
}
const LOOKS = ['Как стандартные приложения Apple: системные цвета и шрифты', 'Спокойно и просторно: много воздуха, один акцентный цвет', 'Ярко и весело: крупные кнопки, живые цвета', 'Строго и по делу: таблицы, мелкие отступы'];
export function PromptTool() {
  const [o, setO] = useState({ name: '', idea: '', screens: '', look: LOOKS[0], ios: '17.0', data: 'device' }), set = (k: string) => (v: string) => setO(x => ({ ...x, [k]: v }));
  return <Two><Section><Label label="Название"><Input maxLength={30} value={o.name} onChange={e => set('name')(e.target.value)} placeholder="Можно не заполнять" /></Label><Text label="Что приложение делает" rows={4} hint="Записывает тренировки и показывает, сколько я занимался за месяц" value={o.idea} set={set('idea')} /><Text label="Какие нужны экраны" rows={4} hint={'Список тренировок\nНовая тренировка\nСтатистика'} value={o.screens} set={set('screens')} />
    <Label label="Как выглядит"><Select value={o.look} onChange={e => set('look')(e.target.value)}>{LOOKS.map(l => <option key={l}>{l}</option>)}</Select></Label><Label label="Данные"><Select value={o.data} onChange={e => set('data')(e.target.value)}><option value="device">Хранить на iPhone</option><option value="net">Загружать из интернета</option><option value="none">Не нужны</option></Select></Label><Ios v={o.ios} set={set('ios')} /></Section>
    {o.idea.trim() ? <Out text={M.appPrompt({ ...o, idea: o.idea.trim(), ios: o.ios.replace('.0', '') })} name="Задание.txt" title="Задание для ИИ" note="Отправьте его в ChatGPT или Claude. Ответ вставьте в студии на вкладке «ИИ» или пришлите боту." /> : <p className="text-dim">Опишите идею в одном-двух предложениях, и задание появится здесь.</p>}</Two>;
}
export function StoreTool() {
  const [v, setV] = useState<Record<string, string>>({}), list = M.checkStore(v);
  return <Two><Section>{M.STORE.map(([k, t, max]) => { const n = [...(v[k] || '')].length, over = n > max; return <Label key={k} label={t}>{max > 170 ? <textarea rows={5} className="field" value={v[k] || ''} onChange={e => setV({ ...v, [k]: e.target.value })} /> : <Input value={v[k] || ''} onChange={e => setV({ ...v, [k]: e.target.value })} />}<span className={cx('text-[13px] tabular-nums', over ? 'text-bad' : 'text-dim')}>{n} из {max}</span></Label>; })}</Section>{list.length ? <Checks list={list} /> : <p className="text-dim">Заполните поля. Текст никуда не отправляется.</p>}</Two>;
}
const readText = async (f: File) => { const b = new Uint8Array(await f.arrayBuffer()); return new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b); };
export function StringsTool() {
  const [a, setA] = useState(''), [b, setB] = useState(''), one = (label: string, v: string, set: (v: string) => void, hint: string) => <Section><Drop accept=".strings,.txt" max={5e6} title={`Выберите: ${label.toLowerCase()}`} hint="Localizable.strings" onFiles={async f => set(await readText(f[0]))} /><Text code rows={8} label={label} hint={hint} value={v} set={set} /></Section>;
  return <><Two>{one('Основной язык', a, setA, '"hello" = "Hello, %@";')}{one('Перевод', b, setB, '"hello" = "Привет, %@";')}</Two>{a.trim() && b.trim() && <div className="[&_p]:whitespace-pre-line"><Checks list={M.compareStrings(a, b)} /></div>}</>;
}
export function ScaleTool() {
  const [err, setErr] = useState<unknown>(), [done, setDone] = useState<{ name: string; w: number; h: number; soft: boolean }[]>([]), [w, setW] = useState(''), [busy, setBusy] = useState(false);
  const go = async (fs: File[]) => { setErr(undefined); setBusy(true); try {
    const files: { name: string; data: Blob | string }[] = [], list = [], used = new Set<string>();
    for (const f of fs.slice(0, 40)) {
      const bmp = await createImageBitmap(f).catch(() => { throw new Error(`«${f.name}» не открылась. Подойдут PNG, JPEG и WebP.`); }), pt = Math.round(+w || bmp.width / 3), k = bmp.height / bmp.width; let name = f.name.replace(/\.\w+$/, '').replace(/@\dx$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'image'; while (used.has(name)) name += '-2'; used.add(name);
      if (pt < 1 || pt > 1400) throw new Error('Ширина должна быть от 1 до 1400 точек.');
      const dir = `${name}.imageset/`, images = [];
      for (const s of [1, 2, 3]) { const c = document.createElement('canvas'); c.width = pt * s; c.height = Math.max(1, Math.round(pt * k * s)); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); const data = await new Promise<Blob>((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error('Не хватило памяти. Возьмите картинку поменьше.')), 'image/png')), filename = `${name}${s > 1 ? `@${s}x` : ''}.png`; files.push({ name: dir + filename, data }); images.push({ filename, idiom: 'universal', scale: `${s}x` }); }
      files.push({ name: dir + 'Contents.json', data: JSON.stringify({ images, info: { author: 'xcode', version: 1 } }, null, 2) }); list.push({ name, w: pt, h: Math.round(pt * k), soft: bmp.width < pt * 3 });
    }
    save(await makeZip(files), 'Картинки.zip'); setDone(list); } catch (e) { setErr(e); } setBusy(false); };
  return <div className="grid gap-5 max-w-2xl"><Label label="Ширина на экране, в точках" hint="Оставьте пустым, если картинка уже в самом большом размере @3x. Ширина экрана iPhone около 400 точек."><Input inputMode="numeric" value={w} onChange={e => setW(e.target.value.replace(/\D/g, ''))} placeholder="Сами рассчитаем" /></Label><Drop multiple accept=".png,.jpg,.jpeg,.webp" max={3e7} title={busy ? 'Готовим картинки' : 'Выберите картинки'} hint="До 40 штук. Архив скачается сам" onFiles={go} />{!!err && <Problem error={err} />}
    {!!done.length && <><div className="card rows">{done.map(d => <div key={d.name} className="px-4 py-3"><p className="font-medium break-words">{d.name}</p><p className={d.soft ? 'text-warn' : 'text-dim'}>{d.w} × {d.h} точек{d.soft && '. Картинка маленькая, на iPhone будет мутной'}</p></div>)}</div><p className="text-dim">Положите папки из архива в Assets.xcassets. В коде: <code className="code !p-1 !inline">Image("{done[0].name}")</code></p></>}</div>;
}
export function DiffTool() {
  const [a, setA] = useState(''), [b, setB] = useState(''), big = a.length + b.length > 6e5, d = a && b && !big ? diffLines(a, b) : null, n = (k: 'added' | 'removed') => d?.filter(x => x[k]).reduce((s, x) => s + (x.count ?? 0), 0) ?? 0;
  return <><Two><Text code rows={9} label="Было" value={a} set={setA} /><Text code rows={9} label="Стало" value={b} set={setB} /></Two>{big && <p className="text-warn">Текст слишком большой, сравните по частям.</p>}{d && <Section title={d.length === 1 && !d[0].added && !d[0].removed ? 'Тексты одинаковые' : `Добавлено строк: ${n('added')}, убрано: ${n('removed')}`}><pre className="code overflow-auto max-h-[70vh] !px-0">{d.map((x, i) => { const l = x.value.replace(/\n$/, '').split('\n'), show = !x.added && !x.removed && l.length > 8 ? [...l.slice(0, 3), `… ещё ${l.length - 6} без изменений`, ...l.slice(-3)] : l; return show.map((t, j) => <span key={`${i}-${j}`} className={cx('block px-3', x.added && 'bg-good/15', x.removed && 'bg-bad/15')}>{x.added ? '+ ' : x.removed ? '- ' : '  '}{t}</span>); })}</pre></Section>}</>;
}
