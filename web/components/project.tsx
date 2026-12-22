'use client';
import { useState } from 'react';
import { api, type Project, type Sim } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Btn, Input, Label, LinkBtn, Modal, Problem, Select, Skeleton, Toggle, cx, useLoad, useToast } from './ui';
import { ZipBox } from './zip';

export const DEVICES = ['iPhone 17 Pro', 'iPhone 17 Pro Max', 'iPhone 17', 'iPhone Air'];
export function SimFields({ sim, set }: { sim: Sim; set: (s: Sim) => void }) {
  const up = (k: keyof Sim) => (e: { target: { value: string } }) => set({ ...sim, [k]: e.target.value });
  return <div className="grid gap-4 sm:grid-cols-2">
    <div className="sm:col-span-2"><Toggle label="Только IPA, без снимков экрана: быстрее" on={!!sim.fast} set={v => set({ ...sim, fast: v })} /></div>
    <Label label="Модель iPhone" hint="Если такой модели на Mac не окажется, возьмём ближайшую"><Select value={sim.device ?? ''} onChange={up('device')}><option value="">Самая новая</option>{DEVICES.map(d => <option key={d}>{d}</option>)}</Select></Label>
    <Label label="Сеть в строке статуса"><Select value={sim.net ?? 'wifi'} onChange={up('net')}><option value="wifi">Wi-Fi</option><option value="4g">4G</option><option value="5g">5G</option></Select></Label>
    <Label label="Время"><Input value={sim.time ?? ''} onChange={up('time')} placeholder="9:41" inputMode="numeric" /></Label>
    <Label label="Заряд, %"><Input value={sim.battery ?? ''} onChange={up('battery')} placeholder="100" inputMode="numeric" /></Label>
    <Label label="Геолокация" hint="Широта и долгота через запятую"><Input value={sim.place ?? ''} onChange={up('place')} placeholder="55.75,37.61" /></Label>
    <div className="grid content-start"><Toggle label="Тёмная тема" on={!!sim.dark} set={v => set({ ...sim, dark: v })} /><Toggle label="Крупный текст" on={!!sim.bigText} set={v => set({ ...sim, bigText: v })} /></div></div>;
}
type Form = { repo: string; name: string; mode: string; url: string; root: string; bundle: string; scheme: string; configuration: string };
export function ProjectForm({ project, close, done }: { project?: Project; close: () => void; done: (id: string) => void }) {
  const me = useMe(), toast = useToast(), repos = useLoad(() => api<{ full: string; private: boolean }[]>('/repos'), []);
  const [f, setF] = useState<Form>(project ?? { repo: '', name: '', mode: 'xcode', url: '', root: '', bundle: '', scheme: '', configuration: 'Release' }), [note, setNote] = useState(''), [empty, setEmpty] = useState(false), [zip, setZip] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<unknown>();
  const up = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const choose = async (repo: string) => {
    setF(x => ({ ...x, repo, name: x.name || repo.split('/')[1] || '' })); if (!repo) return;
    setEmpty(false); setZip(false); setNote('Смотрим, что внутри…');
    try { const d = await api(`/detect?repo=${encodeURIComponent(repo)}`); setNote(d.note); setEmpty(!!d.empty); if (d.mode) setF(x => ({ ...x, mode: d.mode, root: d.root })); } catch (e) { setNote((e as Error).message); }
  };
  return <Modal title={project ? 'Настройки проекта' : 'Новый проект'} close={close}>{repos.error ? <Problem error={repos.error} retry={repos.reload} /> : !repos.data ? <Skeleton /> : !repos.data.length ? <><p className="text-dim">Сначала откройте сервису доступ хотя бы к одному репозиторию. Остальные он не увидит.</p><LinkBtn href={me?.install ?? '/login'} kind="main">Подключить репозиторий</LinkBtn><LinkBtn href="/guide/?t=repo">Репозитория ещё нет</LinkBtn></> :
    <form className="grid gap-4" onSubmit={async e => { e.preventDefault(); setBusy(true); setError(undefined); try { if (empty) await api('/starter', { repo: f.repo, name: f.name }); const r = await api('/projects', { ...f, ...(empty ? { mode: 'xcode', root: '', scheme: '' } : {}), sim: project?.sim ?? {}, flow: project?.flow, id: project?.id, archived: project?.archived }); toast(project ? 'Сохранено' : 'Проект создан'); done(r.id); } catch (x) { setError(x); } setBusy(false); }}>
      <Label label="Репозиторий" hint={note || undefined}><Select required value={f.repo} onChange={e => choose(e.target.value)}><option value="">Выберите</option>{repos.data.map(r => <option key={r.full} value={r.full}>{r.full}{r.private ? ' (закрытый)' : ''}</option>)}{project && !repos.data.some(r => r.full === project.repo) && <option>{project.repo}</option>}</Select></Label>
      {!project && me?.install && <a className="text-dim underline text-[13px] -mt-2" href={me.install}>Нет нужного? Откройте к нему доступ на GitHub</a>}{!project && !f.repo && <p className="text-dim text-[13px] -mt-2">Ещё нет кода? <a className="underline" href="https://github.com/new" target="_blank" rel="noopener">Создайте пустой репозиторий</a>, а стартовое приложение добавим мы. <a className="underline" href="/guide/?t=repo" target="_blank">Как это сделать</a></p>}
      <Label label="Название"><Input required maxLength={30} value={f.name} onChange={up('name')} /></Label>
      {empty ? <div className="grid gap-3"><div role="radiogroup" aria-label="С чего начать" className="grid gap-2 sm:grid-cols-2">{([[false, 'Чистое приложение', 'Добавим рабочий проект с одним экраном'], [true, 'У меня есть ZIP', 'Распакуем и разложим по папкам']] as const).map(([v, t, d]) => <button key={t} type="button" role="radio" aria-checked={zip === v} onClick={() => setZip(v)} className={cx('card bg-bg2 p-4 text-left', zip === v && '!border-lime')}><span className="block font-semibold">{t}</span><span className="block text-dim text-[14px]">{d}</span></button>)}</div>{zip && <ZipBox repo={f.repo} known={[]} done={async () => { setZip(false); await choose(f.repo); toast('Код загружен. Проверьте настройки и откройте студию.'); }} />}</div> : <>
      <Label label="Что собираем"><Select value={f.mode} onChange={up('mode')}><option value="xcode">Приложение на Swift</option><option value="repo">Сайт из репозитория</option><option value="url">Сайт по адресу</option></Select></Label>
      {f.mode === 'url' ? <Label label="Адрес сайта"><Input required type="url" value={f.url} onChange={up('url')} placeholder="https://" /></Label> : <Label label="Папка проекта" hint="Пусто, если проект лежит в корне"><Input value={f.root === '.' ? '' : f.root} onChange={up('root')} autoCapitalize="none" /></Label>}
      {f.mode === 'xcode' ? <div className="grid sm:grid-cols-2 gap-4"><Label label="Схема" hint="Пусто: выберем сами"><Input value={f.scheme} onChange={up('scheme')} /></Label><Label label="Конфигурация"><Select value={f.configuration} onChange={up('configuration')}><option>Release</option><option>Debug</option></Select></Label></div>
        : <Label label="Bundle ID" hint="Имя приложения для Apple. Можно оставить пустым"><Input value={f.bundle} onChange={up('bundle')} placeholder="com.ivan.shop" autoCapitalize="none" /></Label>}
      </>}
      <p className="text-dim text-[13px]">При первом запуске добавим в основную ветку один файл: .github/workflows/vibemac.yml</p>
      {!!error && <Problem error={error} />}{!(empty && zip) && <Btn type="submit" kind="main" busy={busy}>{project ? 'Сохранить' : empty ? 'Создать приложение' : 'Открыть в студии'}</Btn>}</form>}</Modal>;
}
export function NeedLogin({ what }: { what: string }) {
  const me = useMe();
  return <div className="card p-6 grid gap-3 justify-items-start"><h2>{me?.ready ? 'Нужен вход через GitHub' : 'Сервис ещё не запущен'}</h2><p className="text-dim max-w-[60ch]">{me?.ready ? what : 'Владельцу осталось один раз создать вход через GitHub.'}</p><LinkBtn href={me?.ready ? '/login' : '/setup'} kind="main">{me?.ready ? 'Войти через GitHub' : 'Запустить сервис'}</LinkBtn></div>;
}
