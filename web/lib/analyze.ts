import type { Check } from './privacy';
export function formatSwift(src: string, step = 4) {
  let depth = 0, block = false, str = false;
  return src.replace(/\r\n?/g, '\n').split('\n').map(raw => {
    if (str) { if (raw.includes('"""')) str = false; return raw; }
    const line = raw.trim(); let bare = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const two = line.slice(i, i + 2);
      if (block) { if (two === '*/') { block = false; i++; } continue; }
      if (!q && line.startsWith('"""', i)) { const e = line.indexOf('"""', i + 3); if (e < 0) { str = true; break; } i = e + 2; continue; }
      if (!q && two === '//') break;
      if (!q && two === '/*') { block = true; i++; continue; }
      if (q && line[i] === '\\') { i++; continue; }
      if (line[i] === '"') { q = !q; continue; }
      if (!q) bare += line[i];
    }
    const lead = bare.match(/^[\])}\s]*/)![0].replace(/\s/g, '').length, isCase = /^(case\b.*:|default\s*:|@unknown default)/.test(line) && /:\s*$|:\s/.test(line);
    const at = Math.max(0, depth - lead - (isCase ? 1 : 0)), chain = /^\.[a-zA-Z]/.test(line) ? 1 : 0;
    for (const c of bare) { if ('{(['.includes(c)) depth++; if ('})]'.includes(c)) depth = Math.max(0, depth - 1); }
    return line ? ' '.repeat((at + chain) * step) + line : '';
  }).join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}
