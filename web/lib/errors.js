// Частые причины падения сборки простыми словами. Порядок важен: сверху самые точные.
const RULES = [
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
  ['MB_SWIFT', /##\[error\]\[MB_SWIFT\]/, 'Ошибка на стороне MacBuild', 'С вашим проектом всё в порядке, не собралась наша оболочка. Напишите владельцу сервиса.'],
];
const LIMIT = /recent account payments have failed|spending limit|exceeded .*(minutes|included)/i;

export function explain(log, conclusion) {
  if (LIMIT.test(log)) return { code: 'LIMIT', title: 'Закончились бесплатные минуты GitHub', text: 'Подождите начала нового месяца или сделайте репозиторий открытым: для открытых минуты Mac бесплатны.' };
  if (conclusion === 'timed_out') return { code: 'TIMEOUT', title: 'Сборка шла дольше 30 минут', text: 'Мы её остановили, чтобы не тратить ваши минуты. Попробуйте «По адресу сайта».' };
  if (!log) return { code: 'NO_START', title: 'Mac не запустился', text: 'Чаще всего закончились бесплатные минуты GitHub или в репозитории выключен раздел Actions. Точная причина есть на странице сборки в GitHub.' };
  for (const [code, re, title, text] of RULES) if (re.test(log)) return { code, title, text };
  return { code: 'UNKNOWN', title: 'Причину не удалось определить', text: 'Скопируйте журнал ниже в свой ИИ и попросите объяснить ошибку.' };
}
