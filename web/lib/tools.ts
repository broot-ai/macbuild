import { FileCode2, Braces, AlignLeft, Images, AppWindow, Pipette, TabletSmartphone, Bug, ScrollText, PieChart, Link2, Globe, Accessibility, ShieldCheck, type LucideIcon } from 'lucide-react';
export type Tool = { id: string; name: string; text: string; icon: LucideIcon };
export const GROUPS: [string, Tool[]][] = [
  ['Что-то сломалось', [
    { id: 'log', name: 'Почему не собралось', text: 'Вставьте журнал из Xcode или терминала, найдём причину', icon: ScrollText },
    { id: 'crash', name: 'Почему приложение закрылось', text: 'Разберём отчёт о сбое с iPhone', icon: Bug },
    { id: 'json', name: 'Ошибка в JSON', text: 'Покажем строку, где лишняя запятая или скобка', icon: Braces },
  ]],
  ['Перед App Store', [
    { id: 'icon', name: 'Иконка приложения', text: 'Из одной картинки сделаем набор для Xcode, без прозрачности', icon: AppWindow },
    { id: 'privacy', name: 'Манифест приватности', text: 'Сверим PrivacyInfo.xcprivacy с вашим кодом', icon: ShieldCheck },
    { id: 'size', name: 'Почему приложение тяжёлое', text: 'Покажем, что занимает место внутри IPA', icon: PieChart },
    { id: 'assets', name: 'Картинки в проекте', text: 'Найдём пустые и потерянные файлы в Assets.xcassets', icon: Images },
    { id: 'a11y', name: 'Удобно ли всем', text: 'Найдём в SwiftUI проблемы для VoiceOver и крупного шрифта', icon: Accessibility },
  ]],
  ['Ссылки в приложение', [
    { id: 'deep', name: 'Ссылка myapp://', text: 'Проверим, открывает ли она приложение', icon: Link2 },
    { id: 'universal', name: 'Обычная ссылка https://', text: 'Проверим файл на сайте, который нужен Apple', icon: Globe },
  ]],
  ['Код и дизайн', [
    { id: 'color', name: 'Цвет для Swift', text: 'Готовая строка кода и проверка, читается ли текст', icon: Pipette },
    { id: 'swift', name: 'Выровнять код Swift', text: 'Поправим отступы после вставки из чата', icon: AlignLeft },
    { id: 'device', name: 'Сайт на разных iPhone', text: 'Быстрый просмотр по адресу, без сборки', icon: TabletSmartphone },
    { id: 'plist', name: 'Открыть plist', text: 'Покажем содержимое, даже если файл двоичный', icon: FileCode2 },
  ]],
];
export const TOOLS = GROUPS.flatMap(g => g[1]);
