'use client';
import { useState } from 'react';
import { Download } from 'lucide-react';
import { loadShots, save } from '@/lib/api';
import { Btn, LinkBtn, Pic, Problem, Skeleton, useLoad, useUrl, cx } from './ui';
export const Frame = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cx('rounded-[42px] border-[9px] border-[#1d211e] bg-black overflow-hidden shadow-[0_0_0_1px_var(--color-line2)] aspect-[402/874] w-full', className)}>{children}</div>;
export function Shots({ id }: { id: string }) {
  const { data, error, reload } = useLoad(() => loadShots(id), [id]), [at, setAt] = useState(0), video = useUrl(data?.video);
  if (error) return <Problem error={error} retry={reload} />;
  if (!data) return <Skeleton n={1} h={420} />;
  const items = [...(data.video ? ['video'] : []), ...data.images.map(i => i.name)], cur = items[Math.min(at, items.length - 1)], img = data.images.find(i => i.name === cur);
  if (!items.length) return <p className="text-dim">Скриншотов нет: симулятор не запустился. На IPA это не влияет.</p>;
  return <div className="grid gap-6 sm:grid-cols-[minmax(0,280px)_1fr] items-start"><Frame className="max-w-[280px] mx-auto">{cur === 'video' ? <video src={video} controls playsInline muted autoPlay className="size-full object-contain" /> : img && <Pic blob={img.blob} alt="Экран приложения" className="size-full object-contain" />}</Frame>
    <div className="grid gap-4 content-start min-w-0">{data.info && <p className="text-dim">{data.info.device}, iOS {data.info.ios}{!data.info.matched && `. Модели ${data.info.asked} на этом Mac не было`}</p>}
      {data.info?.crashed && <div role="alert" className="card border-[#5a2c30] p-4"><p className="text-bad font-medium">Приложение закрылось само</p><p className="text-dim">{data.crash ? 'Скачайте отчёт и откройте его в Crash Log Analyzer.' : 'Проверьте запуск на своём iPhone.'}</p>{data.crash && <div className="flex flex-wrap gap-2 mt-3"><Btn onClick={() => save(data.crash!, 'crash.ips')}>Скачать отчёт</Btn><LinkBtn href="/toolkit/?tool=crash">Открыть анализатор</LinkBtn></div>}</div>}
      <div className="flex gap-2 flex-wrap">{items.map((n, i) => <button key={n} onClick={() => setAt(i)} aria-pressed={n === cur} className={cx('h-28 w-[52px] rounded-lg overflow-hidden border grid place-items-center text-[12px] text-dim bg-bg2', n === cur ? 'border-lime' : 'border-line2')}>{n === 'video' ? 'Видео' : <Pic blob={data.images.find(x => x.name === n)!.blob} alt={`Скриншот ${i}`} className="size-full object-cover" />}</button>)}</div>
      <div className="flex flex-wrap gap-2"><Btn icon={Download} onClick={() => cur === 'video' ? save(data.video!, 'video.mp4') : save(img!.blob, img!.name)}>{cur === 'video' ? 'Скачать видео' : 'Скачать скриншот'}</Btn><LinkBtn href={`/screenshots/?build=${id}`}>Оформить для App Store</LinkBtn></div></div></div>;
}
