// Готовые заготовки: project.yml, разрешения, модели Swift, задание для ИИ, проверки текста
export const PERMS = [
  ['camera', 'Камера', 'NSCameraUsageDescription', 'Камера нужна, чтобы сделать фото.'],
  ['mic', 'Микрофон', 'NSMicrophoneUsageDescription', 'Микрофон нужен, чтобы записать звук.'],
  ['photos', 'Фото: смотреть', 'NSPhotoLibraryUsageDescription', 'Доступ к фото нужен, чтобы выбрать снимок.'],
  ['photosAdd', 'Фото: сохранять', 'NSPhotoLibraryAddUsageDescription', 'Доступ нужен, чтобы сохранить снимок в Фото.'],
  ['location', 'Местоположение', 'NSLocationWhenInUseUsageDescription', 'Местоположение нужно, чтобы показать вас на карте.'],
  ['contacts', 'Контакты', 'NSContactsUsageDescription', 'Контакты нужны, чтобы найти друзей.'],
  ['calendar', 'Календарь', 'NSCalendarsFullAccessUsageDescription', 'Календарь нужен, чтобы добавить событие.'],
  ['reminders', 'Напоминания', 'NSRemindersFullAccessUsageDescription', 'Доступ нужен, чтобы создать напоминание.'],
  ['face', 'Face ID', 'NSFaceIDUsageDescription', 'Face ID нужен, чтобы открыть приложение.'],
  ['bluetooth', 'Bluetooth', 'NSBluetoothAlwaysUsageDescription', 'Bluetooth нужен, чтобы найти устройство рядом.'],
  ['network', 'Локальная сеть', 'NSLocalNetworkUsageDescription', 'Локальная сеть нужна, чтобы найти устройства дома.'],
  ['motion', 'Движение и шаги', 'NSMotionUsageDescription', 'Данные о движении нужны, чтобы считать шаги.'],
  ['speech', 'Распознавание речи', 'NSSpeechRecognitionUsageDescription', 'Распознавание нужно, чтобы превратить речь в текст.'],
  ['track', 'Слежение для рекламы', 'NSUserTrackingUsageDescription', 'Нужно, чтобы показывать подходящую рекламу.'],
];
const q = s => JSON.stringify(String(s)), xml = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
export const permPlist = l => l.map(([k, t]) => `<key>${k}</key>\n<string>${xml(t)}</string>`).join('\n') + '\n';
export const permYml = l => l.map(([k, t]) => `      INFOPLIST_KEY_${k}: ${q(t)}`).join('\n') + '\n';
export function projectYml(o) {
  return `name: App\noptions:\n  createIntermediateGroups: true\ntargets:\n  App:\n    type: application\n    platform: iOS\n    deploymentTarget: ${q(o.ios)}\n    sources: [App]\n    settings:\n      PRODUCT_BUNDLE_IDENTIFIER: ${o.bundle}\n      INFOPLIST_KEY_CFBundleDisplayName: ${q(o.name)}\n      GENERATE_INFOPLIST_FILE: YES\n      INFOPLIST_KEY_UILaunchScreen_Generation: YES\n      INFOPLIST_KEY_UIApplicationSceneManifest_Generation: YES\n      INFOPLIST_KEY_ITSAppUsesNonExemptEncryption: NO\n${o.icon ? '      ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon\n' : ''}      MARKETING_VERSION: ${q(o.version)}\n      CURRENT_PROJECT_VERSION: "1"\n      SWIFT_VERSION: "5.0"\n      TARGETED_DEVICE_FAMILY: ${q(o.ipad ? '1,2' : '1')}\n${o.perms.length ? permYml(o.perms) : ''}`;
}
export const badBundle = s => !/^[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z0-9-]+)+$/.test(s);

