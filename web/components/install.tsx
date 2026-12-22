'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Smartphone } from 'lucide-react';
import { api, downloadIpa } from '@/lib/api';
import { Btn, Copy, Modal, Problem, useToast } from './ui';
type Way = 'solo' | 'alt' | 'side' | 'cable';
const SIBOOT = 'curl -fsSL https://raw.githubusercontent.com/FrizzleM/siboot/main/ashell/install.sh | sh';
const A = ({ href, children }: { href: string; children: React.ReactNode }) => <a className="underline underline-offset-2" href={href} target="_blank" rel="noopener">{children}</a>;
const Steps = ({ children }: { children: React.ReactNode }) => <ol className="grid gap-3 list-decimal pl-5 marker:text-dim">{children}</ol>;
const WG = 'https://apps.apple.com/app/id1441195209';
export function Install({ id, name, close }: { id: string; name: string; close: () => void }) {
  const toast = useToast(), [way, setWay] = useState<Way | ''>(''), [link, setLink] = useState(''), [error, setError] = useState<unknown>(), [busy, setBusy] = useState(false), [dev, setDev] = useState({ phone: true, ios: 0 }), made = useRef(0);
  const make = () => { setError(undefined); made.current = Date.now(); api<{ url: string }>(`/builds/${id}/link`, {}).then(r => setLink(r.url), e => { made.current = 0; setError(e); }); };
  // Ссылка живёт 20 минут. Когда человек возвращается из другого приложения, старую меняем на новую
  useEffect(() => {
    const phone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), ios = phone ? +(/Version\/(\d+)/.exec(navigator.userAgent)?.[1] || 0) : 0;
    let saved = ''; try { saved = localStorage.getItem('install-way') || ''; } catch {}
    setDev({ phone, ios }); setWay(['solo', 'alt', 'side', 'cable'].includes(saved) ? saved as Way : ios >= 27 ? 'solo' : 'alt'); make();
    const fresh = () => { if (!document.hidden && Date.now() - made.current > 10 * 6e4) make(); }, t = setInterval(fresh, 6e4);
    document.addEventListener('visibilitychange', fresh); return () => { clearInterval(t); document.removeEventListener('visibilitychange', fresh); };
  }, [id]); // eslint-disable-line
  const pick = (w: Way) => { const next = way === w ? '' : w; setWay(next); try { if (next) localStorage.setItem('install-way', next); } catch {} };
  const go = (scheme: string, app: string) => error ? <Problem error={error} retry={make} /> : !dev.phone ? <p className="text-warn">Откройте эту страницу на iPhone: кнопка установки работает там.</p> : <div className="grid gap-2">
    <a href={link ? `${scheme}://install?url=${encodeURIComponent(link)}` : undefined} aria-disabled={!link} className="inline-flex items-center justify-center gap-2 rounded-lg min-h-12 px-4 font-semibold bg-lime text-[#10160a] aria-disabled:opacity-50"><Smartphone size={18} />{link ? `Установить через ${app}` : 'Готовим ссылку…'}</a>
    <p className="text-dim text-[13px]">Safari пишет «адрес недействителен»? Значит, {app} ещё не установлен на этом iPhone.</p></div>;
  const ways: [Way, string, string, React.ReactNode][] = [
    ['solo', 'Без компьютера', dev.ios && dev.ios < 27 ? `Нужна iOS 27, у вас ${dev.ios}` : 'Нужна iOS 27 и Wi-Fi', <>
      <p>Приложение подпишет и поставит siboot, бесплатная программа с открытым кодом. Она работает прямо на iPhone.</p>
      <Steps>
        <li>Поставьте из App Store <A href="https://apps.apple.com/app/id1543537943">a-Shell mini</A> и <A href={WG}>WireGuard</A>. В российском App Store a-Shell нет: возьмите способ с AltStore.</li>
        <li>Вставьте команду в a-Shell mini и нажмите ввод. Откроется siboot.<div className="mt-2"><Copy text={SIBOOT} label="Скопировать команду" /></div></li>
        <li>Если вверху написано Loopback off, нажмите Set up Loopback: siboot даст файл для WireGuard. Включите его там и вернитесь.</li>
        <li>Скачайте приложение в Safari. Оно появится в «Файлах», в папке «Загрузки».<div className="mt-2">{error ? <Problem error={error} retry={make} /> : <a href={link || undefined} download="app.ipa" aria-disabled={!link} className="inline-flex items-center justify-center gap-2 rounded-lg min-h-11 px-4 font-semibold bg-lime text-[#10160a] aria-disabled:opacity-50"><Download size={16} />{link ? 'Скачать IPA' : 'Готовим файл…'}</a>}</div></li>
        <li>В siboot на вкладке Install выберите Custom .ipa, нажмите Choose an IPA, укажите скачанный файл app.ipa и нажмите Install.</li>
        <li>В первый раз нажмите Start pairing. Потом в Настройках откройте «Конфиденциальность и безопасность», «Режим разработчика» и внизу выберите Pair with siboot.</li>
        <li>После установки откройте Настройки, «Основные», «VPN и управление устройством» и доверьтесь своему Apple ID.</li>
      </Steps></>],
    ['alt', 'AltStore', 'Mac или Windows в той же сети, без VPN', <>
      <p>Настраиваете один раз, дальше ставите приложения кнопкой на этой странице.</p>
      <Steps>
        <li>Скачайте AltServer с <A href="https://altstore.io">altstore.io</A> на Mac или Windows и запустите. Нужна версия 1.8.6 или новее.</li>
        <li>Подключите iPhone кабелем и выберите в меню AltServer пункт Install AltStore.</li>
        <li>На iPhone доверьтесь своему Apple ID: Настройки, «Основные», «VPN и управление устройством». Включите режим разработчика в разделе «Конфиденциальность и безопасность».</li>
        <li>Оставьте AltServer включённым, а iPhone в той же сети Wi-Fi, и нажмите кнопку.</li>
      </Steps>{go('altstore', 'AltStore')}</>],
    ['side', 'SideStore', 'Компьютер один раз, дальше WireGuard', <>
      <p>LocalDevVPN удалили из App Store. Его заменяет бесплатный WireGuard, но пока он срабатывает не у всех.</p>
      <Steps>
        <li>На компьютере поставьте SideStore 0.7.0 или новее через <A href="https://iloader.app">iloader</A>.</li>
        <li>Установите <A href={WG}>WireGuard</A> на iPhone.</li>
        <li>В SideStore откройте Settings, User Customizations, нажмите Export WireGuard Config и откройте файл в WireGuard.</li>
        <li>Там же включите EMProxy (WireGuard) Server и перезапустите SideStore.</li>
        <li>В Settings, Developer Options нажмите Start EMProxy. Включите туннель в WireGuard, подключитесь к Wi-Fi и нажмите кнопку.</li>
      </Steps>{go('sidestore', 'SideStore')}</>],
    ['cable', 'Кабелем', 'Mac или Windows и Sideloadly', <>
      <Steps><li>Скачайте IPA на компьютер.</li><li>Подключите iPhone кабелем и откройте <A href="https://sideloadly.io">Sideloadly</A>.</li><li>Перетащите в него IPA, введите свой Apple ID и нажмите Start.</li></Steps>
      <Btn kind="main" icon={Download} busy={busy} onClick={async () => { setBusy(true); try { await downloadIpa(id, name); } catch (e) { toast((e as Error).message, true); } setBusy(false); }}>Скачать IPA</Btn></>],
  ];
  return <Modal title={`Установить «${name}» на iPhone`} close={close}><p className="text-dim">Выберите способ. Все бесплатные.</p>
    <div className="grid gap-2">{ways.map(([w, title, need, body]) => <section key={w} className={`rounded-lg border min-w-0 ${way === w ? 'border-lime/60' : 'border-line2'}`}>
      <button type="button" aria-expanded={way === w} onClick={() => pick(w)} className="w-full flex items-center gap-3 p-3.5 text-left"><span className="grid grow min-w-0"><span className="font-semibold">{title}</span><span className="text-dim text-[13px]">{need}</span></span><ChevronDown size={18} className={`shrink-0 text-dim transition-transform ${way === w ? 'rotate-180' : ''}`} /></button>
      {way === w && <div className="grid gap-4 px-3.5 pb-4">{body}</div>}</section>)}</div>
    <p className="text-dim text-[13px]">С бесплатным Apple ID приложение работает 7 дней, потом его надо обновить. Одновременно можно держать 3 таких приложения, считая AltStore или SideStore. Лучше завести для установки отдельный Apple ID. Вы вводите его в этих программах, VibeMac его не видит.</p></Modal>;
}
