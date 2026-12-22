// Частые причины падения сборки простыми словами. Порядок важен: сверху самые точные.
const RULES = [
  ['MB_NO_XCODE', /##\[error\]\[MB_NO_XCODE\]/, 'Проект Xcode не найден', 'В репозитории нет файла .xcodeproj или project.yml. Проверьте папку проекта или выберите сборку из сайта.'],
  ['MB_TOOL', /##\[error\]\[MB_TOOL\]/, 'Mac не смог подготовить инструменты', 'С вашим кодом всё в порядке: на Mac не установилась программа XcodeGen. Запустите сборку ещё раз.'],
  ['MB_SCHEME', /##\[error\]\[MB_SCHEME\]/, 'Нет такой схемы', 'Схема (это набор настроек сборки в Xcode) не найдена. Список доступных есть в журнале, строка «Схемы».'],
  ['MB_NO_APP', /##\[error\]\[MB_NO_APP\]/, 'Схема собирает не приложение', 'Похоже, выбрана схема библиотеки или расширения. Укажите схему самого приложения.'],
  ['SWIFT_MODULE', /error: (no such module|unable to find module dependency)/i, 'Не хватает библиотеки Swift', 'Код подключает модуль, которого нет в проекте. Добавьте пакет через Swift Package Manager или уберите строку import.'],
  ['SWIFT_PKG', /Could not resolve package dependencies|xcodebuild: error: .*package/i, 'Не загрузились пакеты Swift', 'Проверьте адреса и версии в Package Dependencies. Закрытые пакеты без доступа не скачаются.'],
  ['SWIFT_SCOPE', /error: cannot find ('|type).* in scope/, 'Код использует то, чего нет', 'Частая причина: новый файл не добавлен в проект Xcode или в имени опечатка. Имя видно в журнале.'],
  ['SWIFT', /\.swift:\d+:\d+: error:/, 'Ошибка в коде Swift', 'Скопируйте строки со словом error из журнала в свой ИИ и попросите исправить.'],
  ['SIGN', /requires a (development team|provisioning profile)|No signing certificate/, 'Проект требует подпись', 'Мы собираем без подписи, но один из модулей настаивает на ней. Поставьте в проекте Automatic signing.'],
  ['MB_ROOT', /##\[error\]\[MB_ROOT\]/, 'Папка проекта не найдена', 'Проверьте поле «Папка проекта». Если сайт лежит в корне репозитория, оставьте его пустым.'],
  ['MB_NO_INDEX', /##\[error\]\[MB_NO_INDEX\]/, 'Не нашли готовый сайт', 'Мы искали index.html в папках dist, build, out, docs, public и в корне. Если проект лежит глубже, укажите папку. Если сайту нужен сервер (Next.js с сервером, PHP), выберите «По адресу сайта».'],
  ['PEER', /ERESOLVE|unable to resolve dependency tree/, 'Библиотеки конфликтуют между собой', 'Попросите ИИ, в котором делаете проект: «исправь конфликт зависимостей ERESOLVE в package.json и обнови package-lock.json».'],
  ['PKG_404', /npm error 404|E404|ERR_PNPM_FETCH_404/, 'Одной из библиотек не существует', 'В package.json указана библиотека, которой нет. ИИ иногда выдумывает названия. Имя видно в журнале ниже.'],
  ['ENGINE', /EBADENGINE|requires Node\.js|Unsupported engine/, 'Не подходит версия Node.js', 'Проекту нужна другая версия Node.js (это среда, в которой собирается сайт). Нужная версия видна в журнале ниже.'],
  ['TS', /error TS\d+:/, 'Ошибка в коде TypeScript', 'Скопируйте строки «error TS…» из журнала ниже в свой ИИ и попросите исправить.'],
  ['MODULE', /Module not found|Cannot find module|Could not resolve|Rollup failed to resolve import|ERR_MODULE_NOT_FOUND/, 'Код ссылается на файл или библиотеку, которых нет', 'Частая причина: файл не попал в GitHub или в его имени другой регистр букв (Button и button). Имя видно в журнале ниже.'],
  ['ENV', /Missing (required )?environment variable|supabaseUrl is required|process\.env\.\w+ is (undefined|not defined)/i, 'Не хватает настроек проекта', 'Проект ждёт переменные окружения (секретные настройки), а в GitHub их нет. Проще всего выбрать сборку «По адресу сайта».'],
  ['MEMORY', /heap out of memory/, 'Сборке не хватило памяти', 'Проект слишком тяжёлый для сборки. Выберите «По адресу сайта».'],
  ['MB_INSTALL', /##\[error\]\[MB_INSTALL\]/, 'Не установились библиотеки проекта', 'Скопируйте журнал ниже в свой ИИ и попросите исправить package.json.'],
  ['MB_BUILD', /##\[error\]\[MB_BUILD\]/, 'Сайт не собрался', 'Ошибка в коде самого сайта. Скопируйте журнал ниже в свой ИИ и попросите исправить.'],
  ['MB_XCODE', /##\[error\]\[MB_XCODE\]/, 'Xcode не собрал проект', 'Скопируйте журнал в свой ИИ и попросите исправить.'],
  ['MB_SWIFT', /##\[error\]\[MB_SWIFT\]/, 'Ошибка на стороне Coder Verifure', 'С вашим проектом всё в порядке, не собралась наша оболочка. Напишите владельцу сервиса.'],
  ['BREW', /Homebrew's files could not be checked/, 'Mac не смог подготовить инструменты', 'С вашим кодом всё в порядке: сбой был на Mac, и мы его уже исправили. Запустите сборку ещё раз.'],
];
const LIMIT = /recent account payments have failed|spending limit|exceeded .*(minutes|included)/i;

export function explain(log, conclusion) {
  if (LIMIT.test(log)) return { code: 'LIMIT', title: 'Закончились бесплатные минуты GitHub', text: 'Подождите начала нового месяца или сделайте репозиторий открытым: для открытых минуты Mac бесплатны.' };
  if (conclusion === 'no_runner') return { code: 'NO_RUNNER', title: 'У GitHub не нашлось свободного Mac', text: 'Сборка простояла в очереди, и GitHub её снял. С вашим проектом всё в порядке: запустите ещё раз чуть позже.' };
  if (conclusion === 'timed_out') return { code: 'TIMEOUT', title: 'Сборка шла дольше часа', text: 'Мы её остановили, чтобы не тратить ваши минуты. Попробуйте «По адресу сайта».' };
  if (!log) return { code: 'NO_START', title: 'Mac не запустился', text: 'Чаще всего закончились бесплатные минуты GitHub или в репозитории выключен раздел Actions. Точная причина есть на странице сборки в GitHub.' };
  for (const [code, re, title, text] of RULES) if (re.test(log)) return { code, title, text };
  return { code: 'UNKNOWN', title: 'Причину не удалось определить', text: 'Скопируйте журнал ниже в свой ИИ и попросите объяснить ошибку.' };
}

const MORE = { LIMIT: 'Закончились минуты GitHub', NO_RUNNER: 'Не нашлось свободного Mac', TIMEOUT: 'Дольше часа', NO_START: 'Mac не запустился', UNKNOWN: 'Причина не определена' };
export const titleOf = code => RULES.find(r => r[0] === code)?.[2] || MORE[code] || code;

// Делит журнал GitHub на шаги: каждый начинается строкой «##[group]Run …», текст самого скрипта прячем
export function splitLog(log, names) {
  const own = names.filter(n => !/^(Set up job|Complete job|Post )/.test(n)), out = {}; let at = -1, head = false;
  for (const raw of log.split('\n')) {
    const x = raw.replace(/^\uFEFF?\d{4}-\S+Z ?/, '').replace(/\u001b\[[\d;]*m/g, '').trimEnd();
    if (x.startsWith('##[group]Run ')) { at++; head = true; if (own[at]) out[own[at]] = []; continue; }
    if (x.startsWith('Post job cleanup')) at = own.length;
    if (head) { if (x === '##[endgroup]') head = false; continue; }
    const to = out[own[at]]; if (!to || !x.trim() || x === '##[endgroup]') continue;
    to.push(x.replace(/^##\[(?:group|command|debug)\]/, '').replace(/^##\[(error|warning)\]/, (_, k) => k === 'error' ? 'Ошибка: ' : 'Внимание: ').slice(0, 600));
  }
  for (const k of Object.keys(out)) if (out[k].length > 300) out[k] = [`… ещё строк выше: ${out[k].length - 300}`, ...out[k].slice(-300)];
  return out;
}
