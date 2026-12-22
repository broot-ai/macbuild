'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { TOOLS } from '@/lib/tools';
import { VIEW } from '@/components/tools';
import { LinkBtn, Page } from '@/components/ui';
export default function Toolkit() {
  const id = useSearchParams().get('tool') ?? '', t = TOOLS.find(x => x.id === id), V = t && VIEW[t.id];
  if (t && V) return <div className="grid gap-3"><div><LinkBtn kind="ghost" className="-ml-3.5" icon={ArrowLeft} href="/toolkit/">Все инструменты</LinkBtn></div><Page key={id} title={t.name} text={t.text}><V /></Page></div>;
  return <Page title="Developer Toolkit" text="Файлы разбираются в браузере и никуда не отправляются."><div className="card grid sm:grid-cols-2 overflow-hidden">{TOOLS.map(({ id, name, text, icon: I }) => <Link key={id} href={`/toolkit/?tool=${id}`} className="flex gap-3 px-4 py-4 border-b border-line hover:bg-card2 transition-colors sm:odd:border-r"><I size={19} className="text-lime shrink-0 mt-0.5" /><span><span className="block font-medium">{name}</span><span className="block text-dim">{text}</span></span></Link>)}</div></Page>;
}
