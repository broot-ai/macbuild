'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Download, HardDrive, Trash2 } from 'lucide-react';
import { api, ago, artifact, downloadIpa, save, size } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Btn, Empty, Modal, Page, Problem, Skeleton, Tabs, useLoad, useToast } from '@/components/ui';
import { NeedLogin } from '@/components/project';
type F = { id: number; repo: string; kind: 'ipa' | 'screens'; size: number; created: number; expires: number; build: string; name: string };
export default function Storage() {
  const me = useMe(), on = !!me?.user, toast = useToast(), { data, error, reload } = useLoad(() => on ? api<F[]>('/storage') : Promise.resolve(undefined), [on]), [tab, setTab] = useState<'all' | 'ipa' | 'screens'>('all'), [busy, setBusy] = useState(0), [del, setDel] = useState<F>();
  const act = async (f: F, fn: () => Promise<unknown>) => { setBusy(f.id); try { await fn(); } catch (e) { toast((e as Error).message, true); } setBusy(0); };
  if (!me) return <Skeleton />;
  if (!on) return <Page title="Storage"><NeedLogin what="Здесь лежат файлы ваших сборок." /></Page>;
  const list = data?.filter(f => tab === 'all' || f.kind === tab), total = data?.reduce((a, f) => a + f.size, 0) ?? 0;
  const get = (f: F) => act(f, async () => { if (f.kind === 'ipa') return downloadIpa(f.build, f.name); const { makeZip } = await import('@/lib/zip'), z = await artifact(f.build, 'screens'); save(await makeZip(await Promise.all(z.map(async e => ({ name: e.name, data: await e.data() })))), `${f.name} экран.zip`); });
  return <Page title="Storage" text="Файлы хранятся на GitHub в ваших репозиториях и удаляются через 14 дней. Копий у нас нет.">
    {error ? <Problem error={error} retry={reload} /> : !list ? <Skeleton n={4} /> : !data!.length ? <Empty icon={HardDrive} title="Файлов пока нет" text="После удачной сборки здесь появятся IPA, скриншоты и видео." /> : <><p>Занято <b className="font-semibold">{size(total)}</b> <span className="text-dim">в {data!.length} файлах. Для закрытых репозиториев бесплатный аккаунт GitHub даёт 500 МБ.</span></p>
      <Tabs value={tab} set={setTab} items={[['all', 'Все'], ['ipa', 'IPA'], ['screens', 'Скриншоты и видео']]} />
      <div className="card rows">{list.map(f => <div key={f.id} className="flex items-center gap-2 px-4 py-3"><Link href={`/builds/?id=${f.build}`} className="min-w-0 flex-1"><span className="block font-medium truncate">{f.name}{f.kind === 'ipa' ? '.ipa' : ', экран'}</span><span className="block text-dim text-[13px]">{size(f.size)}, {ago(f.created)}, ещё {Math.max(0, Math.ceil((f.expires - Date.now()) / 864e5))} дн.</span></Link><Btn kind="ghost" aria-label="Скачать" icon={Download} busy={busy === f.id} onClick={() => get(f)} /><Btn kind="ghost" aria-label="Удалить" icon={Trash2} onClick={() => setDel(f)} /></div>)}{!list.length && <p className="p-4 text-dim">Таких файлов нет.</p>}</div></>}
    {del && <Modal title="Удалить файл?" close={() => setDel(undefined)}><p className="text-dim">{del.name}, {size(del.size)}. Файл исчезнет с GitHub, вернуть его нельзя.</p><Btn kind="danger" busy={busy === del.id} onClick={() => act(del, async () => { await api('/storage/delete', { id: del.id, build: del.build }); setDel(undefined); toast('Файл удалён'); reload(); })}>Удалить файл</Btn></Modal>}</Page>;
}
