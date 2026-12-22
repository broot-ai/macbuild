import { readZip, type Entry } from './zip';
import { parsePlist, isDict, type Dict, type Plist } from './plist';
import { readMachO, type Slice } from './macho';
import { normalPng } from './png';
import { checkPrivacy, type Check } from './privacy';
export type { Check };
export type Profile = { name: string; team: string; expires: Date | null; kind: string; devices: number; entitlements: Dict };
export type Report = {
  file: string; size: number; app: string; name: string; bundle: string; version: string; build: string; minOS: string;
  info: Dict; slices: Slice[]; profile: Profile | null; privacy: Plist | null; icon: Blob | null; entries: Entry[]; checks: Check[]; score: number; frameworks: string[]; extensions: string[];
};
const str = (x: Plist | undefined) => (typeof x === 'string' || typeof x === 'number' ? String(x) : '');
const bigger = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

function readProfile(b: Uint8Array): Profile | null {
  const t = new TextDecoder('latin1').decode(b), from = t.indexOf('<?xml'), to = t.indexOf('</plist>');
  if (from < 0 || to < 0) return null;
  const d = parsePlist(b.subarray(from, to + 8));
  if (!isDict(d)) return null;
  const ent = isDict(d.Entitlements) ? d.Entitlements : {}, devices = Array.isArray(d.ProvisionedDevices) ? d.ProvisionedDevices.length : 0;
  return { name: str(d.Name), team: str(d.TeamName), expires: d.ExpirationDate instanceof Date ? d.ExpirationDate : null, devices, entitlements: ent,
    kind: d.ProvisionsAllDevices ? 'Enterprise' : devices ? (ent['get-task-allow'] ? 'Development' : 'Ad Hoc') : 'App Store' };
}
const USAGE: [RegExp, string, string][] = [
  [/AVCaptureDevice|UIImagePickerController/, 'NSCameraUsageDescription', 'камера'],
  [/CLLocationManager/, 'NSLocationWhenInUseUsageDescription', 'геолокация'],
  [/PHPhotoLibrary/, 'NSPhotoLibraryUsageDescription', 'фото'],
  [/CNContactStore/, 'NSContactsUsageDescription', 'контакты'],
  [/ATTrackingManager/, 'NSUserTrackingUsageDescription', 'слежение'],
  [/LAContext/, 'NSFaceIDUsageDescription', 'Face ID'],
];