const RES = new Set('associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as any catch false is nil super self throw throws true try'.split(' '));
const words = s => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean);
const camel = s => { const w = words(s), n = w.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x.toLowerCase())).join(''); return !n ? 'field' : /^\d/.test(n) ? '_' + n : n; };
const type = s => { const n = words(s).map(x => x[0].toUpperCase() + x.slice(1)).join(''); return !n ? 'Item' : /^\d/.test(n) ? 'T' + n : n; };
const one = s => (/ies$/i.test(s) ? s.slice(0, -3) + 'y' : /(ss|us|is|news)$/i.test(s) ? s : /s$/i.test(s) ? s.slice(0, -1) : s);
/** Модели Swift по примеру ответа сервера */
export function swiftModels(json, root = 'Response') {
  const done = [], used = new Map();
  const obj = (list, want) => {
    const keys = [...new Set(list.flatMap(o => Object.keys(o)))], sign = JSON.stringify([...keys].sort()); let name = want;
    for (let i = 2; used.has(name) && used.get(name) !== sign; i++) name = want + i;
    if (used.has(name)) return name;
    used.set(name, sign); const slot = done.push('') - 1, seen = new Set();
    const rows = keys.map(k => { let n = camel(k); while (seen.has(n)) n += '2'; seen.add(n); const v = list.map(o => o[k]), miss = v.some(x => x === undefined || x === null); return { k, n, t: kind(v.filter(x => x !== undefined && x !== null), k) + (miss ? '?' : '') }; });
    const esc = n => (RES.has(n) ? `\`${n}\`` : n), id = rows.some(r => r.n === 'id' && !r.t.endsWith('?') && r.t !== 'JSONValue');
    done[slot] = `struct ${name}: Codable${id ? ', Identifiable' : ''} {\n${rows.map(r => `    let ${esc(r.n)}: ${r.t}`).join('\n')}${rows.some(r => r.n !== r.k) ? `\n\n    enum CodingKeys: String, CodingKey {\n${rows.map(r => `        case ${esc(r.n)}${r.n !== r.k ? ` = ${q(r.k)}` : ''}`).join('\n')}\n    }` : ''}\n}`;
    return name;
  };
  const kind = (v, key) => {
    if (!v.length) return 'String';
    if (v.every(x => typeof x === 'string')) return 'String';
    if (v.every(x => typeof x === 'boolean')) return 'Bool';
    if (v.every(x => typeof x === 'number')) return v.every(Number.isInteger) ? 'Int' : 'Double';
    if (v.every(Array.isArray)) { const f = v.flat(), h = f.some(x => x === null); return `[${kind(f.filter(x => x !== null), one(key))}${h ? '?' : ''}]`; }
    if (v.every(x => typeof x === 'object' && !Array.isArray(x))) return obj(v, type(key));
    throw new Error(`В поле «${key}» лежат значения разных видов. Swift такое сам не разберёт: приведите их к одному виду.`);
  };
  const top = Array.isArray(json) ? json : [json];
  if (!top.length || top.some(x => x === null || typeof x !== 'object' || Array.isArray(x))) throw new Error('Нужен JSON с объектом { } или списком объектов [ { } ].');
  const name = obj(top, type(root));
  return `import Foundation\n\n${done.join('\n\n')}\n\n// Как прочитать:\n// let value = try JSONDecoder().decode(${Array.isArray(json) ? `[${name}]` : name}.self, from: data)\n`;
}
export function appPrompt(o) {
  return `Напиши приложение для iPhone на Swift и SwiftUI.\n\nНАЗВАНИЕ\n${o.name || 'Придумай короткое'}\n\nЧТО ОНО ДЕЛАЕТ\n${o.idea}\n${o.screens.trim() ? `\nЭКРАНЫ\n${o.screens.trim()}\n` : ''}\nВИД\n${o.look}\n\nПРАВИЛА\n- iOS ${o.ios} и новее, только SwiftUI, без сторонних библиотек.\n- ${{ none: 'Данные хранить не нужно.', device: 'Данные хранить на iPhone через SwiftData, чтобы они не пропадали после закрытия.', net: 'Данные загружать из интернета через URLSession. Покажи загрузку, ошибку и пустой список.' }[o.data]}\n- Все надписи на русском. Поддержи тёмную тему, крупный шрифт и VoiceOver.\n- Каждый экран в отдельном файле внутри папки App. Точка входа App/MainApp.swift с @main.\n- Код должен собраться с первого раза: не используй функции, которых нет в iOS ${o.ios}.\n- Не добавляй ключи и пароли в код.\n\nКАК ОТВЕТИТЬ\nДай каждый файл ЦЕЛИКОМ строго в таком виде, без сокращений:\n=== FILE: App/ContentView.swift ===\n\`\`\`swift\nполный код файла\n\`\`\`\nОтвет вставляется в проект автоматически.\n`;
}
export const STORE = [['name', 'Название', 30], ['sub', 'Подзаголовок', 30], ['keys', 'Ключевые слова', 100], ['promo', 'Рекламный текст', 170], ['desc', 'Описание', 4000], ['news', 'Что нового', 4000]];
export function checkStore(v) {
  const out = [], add = (level, title, text) => out.push({ level, title, text }), len = s => [...(s || '')].length;
  for (const [k, t, max] of STORE) if (len(v[k]) > max) add('fail', `${t}: лишних символов ${len(v[k]) - max}`, `Можно до ${max}.`);
  if (v.name && len(v.name) < 2) add('fail', 'Название слишком короткое', 'Нужно хотя бы 2 символа.');
  const keys = (v.keys || '').split(/[,，]/).map(s => s.trim().toLowerCase()).filter(Boolean), head = new Set(`${v.name || ''} ${v.sub || ''}`.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  if (/,\s/.test(v.keys || '')) add('warn', 'Пробелы после запятых', 'Они занимают место. Пишите слова через запятую без пробелов.');
  const twice = [...new Set(keys.filter((k, i) => keys.indexOf(k) !== i))]; if (twice.length) add('warn', 'Слова повторяются', twice.join(', '));
  const inHead = keys.filter(k => head.has(k)); if (inHead.length) add('warn', 'Эти слова уже есть в названии', `${inHead.join(', ')}. Повторять их в ключевых словах не нужно.`);
  if (/android|google play|андроид|гугл плей/i.test(Object.values(v).join(' '))) add('fail', 'Упомянута другая платформа', 'Apple отклоняет тексты про Android и Google Play.');
  if (/\b(beta|test|demo)\b|бета|демо/i.test(`${v.name || ''} ${v.sub || ''}`)) add('warn', 'Похоже на пробную версию', 'Слова «бета» и «демо» в названии часто приводят к отказу.');
  if (/<\/?[a-z][^>]*>/i.test(v.desc || '')) add('warn', 'В описании есть теги HTML', 'App Store покажет их как обычный текст.');
  if (/lorem ipsum/i.test(v.desc || '')) add('fail', 'В описании текст-заглушка', 'Замените lorem ipsum настоящим описанием.');
  if (!out.length && Object.values(v).some(Boolean)) add('pass', 'Всё помещается', 'Явных ошибок не нашли.');
  return out;
}
export function readStrings(text) {
  const map = new Map(), twice = [], s = text.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')); let rest = s;
  for (const m of s.matchAll(/"((?:[^"\\]|\\[\s\S])*)"\s*=\s*"((?:[^"\\]|\\[\s\S])*)"\s*;/g)) { if (map.has(m[1])) twice.push(m[1]); map.set(m[1], m[2]); rest = rest.replace(m[0], m[0].replace(/[^\n]/g, ' ')); }
  const bad = rest.split('\n').map((l, i) => [i + 1, l.replace(/^\s*\/\/.*$/, '').trim()]).filter(x => x[1]);
  return { map, twice, bad };
}
const marks = s => (s.match(/%(\d+\$)?[-+0-9.]*(@|l{0,2}[dufxi]|s)/g) || []).map(x => x.replace(/\d+\$/, '')).sort().join(' ');
export function compareStrings(a, b) {
  const x = readStrings(a), y = readStrings(b), out = [], add = (level, title, l) => { if (l.length) out.push({ level, title: `${title}: ${l.length}`, text: l.slice(0, 12).join('\n') + (l.length > 12 ? `\nи ещё ${l.length - 12}` : '') }); };
  for (const [n, z] of [['первом', x], ['втором', y]]) { add('fail', `Не читаются строки в ${n} файле`, z.bad.map(([i, l]) => `Строка ${i}: ${l.slice(0, 80)}`)); add('warn', `Повторяются ключи в ${n} файле`, z.twice); }
  add('fail', 'Нет перевода во втором файле', [...x.map.keys()].filter(k => !y.map.has(k)));
  add('warn', 'Лишние ключи во втором файле', [...y.map.keys()].filter(k => !x.map.has(k)));
  add('fail', 'Не совпадают подстановки вроде %@', [...x.map].filter(([k, v]) => y.map.has(k) && marks(v) !== marks(y.map.get(k))).map(([k]) => k));
  add('warn', 'Пустой перевод', [...y.map].filter(([k, v]) => !v.trim() && x.map.get(k)?.trim()).map(([k]) => k));
  add('warn', 'Текст не переведён', [...x.map].filter(([k, v]) => v.length > 3 && /\p{L}/u.test(v) && y.map.get(k) === v).map(([k]) => k));
  if (!out.length) out.push({ level: 'pass', title: `Всё совпадает, строк: ${x.map.size}` });
  return out;
}
