'use client';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from './ui';
const W = 536, H = 1102, INNER = 300;
/**
 * iPhone, который сам подбирает размер: целиком помещается в отведённое место по ширине и высоте.
 * Содержимое экрана рисуется в постоянной ширине 300 и масштабируется вместе с рамкой, поэтому ничего не обрезается.
 */
export function Phone({ children, className, max = 400 }: { children: ReactNode; className?: string; max?: number }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!, fit = () => { const h = el.clientHeight; setW(Math.floor(Math.min(max, el.clientWidth, h > 40 ? h * W / H : Infinity))); };
    fit(); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect();
  }, [max]);
  const inner = w * 0.914;
  return <div ref={box} className={cx('grid place-items-center min-w-0 min-h-0', className)}>{w > 0 && <div className="relative" style={{ width: w, height: w * H / W }}>
    <div className="absolute overflow-hidden bg-black" style={{ left: '4.3%', top: '1.7%', width: '91.4%', height: '96.6%', borderRadius: w * 0.126 }}><div style={{ width: INNER, height: (w * H / W * 0.966) / (inner / INNER), transform: `scale(${inner / INNER})`, transformOrigin: '0 0' }}>{children}</div></div>
    <img src="/iphone.png" alt="" draggable={false} className="absolute inset-0 size-full pointer-events-none select-none" /></div>}</div>;
}
