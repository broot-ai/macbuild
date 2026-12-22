import Link from 'next/link';
import { ago, MODE, type Build } from '@/lib/api';
import { Badge } from './ui';
export const BuildRows = ({ list }: { list: Build[] }) => <div className="card rows">{list.map(b => <Link key={b.id} href={`/builds/?id=${b.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-card2 transition-colors"><span className="min-w-0 flex-1"><span className="block font-medium truncate">{b.name}</span><span className="block text-dim text-[13px] truncate">{MODE[b.mode]}{b.scheme ? `, ${b.scheme}` : ''}, {ago(b.created)}</span></span><Badge status={b.status} /></Link>)}</div>;