export async function inspect(file: File): Promise<Report> {
  if (file.size > 1.5e9) throw new Error('Файл больше 1,5 ГБ: браузер его не осилит.');
  const entries = await readZip(file), get = (n: string) => entries.find(e => e.name === n);
  const plistEntry = entries.find(e => /^Payload\/[^/]+\.app\/Info\.plist$/.test(e.name));
  if (!plistEntry) throw new Error('Внутри нет Payload/….app/Info.plist. Это не IPA.');
  const app = plistEntry.name.replace('Info.plist', ''), info = parsePlist(await plistEntry.data());
  if (!isDict(info)) throw new Error('Info.plist не читается.');
  const checks: Check[] = [], add = (group: Check['group'], level: Check['level'], title: string, text: string, fix?: string) => checks.push({ group, level, title, text, fix });

  const bundle = str(info.CFBundleIdentifier), version = str(info.CFBundleShortVersionString), build = str(info.CFBundleVersion), exe = str(info.CFBundleExecutable);
  let slices: Slice[] = [], symbols = '';
  const bin = get(app + exe);
  if (!exe || !bin) add('tech', 'fail', 'Нет исполняемого файла', `В Info.plist указано «${exe || 'пусто'}», такого файла в IPA нет.`, 'Пересоберите приложение: сборка неполная.');
  else {
    const data = await bin.data();
    try { slices = readMachO(data); } catch (e) { add('tech', 'fail', 'Исполняемый файл не читается', (e as Error).message); }
    symbols = new TextDecoder('latin1').decode(data);
  }
  const main = slices.find(s => s.arch.startsWith('arm64')) ?? slices[0], minOS = str(info.MinimumOSVersion) || main?.minOS || '';
  if (slices.length) {
    if (slices.some(s => s.platform.includes('Simulator'))) add('tech', 'fail', 'Сборка для симулятора', 'Такое приложение не запустится на настоящем iPhone.', 'Соберите проект с назначением «Any iOS Device».');
    else if (slices.some(s => s.arch.startsWith('arm64'))) add('tech', 'pass', 'Подходит для iPhone', `Архитектура ${slices.map(s => s.arch).join(', ')}, платформа ${main.platform || 'iOS'}.`);
    else add('tech', 'fail', 'Нет архитектуры arm64', slices.map(s => s.arch).join(', '), 'Добавьте arm64 в Architectures.');
    if (slices.some(s => s.arch === 'x86_64')) add('store', 'fail', 'Есть код для симулятора (x86_64)', 'App Store отклоняет такие сборки при загрузке.', 'Уберите лишнюю архитектуру из библиотек.');
    if (main.encrypted) add('tech', 'warn', 'Код зашифрован App Store', 'Это копия из App Store, часть проверок недоступна.');
  }
  if (/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(bundle)) add('tech', 'pass', 'Bundle ID в порядке', bundle);
  else add('tech', 'fail', 'Неверный Bundle ID', bundle || 'Не указан', 'Нужен вид com.компания.приложение, латиницей.');
  if (/^\d+(\.\d+){0,2}$/.test(version) && /^\d+(\.\d+){0,2}$/.test(build)) add('tech', 'pass', 'Версии в порядке', `${version}, сборка ${build}`);
  else add('tech', 'fail', 'Неверный номер версии', `Версия «${version || 'нет'}», сборка «${build || 'нет'}»`, 'Используйте только числа через точку, например 1.0.2.');
  if (isDict(info.UIApplicationSceneManifest)) add('tech', 'pass', 'Есть описание сцен', 'UIApplicationSceneManifest указан.');
  else add('tech', 'warn', 'Нет описания сцен', 'Apple переводит приложения на UIScene.', 'Добавьте UIApplicationSceneManifest.');

  const provision = get(app + 'embedded.mobileprovision');
  let profile: Profile | null = null;
  if (provision) { try { profile = readProfile(await provision.data()); } catch {} }
  const signed = main?.signed ?? 'none';
  if (signed === 'cert') add('sign', 'pass', 'Подпись есть', main.team ? `Команда ${main.team}. Подлинность сертификата браузер не проверяет.` : 'Подлинность сертификата браузер не проверяет.');
  else add('sign', 'warn', 'Приложение не подписано', signed === 'adhoc' ? 'Есть только техническая подпись без сертификата.' : 'Подписи нет.', 'Подпишите через Xcode или Sideloadly, иначе iPhone его не установит.');
  if (profile) {
    const left = profile.expires ? Math.floor((+profile.expires - Date.now()) / 864e5) : null;
    if (left !== null && left < 0) add('sign', 'fail', 'Профиль просрочен', `Срок вышел ${profile.expires!.toLocaleDateString('ru')}.`, 'Создайте новый профиль и подпишите заново.');
    else add('sign', left !== null && left < 14 ? 'warn' : 'pass', `Профиль ${profile.kind}`, `${profile.name}${left !== null ? `, действует ещё ${left} дн.` : ''}`);
    const id = str(profile.entitlements['application-identifier']).split('.').slice(1).join('.');
    if (id && id !== '*' && !(id.endsWith('.*') ? bundle.startsWith(id.slice(0, -1)) : id === bundle)) add('sign', 'fail', 'Профиль от другого приложения', `Профиль для ${id}, а приложение ${bundle}.`, 'Возьмите профиль с тем же Bundle ID.');
    if (profile.kind !== 'App Store') add('store', 'warn', 'Профиль не для App Store', `Тип: ${profile.kind}.`, 'Для загрузки нужен профиль App Store.');
  } else if (signed === 'cert') add('sign', 'warn', 'Нет профиля', 'Файла embedded.mobileprovision нет. Для копии из App Store это нормально.');
  const ent = isDict(main?.entitlements ?? undefined) ? (main.entitlements as Dict) : null;
  if (ent?.['get-task-allow'] === true) add('store', 'fail', 'Включена отладка', 'В правах стоит get-task-allow.', 'Экспортируйте сборку для App Store, а не для разработки.');

  const icons = entries.filter(e => e.name.startsWith(app) && !e.name.slice(app.length).includes('/') && /icon.*\.png$/i.test(e.name)).sort((a, b) => b.size - a.size);
  let icon: Blob | null = null;
  for (const i of icons.slice(0, 3)) { try { icon = await normalPng(await i.data()); break; } catch {} }
  const hasAssets = !!get(app + 'Assets.car');
  if (hasAssets) add('store', 'pass', 'Каталог ресурсов есть', 'Assets.car на месте. Иконку 1024 внутри него браузер прочитать не может, проверьте её сами.');
  else add('store', 'fail', 'Нет каталога ресурсов', 'App Store берёт иконку 1024×1024 из Assets.car, а его нет.', 'Добавьте AppIcon в Assets.xcassets. Набор сделает инструмент «Иконка приложения».');
  if (info.UILaunchScreen !== undefined || info.UILaunchStoryboardName) add('store', 'pass', 'Экран запуска есть', 'Приложение займёт весь экран.');
  else add('store', 'fail', 'Нет экрана запуска', 'Без него Apple не примет сборку.', 'Добавьте UILaunchScreen в Info.plist.');
  if (main?.sdk) add('store', bigger('26.0', main.sdk) ? 'fail' : 'pass', `Собрано с iOS SDK ${main.sdk}`, bigger('26.0', main.sdk) ? 'С апреля 2026 года App Store принимает сборки с iOS 26 SDK и новее.' : 'Подходит под требование iOS 26 SDK.', bigger('26.0', main.sdk) ? 'Соберите в Xcode 26 или новее.' : undefined);
  if (info.ITSAppUsesNonExemptEncryption === undefined) add('store', 'warn', 'Не указано шифрование', 'App Store Connect спросит об этом при каждой загрузке.', 'Добавьте ITSAppUsesNonExemptEncryption. Для обычного HTTPS ставят NO.');
  for (const [rx, key, what] of USAGE) if (rx.test(symbols)) {
    if (str(info[key]).trim()) add('store', 'pass', `Объяснён доступ: ${what}`, str(info[key]));
    else add('store', 'fail', `Нет объяснения: ${what}`, `В коде есть обращение, а ключа ${key} нет. Приложение закроется при запросе.`, `Добавьте ${key} с понятным текстом.`);
  }
  const ats = isDict(info.NSAppTransportSecurity) ? info.NSAppTransportSecurity : null;
  if (ats?.NSAllowsArbitraryLoads === true) add('store', 'warn', 'Разрешён незащищённый HTTP', 'NSAllowsArbitraryLoads включён для всех адресов.', 'Оставьте исключения только для нужных доменов.');
  const pm = get(app + 'PrivacyInfo.xcprivacy');
  let privacy: Plist | null = null;
  if (pm) { try { privacy = parsePlist(await pm.data()); checks.push(...checkPrivacy(privacy, symbols)); add('store', 'pass', 'Privacy Manifest есть', 'PrivacyInfo.xcprivacy найден.'); } catch { add('store', 'fail', 'Privacy Manifest не читается', 'Файл повреждён.'); } }
  else {
    const need = checkPrivacy({ NSPrivacyCollectedDataTypes: [] }, symbols);
    add('store', need.length ? 'fail' : 'warn', 'Нет Privacy Manifest', need.length ? `Файла нет, а код использует: ${need.map(c => c.title.split(':')[0]).join(', ')}.` : 'Файла PrivacyInfo.xcprivacy нет.', 'Добавьте файл с описанием собираемых данных и причин.');
  }
  const uniq = (rx: RegExp) => [...new Set(entries.map(e => e.name.slice(app.length).match(rx)?.[1]).filter(Boolean))] as string[];
  const n = (l: Check['level']) => checks.filter(c => c.level === l).length;
  return { file: file.name, size: file.size, app, name: str(info.CFBundleDisplayName) || str(info.CFBundleName) || app.split('/')[1], bundle, version, build, minOS, info, slices, profile, privacy, icon, entries, checks,
    score: Math.round(((n('pass') + n('warn') * 0.5) / Math.max(1, checks.length)) * 100), frameworks: uniq(/^Frameworks\/([^/]+\.(?:framework|dylib))/), extensions: uniq(/^PlugIns\/([^/]+\.appex)/) };
}
