import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import '@fontsource-variable/inter';
import './globals.css';
import Shell from '@/components/shell';
import { MeBox } from '@/lib/me';
import { Skeleton, ToastBox } from '@/components/ui';
export const metadata: Metadata = { title: 'VibeMac: сборка и проверка приложений для iPhone', description: 'Соберите iOS-приложение без своего Mac, посмотрите его на iPhone, проверьте IPA и подготовьте скриншоты.', icons: '/icon.svg' };
export const viewport: Viewport = { themeColor: '#080909', viewportFit: 'cover' };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body><MeBox><ToastBox><Shell><Suspense fallback={<div className="p-4 md:p-6"><Skeleton n={4} h={64} /></div>}>{children}</Suspense></Shell></ToastBox></MeBox></body></html>;
}
