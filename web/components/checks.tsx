import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { Check } from '@/lib/privacy';
import { cx } from './ui';
const ICON = { pass: [CheckCircle2, 'text-good'], warn: [AlertTriangle, 'text-warn'], fail: [XCircle, 'text-bad'] } as const, LEVEL = { fail: 'Failed', warn: 'Warning', pass: 'Passed' } as const;
export const Checks = ({ list }: { list: Check[] }) => <div className="card rows">{[...list].sort((a, b) => 'fwp'.indexOf(a.level[0]) - 'fwp'.indexOf(b.level[0])).map((c, i) => { const [I, color] = ICON[c.level]; return <div key={i} className="flex gap-3 px-4 py-3"><I size={17} className={cx('shrink-0 mt-0.5', color)} aria-label={LEVEL[c.level]} /><div className="min-w-0"><p className="font-medium">{c.title}</p><p className="text-dim break-words">{c.text}</p>{c.fix && <p className="mt-1">{c.fix}</p>}</div></div>; })}</div>;
