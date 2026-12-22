import { MonitorOff } from 'lucide-react';
import { LinkBtn, Page, Section } from '@/components/ui';
export default function Mac() {
  return <Page title="Virtual Mac" text="Рабочий стол настоящего Mac в браузере: Xcode, Finder, Terminal.">
    <div className="card bg-bg2 min-h-[300px] grid place-items-center p-6 text-center"><div className="grid justify-items-center gap-3 max-w-[52ch]"><MonitorOff size={30} className="text-dim" /><p className="text-warn font-medium">Не подключён</p><p className="text-dim">Для рабочего стола нужен отдельный арендованный Mac. Он ещё не подключён, поэтому экрана здесь нет.</p><div className="flex flex-wrap justify-center gap-2 mt-1"><LinkBtn href="/builds/" kind="main">Собрать проект</LinkBtn><LinkBtn href="/simulator/">Открыть iPhone Simulator</LinkBtn></div></div></div>
    <Section title="Что работает без рабочего стола"><div className="card rows">{[['Сборка в Xcode', 'Build Center собирает проект на Mac от GitHub и показывает журнал.'], ['Проверка на iPhone', 'Приложение запускается в iOS Simulator, вы получаете видео и скриншоты.'], ['Готовый файл', 'IPA можно скачать и сразу проверить в IPA Inspector.']].map(([t, d]) => <div key={t} className="px-4 py-3"><p className="font-medium">{t}</p><p className="text-dim">{d}</p></div>)}</div></Section>
    <Section title="Почему его пока нет"><p className="text-dim max-w-[68ch]">По правилам Apple арендованный Mac отдают одному человеку минимум на 24 часа. Поделить один Mac между всеми пользователями нельзя, а аренда стоит денег каждый месяц.</p></Section></Page>;
}
