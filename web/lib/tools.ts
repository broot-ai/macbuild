import { FileCode2, Braces, AlignLeft, Images, AppWindow, Pipette, TabletSmartphone, Bug, ScrollText, PieChart, Link2, Globe, Accessibility, ShieldCheck, type LucideIcon } from 'lucide-react';
export const TOOLS: { id: string; name: string; text: string; icon: LucideIcon }[] = [
  { id: 'plist', name: 'Plist Viewer', text: 'Открывает Info.plist, в том числе двоичный', icon: FileCode2 },
  { id: 'json', name: 'JSON Viewer', text: 'Проверяет и форматирует JSON', icon: Braces },
  { id: 'swift', name: 'Swift Formatter', text: 'Выравнивает отступы и пробелы', icon: AlignLeft },
  { id: 'assets', name: 'Asset Catalog Viewer', text: 'Показывает xcassets из ZIP и находит пропуски', icon: Images },
  { id: 'icon', name: 'App Icon Generator', text: 'Делает AppIcon.appiconset из одной картинки', icon: AppWindow },
  { id: 'color', name: 'Color Picker', text: 'Цвет для SwiftUI, UIKit и CSS', icon: Pipette },
  { id: 'device', name: 'Device Preview', text: 'Сайт в размерах разных iPhone', icon: TabletSmartphone },
  { id: 'crash', name: 'Crash Log Analyzer', text: 'Объясняет, почему закрылось приложение', icon: Bug },
  { id: 'log', name: 'Build Log Analyzer', text: 'Находит причину ошибки в журнале сборки', icon: ScrollText },
  { id: 'size', name: 'App Size Analyzer', text: 'Что занимает место внутри IPA', icon: PieChart },
  { id: 'deep', name: 'Deep Links Tester', text: 'Проверяет ссылку вида myapp://', icon: Link2 },
  { id: 'universal', name: 'Universal Links Checker', text: 'Проверяет файл apple-app-site-association', icon: Globe },
  { id: 'a11y', name: 'Accessibility Inspector', text: 'Ищет в SwiftUI проблемы доступности', icon: Accessibility },
  { id: 'privacy', name: 'Privacy Manifest Checker', text: 'Сверяет манифест с кодом', icon: ShieldCheck },
];
