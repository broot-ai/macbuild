import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import '@fontsource-variable/onest';
import '@fontsource-variable/sofia-sans-extra-condensed';
import './globals.css';
import Shell from '@/components/shell';
import { MeBox } from '@/lib/me';
import { Skeleton, ToastBox } from '@/components/ui';
export const metadata: Metadata = { title: 'Coder Verifure: сборка и проверка приложений для iPhone', description: 'Соберите iOS-приложение без своего Mac, посмотрите его на iPhone, проверьте IPA и подготовьте скриншоты.', icons: { icon: '/logo-32.png', apple: '/logo-180.png' }, appleWebApp: { title: 'Coder Verifure', statusBarStyle: 'black-translucent' } };
export const viewport: Viewport = { themeColor: '#0a0a0c', viewportFit: 'cover' };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru" suppressHydrationWarning><head><link rel="preload" as="image" href="/hero.webp" /><script dangerouslySetInnerHTML={{ __html: "try{if(/CoderVerifureApp/.test(navigator.userAgent))document.documentElement.classList.add('app','seen');if(sessionStorage.getItem('seen'))document.documentElement.classList.add('seen');sessionStorage.setItem('seen','1')}catch(e){}" }} /></head><body><div className="splash" aria-hidden><img className="photo" src="/hero.webp" alt="" /><div className="shade" /><p className="show absolute inset-x-4 bottom-[max(28px,env(safe-area-inset-bottom))] md:inset-x-10 text-[clamp(72px,27vw,210px)]">Coder<br />Verifure</p></div><MeBox><ToastBox><Shell><Suspense fallback={<div className="p-4 md:p-6"><Skeleton n={4} h={64} /></div>}>{children}</Suspense></Shell></ToastBox></MeBox></body></html>;
}
