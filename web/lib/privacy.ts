import { isDict, type Dict, type Plist } from './plist';
export const REASONS: Record<string, { title: string; rx: RegExp; codes: string[] }> = {
  NSPrivacyAccessedAPICategoryUserDefaults: { title: 'UserDefaults', rx: /\bUserDefaults\b|NSUserDefaults|@AppStorage/, codes: ['CA92.1', '1C8F.1', 'C56D.1', 'AC6B.1'] },
  NSPrivacyAccessedAPICategoryFileTimestamp: { title: 'Даты файлов', rx: /creationDate|modificationDate|contentModificationDateKey|creationDateKey|\bf?stat\(/, codes: ['DDA9.1', 'C617.1', '3B52.1', '0A2A.1'] },
  NSPrivacyAccessedAPICategorySystemBootTime: { title: 'Время работы системы', rx: /systemUptime|mach_absolute_time/, codes: ['35F9.1', '8FFB.1', '3D61.1'] },
  NSPrivacyAccessedAPICategoryDiskSpace: { title: 'Свободное место', rx: /volumeAvailableCapacity|systemFreeSize|systemSize\b|statfs/, codes: ['85F4.1', 'E174.1', '7D9E.1', 'B728.1'] },
  NSPrivacyAccessedAPICategoryActiveKeyboards: { title: 'Список клавиатур', rx: /activeInputModes/, codes: ['3EC4.1', '54BD.1'] },
};
export type Check = { group: 'tech' | 'sign' | 'store'; level: 'pass' | 'warn' | 'fail'; title: string; text: string; fix?: string };
export function checkPrivacy(m: Plist, code = ''): Check[] {
  const out: Check[] = [], add = (level: Check['level'], title: string, text: string, fix?: string) => out.push({ group: 'store', level, title, text, fix });
  if (!isDict(m)) return [{ group: 'store', level: 'fail', title: 'Неверный формат', text: 'В корне Privacy Manifest должен быть словарь.' }];
  const used = (Array.isArray(m.NSPrivacyAccessedAPITypes) ? m.NSPrivacyAccessedAPITypes : []).filter(isDict) as Dict[];
  for (const u of used) {
    const k = String(u.NSPrivacyAccessedAPIType ?? ''), r = Array.isArray(u.NSPrivacyAccessedAPITypeReasons) ? u.NSPrivacyAccessedAPITypeReasons.map(String) : [], known = REASONS[k];
    if (!known) add('fail', 'Неизвестная категория API', k || 'Категория не указана', 'Проверьте название категории в документации Apple.');
    else if (!r.length) add('fail', `${known.title}: нет причины`, 'Категория указана, а код причины нет.', `Добавьте одну из причин: ${known.codes.join(', ')}`);
    else if (r.some(x => !known.codes.includes(x))) add('warn', `${known.title}: незнакомая причина`, r.join(', '), 'Сверьте код с документацией Apple: возможно, он новый.');
    else add('pass', `${known.title}: причина указана`, r.join(', '));
  }
  for (const [k, r] of Object.entries(REASONS)) if (code && r.rx.test(code) && !used.some(u => u.NSPrivacyAccessedAPIType === k)) add('fail', `${r.title}: используется, но не описано`, `Код обращается к этому API, а в манифесте нет ${k}.`, `Добавьте категорию и причину, например ${r.codes[0]}.`);
  if (m.NSPrivacyTracking === true && !(Array.isArray(m.NSPrivacyTrackingDomains) && m.NSPrivacyTrackingDomains.length)) add('warn', 'Слежение без списка доменов', 'NSPrivacyTracking включён, а NSPrivacyTrackingDomains пуст.', 'Перечислите домены или выключите слежение.');
  if (!Array.isArray(m.NSPrivacyCollectedDataTypes)) add('warn', 'Не описаны собираемые данные', 'Нет ключа NSPrivacyCollectedDataTypes.', 'Если данные не собираете, оставьте пустой список.');
  return out;
}
