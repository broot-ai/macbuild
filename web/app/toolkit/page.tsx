'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { GROUPS, TOOLS } from '@/lib/tools';
import { VIEW } from '@/components/tools';
import { LinkBtn, Page, Section } from '@/components/ui';
export default function Toolkit() {
  const id = useSearchParams().get('tool') ?? '', t = TOOLS.find(x => x.id === id), V = t && VIEW[t.id];
  if (t && V) return <div className="grid gap-3"><div><LinkBtn kind="ghost" className="-ml-3.5" icon={ArrowLeft} href="/toolkit/">Все инструменты</LinkBtn></div><Page key={id} title={t.name} text={t.text}><V /></Page></div>;
  return <Page title="Инструменты" text="Для отдельных задач, когда запуск проекта не нужен. Файлы разбираются в браузере и никуда не отправляются.">{GROUPS.map(([g, list]) => <Section key={g} title={g}><div className="card rows">{list.map(({ id, name, text, icon: I }) => <Link key={id} href={`/toolkit/?tool=${id}`} className="flex gap-3 px-4 py-3 hover:bg-card2 transition-colors"><I size={18} className="text-lime shrink-0 mt-0.5" /><span><span className="block font-medium">{name}</span><span className="block text-dim">{text}</span></span></Link>)}</div></Section>)}</Page>;
}