const CRASH: [RegExp, string, string][] = [
  [/NS\w*UsageDescription|privacy-sensitive data without a usage description/i, 'Нет объяснения доступа', 'Приложение запросило камеру, фото или геолокацию, а в Info.plist нет текста объяснения. Добавьте нужный ключ …UsageDescription.'],
  [/Unexpectedly found nil/i, 'Пустое значение там, где его не ждали', 'В коде стоит восклицательный знак (value!), а значения не оказалось. Замените на if let или guard let.'],
  [/Index out of range/i, 'Выход за пределы списка', 'Код взял элемент массива с номером, которого нет. Проверьте длину перед обращением.'],
  [/Library (not loaded|missing)|DYLD/i, 'Не загрузилась библиотека', 'Одна из библиотек не попала в приложение. В Xcode поставьте для неё Embed & Sign.'],
  [/0x8badf00d/i, 'Приложение зависло', 'iOS закрыла его, потому что запуск или главный поток занял слишком много времени. Перенесите тяжёлую работу в фон.'],
  [/jetsam|per-process-limit|memory limit/i, 'Не хватило памяти', 'Проверьте большие картинки и утечки памяти.'],
  [/CODESIGNING|0xc51bad0|Taskgated Invalid Signature/i, 'Проблема с подписью', 'Подпишите приложение заново с правильным профилем.'],
  [/unrecognized selector/i, 'Вызван метод, которого нет', 'Объект не того типа, что ожидался. Проверьте связи и приведение типов.'],
  [/EXC_BAD_ACCESS|SIGSEGV/i, 'Обращение к удалённому объекту', 'Память уже освобождена. Ищите unowned, небезопасные указатели и работу с объектом из разных потоков.'],
  [/EXC_BREAKPOINT|SIGTRAP|Fatal error/i, 'Swift остановил приложение', 'Сработала встроенная проверка: пустое значение, выход за пределы списка или fatalError.'],
  [/SIGABRT|EXC_CRASH/i, 'Приложение прервало само себя', 'Чаще всего это необработанное исключение. Причина бывает в строке Last Exception.'],
];
export function readCrash(text: string) {
  let head: Record<string, string> = {}, frames: string[] = [], hay = text;
  const cut = text.indexOf('\n');
  try {
    const first = JSON.parse(text.slice(0, cut)), d = JSON.parse(text.slice(cut + 1)), t = d.threads?.find((x: any) => x.triggered) ?? d.threads?.[d.faultingThread ?? 0];
    head = { 'Приложение': first.app_name ?? d.procName, 'Версия': [first.app_version, first.build_version].filter(Boolean).join(', сборка '), 'iOS': d.osVersion?.train, 'Устройство': d.modelCode, 'Когда': d.captureTime, 'Тип': [d.exception?.type, d.exception?.signal].filter(Boolean).join(', '), 'Причина': d.termination?.indicator ?? '' };
    frames = (t?.frames ?? []).slice(0, 25).map((f: any) => `${d.usedImages?.[f.imageIndex]?.name ?? '?'}  ${f.symbol ?? '0x' + (f.imageOffset ?? 0).toString(16)}${f.sourceFile ? `  ${f.sourceFile}:${f.sourceLine}` : ''}`);
    hay = JSON.stringify({ e: d.exception, t: d.termination, a: d.asi, l: d.lastExceptionBacktrace ? 'exception' : '' });
  } catch {
    const g = (k: string) => text.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1] ?? '';
    head = { 'Приложение': g('Process'), 'Версия': g('Version'), 'iOS': g('OS Version'), 'Устройство': g('Hardware Model'), 'Тип': g('Exception Type'), 'Причина': g('Termination Reason') };
    const m = text.match(/^Thread \d+.*Crashed:.*\n([\s\S]*?)\n\s*\n/m); frames = m ? m[1].split('\n').slice(0, 25) : [];
  }
  const why = CRASH.find(([rx]) => rx.test(hay));
  if (!why && !frames.length && !Object.values(head).some(Boolean)) return null;
  return { head: Object.entries(head).filter(([, v]) => v), frames, title: why?.[1] ?? 'Причину не удалось определить', text: why?.[2] ?? 'Посмотрите верхние строки ниже: сбой произошёл в первой строке с именем вашего приложения.' };
}
export function checkA11y(src: string): Check[] {
  const out: Check[] = [], lines = src.split('\n'), add = (i: number, level: Check['level'], title: string, fix: string) => out.push({ group: 'tech', level, title: `Строка ${i + 1}: ${title}`, text: lines[i].trim(), fix });
  lines.forEach((l, i) => {
    const near = lines.slice(i, i + 8).join('\n'), before = lines.slice(Math.max(0, i - 4), i + 1).join('\n');
    if (/\bImage\((?!decorative:)/.test(l) && !/accessibility(Label|Hidden)|Label\(/.test(near)) add(i, /Button/.test(before) ? 'fail' : 'warn', /Button/.test(before) ? 'кнопка-картинка без названия' : 'картинка без описания', /Button/.test(before) ? 'Добавьте .accessibilityLabel("Что делает кнопка"), иначе VoiceOver прочитает имя файла.' : 'Добавьте .accessibilityLabel(…) или Image(decorative:), если картинка только украшает.');
    if (/\.onTapGesture/.test(l) && !/accessibilityAddTraits/.test(near)) add(i, 'warn', 'нажатие без роли кнопки', 'Замените на Button или добавьте .accessibilityAddTraits(.isButton).');
    if (/\.font\(\.system\(size:/.test(l) && !/relativeTo/.test(l)) add(i, 'warn', 'размер текста не меняется', 'Используйте .font(.body) и другие системные стили: они растут вместе с настройкой пользователя.');
    const f = l.match(/\.frame\(width:\s*(\d+),\s*height:\s*(\d+)/); if (f && Math.min(+f[1], +f[2]) < 44 && /Button|onTapGesture/.test(before + near)) add(i, 'warn', `маленькая область нажатия ${f[1]}×${f[2]}`, 'Apple советует не меньше 44×44.');
    if (/\.lineLimit\(1\)/.test(l) && !/minimumScaleFactor/.test(near)) add(i, 'warn', 'текст может обрезаться', 'При крупном шрифте одной строки не хватит. Разрешите больше строк.');
  });
  return out;
}
export const contrast = (a: string, b: string) => { const L = (h: string) => { const [r, g, c] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * c; }; const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
