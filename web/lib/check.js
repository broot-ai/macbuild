// Проверка до сборки: ловим то, из-за чего Mac точно ничего не соберёт. Общая для сервера и сайта.
const SKIP = /(^|\/)(node_modules|Pods)\//;
/** paths: все пути репозитория. Возвращает причину или null */
export function blocker(paths, { mode, root }) {
  if (mode === 'url') return null;
  const dir = !root || root === '.' ? '' : root + '/', all = paths.filter(p => !SKIP.test(p)), here = all.filter(p => p.startsWith(dir)).map(p => p.slice(dir.length));
  if (!here.length) return dir ? `В репозитории нет папки «${root}». Проверьте поле «Папка проекта» в настройках проекта.` : 'Репозиторий пустой. Добавьте код, и сборка заработает.';
  // Глубже четырёх папок сборка проект не ищет
  const near = re => here.some(p => re.test(p) && p.replace(/\.xcodeproj\/.*/, '.xcodeproj').split('/').length <= 4);
  if (mode === 'xcode') {
    if (near(/(^|\/)[^/]+\.xcodeproj\//) || near(/(^|\/)project\.yml$/)) return null;
    if (near(/(^|\/)pubspec\.yaml$/)) return 'Это проект Flutter. Такие мы пока не собираем.';
    if (near(/(^|\/)(package\.json|index\.html)$/)) return 'Здесь сайт, а не приложение на Swift. В настройках проекта выберите «Сайт из репозитория».';
    if (all.some(p => /\.xcodeproj\/|(^|\/)project\.yml$/.test(p)) && dir) return `Проект Xcode лежит не в папке «${root}». Исправьте поле «Папка проекта».`;
    if (here.some(p => /\.zip$/i.test(p))) return 'В репозитории лежит ZIP, а Mac его не распакует. Откройте студию, «Код», «Загрузить ZIP»: мы разложим файлы сами.';
    return 'Нет файла project.yml или .xcodeproj, без него Mac не знает, что собирать. Попросите свой ИИ: «добавь project.yml для XcodeGen».';
  }
  return here.some(p => /(^|\/)(package\.json|index\.html)$/.test(p)) ? null : 'Не нашли сайт: нужен index.html или package.json. Проверьте папку проекта.';
}
/** С какой iOS приложение запустится: из project.yml или настроек Xcode */
export function minIos(text) {
  const all = [...text.matchAll(/IPHONEOS_DEPLOYMENT_TARGET"?\s*[=:]\s*"?(\d+(?:\.\d+)?)/g)].map(m => m[1]);
  const m = /deploymentTarget:\s*\n\s+iOS:\s*["']?(\d+(?:\.\d+)?)/.exec(text) ?? /platform:\s*iOS[^]*?deploymentTarget:\s*["']?(\d+(?:\.\d+)?)/.exec(text);
  return m?.[1] ?? all.sort((a, b) => b - a)[0] ?? null;
}
