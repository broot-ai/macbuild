import type { Issue } from './api';
export type Src = { path: string; text: string };
export type Change = { path: string; text: string | null };
const lang = (p: string) => ({ swift: 'swift', ts: 'ts', tsx: 'tsx', js: 'js', jsx: 'jsx', html: 'html', css: 'css', json: 'json', yml: 'yaml', yaml: 'yaml', plist: 'xml' })[p.split('.').pop() ?? ''] ?? '';

export function makeTask(o: { name: string; mode: string; want: string; issues: Issue[]; files: Src[]; all: string[]; fixed: boolean }) {
  const err = o.issues.filter(i => i.level === 'error');
  return [
    `Ты помогаешь с ${o.mode === 'xcode' ? 'iOS-приложением на Swift' : 'сайтом, который собирается в приложение для iPhone'}. Название: ${o.name}.`,
    `\nЗАДАЧА\n${o.want.trim() || 'Исправь ошибки сборки. Больше ничего не меняй.'}`,
    err.length ? `\nОШИБКИ СБОРКИ\n${err.slice(0, 25).map(i => `${i.path}, строка ${i.line}: ${i.text}`).join('\n')}` : '',
    `\nВСЕ ФАЙЛЫ ПРОЕКТА\n${o.all.slice(0, 250).join('\n')}`,
    `\nСОДЕРЖИМОЕ НУЖНЫХ ФАЙЛОВ\n${o.files.map(f => `=== FILE: ${f.path} ===\n\`\`\`${lang(f.path)}\n${f.text.trimEnd()}\n\`\`\``).join('\n\n')}`,
    `\nКАК ОТВЕТИТЬ\nПеред кодом коротко объясни простыми словами, что меняешь. Потом дай каждый изменённый файл ЦЕЛИКОМ, от первой до последней строки, строго в таком виде:\n=== FILE: путь/к/файлу ===\n\`\`\`\nполный код файла\n\`\`\`\nНе сокращай код и не пиши «остальное без изменений»: ответ вставляется в проект автоматически. Файлы без изменений не присылай. Чтобы удалить файл, напиши строку === DELETE: путь ===.`,
    o.fixed ? 'Новые файлы .swift НЕ создавай: они не попадут в проект Xcode. Пиши новый код в существующие файлы.' : '',
    'Если для решения не хватает какого-то файла из списка, не угадывай, а попроси его.',
  ].filter(Boolean).join('\n');
}

const fence = (s: string) => { const m = s.match(/^[^\S\n]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n?^[^\S\n]*\1[^\S\n]*$/m); return m ? m[2] : null; };
export function readAnswer(raw: string, open: string, known: string[]): Change[] {
  const s = raw.replace(/\r\n?/g, '\n'), out = new Map<string, string | null>();
  const put = (p: string, t: string | null) => { p = p.trim().replace(/^[`*"']+|[`*"']+$/g, '').replace(/^\.?\//, ''); if (p) out.set(p, t === null ? null : t.replace(/\s+$/, '') + '\n'); };
  const marks = [...s.matchAll(/^[^\S\n]*[*#\s]*={2,}\s*(FILE|DELETE):\s*(.+?)\s*={2,}[*\s]*$/gm)];
  if (marks.length) { marks.forEach((m, i) => { if (m[1] === 'DELETE') return put(m[2], null); const body = s.slice(m.index! + m[0].length, marks[i + 1]?.index ?? s.length), f = fence(body); put(m[2], f ?? body.trim()); }); return [...out].map(([path, text]) => ({ path, text })); }
  // ИИ не выдержал формат: ищем имя файла рядом с каждым блоком кода
  const blocks = [...s.matchAll(/^[^\S\n]*(`{3,})([^\n]*)\n([\s\S]*?)\n[^\S\n]*\1[^\S\n]*$/gm)], name = /([\w@.+ -]+\/)*[\w@.+-]+\.(swift|tsx?|jsx?|html|css|json|ya?ml|plist|m|h|vue|svelte)\b/;
  for (const b of blocks) {
    const near = [b[2], b[3].split('\n')[0].match(/^\s*(\/\/|#|<!--|\/\*)/) ? b[3].split('\n')[0] : '', s.slice(Math.max(0, b.index! - 160), b.index!).split('\n').filter(x => x.trim()).slice(-1)[0] ?? ''];
    const hit = near.map(x => x.match(name)?.[0].trim()).find(Boolean), full = hit && (known.includes(hit) ? hit : known.filter(k => k.endsWith('/' + hit)).length === 1 ? known.find(k => k.endsWith('/' + hit)) : hit);
    if (full) put(full, b[3]); else if (blocks.length === 1 && open) put(open, b[3]);
  }
  return [...out].map(([path, text]) => ({ path, text }));
}
// Самая частая беда: ИИ прислал кусок вместо целого файла
export function suspicious(text: string, old: string | undefined) {
  if (/(\/\/|\/\*|#|<!--)\s*\.{3}|(\/\/|\/\*|#|<!--)[^\n]*(остальн|без изменений|existing code|rest of|unchanged|same as before|прежний код)/i.test(text)) return 'Похоже, ИИ сократил код и пропустил часть файла. Попросите прислать файл целиком.';
  if (old && old.length > 1500 && text.length < old.length * 0.5) return `Файл стал вдвое короче: было ${old.split('\n').length} строк, стало ${text.split('\n').length}. Проверьте, что ничего нужного не пропало.`;
  const n = (c: string) => text.split(c).length; if (/[{]/.test(text) && Math.abs(n('{') - n('}')) > 1) return 'Не сходятся фигурные скобки. Возможно, ответ оборвался.';
  return '';
}
