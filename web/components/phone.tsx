import type { ReactNode } from 'react';
import { cx } from './ui';
/** Рамка iPhone. Экран лежит под картинкой рамки, размеры взяты из неё: 536×1102, экран 488×1062. */
export const Phone = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx('relative aspect-[536/1102] @container', className)}>
    <div className="absolute overflow-hidden bg-black" style={{ left: '4.3%', top: '1.7%', width: '91.4%', height: '96.6%', borderRadius: '12.6cqw' }}>{children}</div>
    <img src="/iphone.png" alt="" draggable={false} className="absolute inset-0 size-full pointer-events-none select-none" /></div>);
