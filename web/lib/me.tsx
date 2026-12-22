'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
export type Me = { ready: boolean; user: { login: string; avatar: string; admin: boolean } | null; install?: string; tg?: { bot: string | null; on: boolean } };
const Ctx = createContext<Me | null>(null);
export const useMe = () => useContext(Ctx);
export function MeBox({ children }: { children: ReactNode }) {
  const [me, set] = useState<Me | null>(null);
  useEffect(() => { api<Me>('/me').then(set, () => set({ ready: true, user: null })); }, []);
  return <Ctx.Provider value={me}>{children}</Ctx.Provider>;
}
