'use client';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from './ui';
const W = 536, H = 1102, INNER = 300;
/**
 * iPhone, который сам подбирает размер: целиком помещается в отведённое место по ширине и высоте.
 * Содержимое экрана рисуется в постоянной ширине 300 и масштабируется вместе с рамкой, поэтому ничего не обрезается.
 * full — пропорции экрана (ширина / высота): рамка исчезает, экран занимает всё окно, а содержимое остаётся тем же.
 */
export function Phone({ children, className, max = 400, full = 0 }: { children: ReactNode; className?: string; max?: number; full?: number }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(0), [all, setAll] = useState([0, 0]);
  useLayoutEffect(() => {
    const el = box.current!, fit = () => { const h = el.clientHeight; if (full) { const c = el.clientWidth, k = full / (c / h); setAll(Math.abs(k - 1) < 0.02 ? [c, h] : k > 1 ? [c, c / full] : [h * full, h]); return; } setW(Math.floor(Math.min(max, el.clientWidth, h > 40 ? h * W / H : Infinity))); };
    fit(); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect();
  }, [max, full]);
  const inner = full ? all[0] : w * 0.914, ih = full ? all[1] : w * H / W * 0.966;
  return <div ref={box} className={cx('grid place-items-center min-w-0 min-h-0', full ? 'fixed inset-0 z-[60] bg-black' : className)}>{inner > 0 && <div className="relative" style={full ? { width: inner, height: ih } : { width: w, height: w * H / W }}>
    <div className="absolute overflow-hidden bg-black" style={full ? { inset: 0 } : { left: '4.3%', top: '1.7%', width: '91.4%', height: '96.6%', borderRadius: w * 0.126 }}><div style={{ width: INNER, height: ih / (inner / INNER), transform: `scale(${inner / INNER})`, transformOrigin: '0 0' }}>{children}</div></div>
    {!full && <img src="/iphone.png" alt="" draggable={false} className="absolute inset-0 size-full pointer-events-none select-none" />}</div>}</div>;
}
