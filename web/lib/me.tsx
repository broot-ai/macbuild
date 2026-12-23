'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
export type Me = { ready: boolean; user: { login: string; avatar: string; admin: boolean } | null; install?: string; tg?: { bot: string | null; on: boolean; must?: boolean } };
const Ctx = createContext<{ me: Me | null; reload: () => void }>({ me: null, reload: () => {} });
export const useMe = () => useContext(Ctx).me;
export const useReload = () => useContext(Ctx).reload;

// ---------- Mini App ----------
const KEY = 'tg-data';
const post = (name: string) => { try { (window as any).TelegramWebviewProxy.postEvent(name, '{}'); } catch {} };
/** Telegram кладёт данные о человеке в адрес страницы. Прячем их в память вкладки и убираем из адреса */
function takeTelegram() {
  try {
    if (!(window as any).TelegramWebviewProxy) return;
    const all = new URLSearchParams(location.hash.slice(1)).getAll('tgWebAppData');
    if (all.length) history.replaceState(null, '', location.pathname + location.search);
    // Две копии бывают только в подделанной ссылке
    if (all.length === 1) sessionStorage.setItem(KEY, all[0]);
    post('web_app_ready'); post('web_app_expand');
  } catch {}
}
export function insideTelegram(): { data: string; name: string } | null {
  try {
    if (!(window as any).TelegramWebviewProxy) return null;
    const data = sessionStorage.getItem(KEY); if (!data) return null;
    const u = JSON.parse(new URLSearchParams(data).get('user') || '{}'); return { data, name: u.username ? `@${u.username}` : u.first_name || 'этот Telegram' };
  } catch { return null; }
}
const same = (a: Me | null, b: Me) => JSON.stringify(a) === JSON.stringify(b);
export function MeBox({ children }: { children: ReactNode }) {
  const [me, set] = useState<Me | null>(null), put = useCallback((m: Me) => set(o => same(o, m) ? o : m), []);
  const reload = useCallback(() => { api<Me>('/me').then(put, () => {}); }, [put]);
  useEffect(() => {
    takeTelegram();
    api<Me>('/me').then(async m => {
      const tg = !m.user && insideTelegram();
      // Этот Telegram уже привязан: входим без GitHub. Не привязан: останется кнопка входа
      if (tg && await api('/telegram/enter', { data: tg.data }).then(() => true, () => false)) m = await api<Me>('/me').catch(() => m);
      put(m);
    }, () => put({ ready: true, user: null }));
  }, [put]);
  return <Ctx.Provider value={{ me, reload }}>{children}</Ctx.Provider>;
}
