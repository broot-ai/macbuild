// Бот: весь Coder Verifure в чате. Экраны это RichMessage, живые карточки это виджеты (HTML bubble).
import { Oops, gh, okRepo } from './github.js';
import { listFiles, readFile, saveFiles, versions, restore, starter, importFiles } from './code.js';
import { unzip } from './mcp.js';
import { getBot, call, rich, tgFile, access, join, forget, upgrade } from './telegram.js';
import { explain } from '../web/lib/errors.js';
import { minIos } from '../web/lib/check.js';
import { arrange } from '../web/lib/plan.js';
import { makeTask, readAnswer, suspicious } from '../web/lib/ai.ts';
import { readCrash } from '../web/lib/analyze.ts';
import BASE from './widgets/base.css';
import LIVE from './widgets/live.html';
import DESK from './widgets/desk.html';
import SIGNS from './widgets/signs.html';
import COLOR from './widgets/color.html';

const DAY = 864e5, W = { live: LIVE, desk: DESK, signs: SIGNS, color: COLOR };
const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ago = t => `<tg-time unix="${Math.floor(t / 1000)}" format="r">${new Date(t).toISOString().slice(0, 16).replace('T', ' ')}</tg-time>`;
const size = n => n > 1048576 ? `${(n / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`;
const span = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} с` : `${Math.floor(s / 60)} мин ${s % 60} с`; };
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const NAME = { success: 'Собрано', failure: 'Не собралось', cancelled: 'Остановлено', queued: 'Ждёт Mac', running: 'Собирается' };
const LIVEST = s => s === 'queued' || s === 'running';
const B = (text, callback_data, style) => ({ text, callback_data, ...(style ? { style } : {}) });
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].slice(0, 5).map(x => x.toString(16).padStart(2, '0')).join('');
const PREFS = { ipa: 'IPA файлом', shots: 'Снимки экрана', fail: 'Ошибки сборки', sign: 'Срок подписи' };
const prefsOf = row => ({ ipa: true, shots: true, fail: true, sign: true, ...JSON.parse(row?.prefs || '{}') });

export function makeBot(env, K, D, b) {
  const db = env.DB, open = path => ({ url: `${b.origin}${path}` }), app = (text, path) => ({ text, web_app: open(path) });
  const row1 = (q, ...a) => db.prepare(q).bind(...a).first(), all = async (q, ...a) => (await db.prepare(q).bind(...a).all()).results, exec = (q, ...a) => db.prepare(q).bind(...a).run();
  const setSt = (user, st) => exec('INSERT INTO tgbox (user_id,st) VALUES (?1,?2) ON CONFLICT(user_id) DO UPDATE SET st=?2', user, st ? JSON.stringify(st) : null);
  const getSt = async user => JSON.parse((await row1('SELECT st FROM tgbox WHERE user_id=?', user))?.st || 'null');
  const myProjects = user => all('SELECT p.*, b.id bid, b.status, b.created bc FROM projects p LEFT JOIN builds b ON b.id=(SELECT id FROM builds WHERE project_id=p.id ORDER BY created DESC LIMIT 1) WHERE p.user_id=? AND p.archived=0 ORDER BY COALESCE(b.created,p.updated) DESC', user);
  const project = async (user, id) => { const p = await row1('SELECT * FROM projects WHERE id=? AND user_id=?', String(id), user); if (!p) throw new Oops(404, 'Этого проекта уже нет.'); return { ...JSON.parse(p.settings), id: p.id, repo: p.repo }; };
  const build = async (user, id) => { const x = await row1('SELECT * FROM builds WHERE id=? AND user_id=?', String(id), user); if (!x) throw new Oops(404, 'Этой сборки уже нет.'); return x; };
  const nameOf = p => JSON.parse(p.settings).name;

  // ---------- виджеты ----------
  const widget = (chat, kind, data, kb) => call(env, b, 'sendWidget', { chat_id: chat, html: `<style>${BASE}</style>${W[kind]}`, allow_queries: kind !== 'color', ...(data ? { chat_data: JSON.stringify(data) } : {}), ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) });
  const liveData = s => {
    const now = Math.floor(Date.now() / 1000), sec = t => Math.floor(t / 1000);
    const steps = (s.steps || []).filter(x => x.result !== 'skipped'), w = steps.find(x => x.status === 'in_progress')?.name;
    const d = { v: now, n: cut(s.name || '', 40), k: s.num, o: s.id, j: s.project, s: s.status === 'success' ? 's' : s.status[0], c: sec(s.created), p: steps.map(x => (x.status === 'in_progress' ? 'w' : x.result === 'success' ? 'd' : x.result ? 'e' : '_')).join('').slice(0, 24), a: s.attempt || 1, i: s.files?.ipa ? 1 : 0, g: s.files?.screens ? 1 : 0 };
    if (s.started) d.b = sec(Date.parse(s.started)); if (s.finished) d.f = sec(s.finished);
    if (w) d.w = w; if (s.why) { d.e = cut(s.why.title, 80); d.h = cut(s.why.text || '', 160); }
    return d;
  };
  async function sendLive(user, chat, s) {
    const d = liveData(s), r = await widget(chat, 'live', d);
    if (!r.ok) return false;
    await exec('INSERT OR REPLACE INTO live (build_id,user_id,chat,mid,data) VALUES (?,?,?,?,?)', s.id, user, chat, r.result.message_id, '');
    return true;
  }
  async function pushLive(s) {
    const l = await row1('SELECT * FROM live WHERE build_id=?', s.id); if (!l) return;
    const d = liveData(s), same = JSON.stringify({ ...d, v: 0 });
    if (same !== l.data) { await exec('UPDATE live SET data=? WHERE build_id=?', same, s.id); await call(env, b, 'editMessageWidgetData', { chat_id: l.chat, message_id: l.mid, chat_data: JSON.stringify(d) }); }
    if (!LIVEST(s.status)) await exec('DELETE FROM live WHERE build_id=?', s.id);
  }
  const deskData = async user => { const l = await myProjects(user); return { v: Math.floor(Date.now() / 1000), l: l.slice(0, 7).map(p => [p.id, cut(nameOf(p), 24), p.status ? (p.status === 'success' ? 's' : p.status[0]) : '']), m: Math.max(0, l.length - 7) }; };
  const signData = async user => ({ v: Math.floor(Date.now() / 1000), l: (await all('SELECT * FROM remind WHERE user_id=? ORDER BY at LIMIT 5', user)).map(r => [r.build_id, cut(r.name, 28), Math.floor((r.at + DAY) / 1000)]) });

  // ---------- экраны ----------
  const back = B('Меню', 'm');
  const S = {
    async m({ user, login }) {
      const l = await myProjects(user), kb = [];
      for (let i = 0; i < Math.min(l.length, 6); i += 2) kb.push(l.slice(i, Math.min(i + 2, 6)).map(p => B(cut(nameOf(p), 28), `p:${p.id}`)));
      if (l.length > 6) kb.push([B(`Все проекты: ${l.length}`, 'ps:0')]);
      kb.push([B('Новый проект', 'n:0', 'primary'), B('Пульт', 'w:desk')], [B('Сборки', 'bs'), B('Подписи', 'w:signs')], [B('Инструменты', 'tl'), B('Настройки', 'se')], [app('Открыть студию', '/')]);
      return [`<h2>Coder Verifure</h2><p>${l.length ? 'Выберите проект или действие.' : `Привет, ${e(login)}! Начните с нового проекта: подойдёт и пустой репозиторий.`}</p>${l.length ? `<table compact><tr><th>Проект</th><th>Последняя сборка</th></tr>${l.slice(0, 6).map(p => `<tr><td>${e(cut(nameOf(p), 24))}</td><td>${p.status ? `${NAME[p.status]}, ${ago(p.bc)}` : 'Ещё не было'}</td></tr>`).join('')}</table>` : ''}`, kb];
    },
    async ps({ user }, at) {
      const l = await myProjects(user), i = +at || 0;
      return [`<h3>Все проекты</h3><p>Всего: ${l.length}</p>`, [...l.slice(i, i + 8).map(p => [B(cut(nameOf(p), 40), `p:${p.id}`)]), [...(i ? [B('Назад', `ps:${i - 8}`)] : []), ...(l.length > i + 8 ? [B('Дальше', `ps:${i + 8}`)] : [])], [back]].filter(r => r.length)];
    },
    async p({ user }, id) {
      const p = await project(user, id), l = await row1('SELECT * FROM builds WHERE project_id=? AND user_id=? ORDER BY created DESC LIMIT 1', p.id, user), on = l && LIVEST(l.status);
      return [`<h2>${e(p.name)}</h2><table compact><tr><td>Репозиторий</td><td>${e(p.repo)}</td></tr><tr><td>Тип</td><td>${{ xcode: 'Приложение на Swift', repo: 'Сайт из репозитория', url: 'Сайт по адресу' }[p.mode]}</td></tr><tr><td>Последняя сборка</td><td>${l ? `${NAME[l.status]}, ${ago(l.created)}` : 'Ещё не было'}</td></tr></table>`,
        [on ? [B('Смотреть сборку', `v:${l.id}`, 'primary')] : [B('Собрать', `r:${p.id}`, 'primary'), B('Только IPA, быстрее', `rf:${p.id}`)], ...(on ? [] : [[B('Живой iPhone: нажимать самому', `lv:${p.id}`)]]), [B('Код', `f:${p.id}`), B('Сборки', `h:${p.id}`), B('Версии', `vs:${p.id}`)], [app('Открыть в студии', `/studio/?p=${p.id}`)], [back]]];
    },
    async bs({ user }) { return history(await all('SELECT * FROM builds WHERE user_id=? ORDER BY created DESC LIMIT 10', user), 'Последние сборки', [back]); },
    async h({ user }, id) { const p = await project(user, id); return history(await all('SELECT * FROM builds WHERE user_id=? AND project_id=? ORDER BY created DESC LIMIT 10', user, p.id), e(p.name), [B('К проекту', `p:${p.id}`)]); },
    async b(c, id) {
      const s = await D.buildState(env, await c.me(), id), steps = (s.steps || []).filter(x => x.result !== 'skipped'), kb = [];
      if (LIVEST(s.status) && s.sim?.live) kb.push([app('Открыть живой iPhone', `/live/?id=${id}`), B('Остановить', `x:${id}`, 'danger')]);
      else if (LIVEST(s.status)) kb.push([B('Смотреть ход', `v:${id}`, 'primary'), B('Остановить', `x:${id}`, 'danger')]);
      if (s.files?.ipa) kb.push([B('Прислать IPA', `i:${id}`, 'primary'), app('Установить', `/builds/?id=${id}&install=1`)]);
      if (s.files?.screens) kb.push([B('Снимки экрана', `c:${id}`)]);
      if (s.status === 'failure') kb.push([B('Задача для ИИ', `a:${id}`, 'primary'), B('Журнал', `l:${id}`)]);
      if (!LIVEST(s.status)) kb.push([B('Собрать снова', `r:${s.project}`)]);
      kb.push([B('К проекту', `p:${s.project}`), back]);
      const errs = (s.issues || []).filter(i => i.level === 'error');
      return [`<h3>${e(s.name)}, сборка №${s.num}</h3><p><b>${NAME[s.status]}</b>, начата ${ago(s.created)}${s.finished ? `, заняла ${span(s.finished - (s.started ? Date.parse(s.started) : s.created))}` : ''}</p>${s.why ? `<blockquote><b>${e(s.why.title)}</b><br>${e(s.why.text)}</blockquote>` : ''}${errs.length ? `<h4>Где ошибки</h4><ol>${errs.slice(0, 8).map(i => `<li><code>${e(i.path.split('/').pop())}:${i.line}</code> ${e(cut(i.text, 200))}</li>`).join('')}</ol>` : ''}${steps.length ? `<details><summary>Шаги</summary><table compact>${steps.map(x => `<tr><td>${e(x.name)}</td><td>${x.status === 'in_progress' ? 'идёт' : x.result === 'success' ? (x.from && x.to ? span(x.to - x.from) : 'готово') : x.result ? 'ошибка' : ''}</td></tr>`).join('')}</table></details>` : ''}`, kb];
    },
    async f(c, id, h) {
      const p = await project(c.user, id), { files } = await listFiles(env, await c.me(), p.repo), dirs = new Set(files.flatMap(f => { const a = f.path.split('/').slice(0, -1); return a.map((_, i) => a.slice(0, i + 1).join('/')); }));
      let dir = '';
      if (h) { for (const d of dirs) if (await hash(d) === h) dir = d; if (!dir) for (const f of files) if (await hash(f.path) === h) return showFile(c, p, f); }
      const pre = dir ? dir + '/' : '', here = [...[...dirs].filter(d => d.startsWith(pre) && !d.slice(pre.length).includes('/') && d !== dir).sort().map(d => ['/', d]), ...files.filter(f => f.path.startsWith(pre) && !f.path.slice(pre.length).includes('/')).map(f => ['', f.path])];
      const kb = []; for (const [k, path] of here.slice(0, 40)) kb.push(B(cut(path.slice(pre.length), 28) + k, `f:${p.id}:${await hash(path)}`));
      const rows = []; for (let i = 0; i < kb.length; i += 2) rows.push(kb.slice(i, i + 2));
      const up = dir.includes('/') ? `f:${p.id}:${await hash(dir.split('/').slice(0, -1).join('/'))}` : `f:${p.id}`;
      return [`<h3>${e(p.name)}</h3><p><code>${e(dir || 'Корень проекта')}</code></p>${files.length ? '' : '<p>Репозиторий пустой. Пришлите сюда ZIP с кодом.</p>'}${here.length > 40 ? `<p>Показаны первые 40 из ${here.length}. Остальные в студии.</p>` : ''}<footer>Можно прислать сюда ZIP, отдельный файл или ответ ИИ: разложу по местам.</footer>`,
        [...rows, [B('Новый файл', `nf:${p.id}`), ...(dir ? [B('Папка выше', up)] : [])], [app('Открыть в студии', `/studio/?p=${p.id}`)], [B('К проекту', `p:${p.id}`)]]];
    },
    async vs(c, id) {
      const p = await project(c.user, id), l = (await versions(env, await c.me(), p.repo)).slice(0, 8);
      return [`<h3>Версии: ${e(p.name)}</h3>${l.length ? `<ol>${l.map((v, i) => `<li>${e(cut(v.message, 90))}<br>${ago(v.at)}${i ? '' : ', текущая'}</li>`).join('')}</ol><p>Чтобы вернуться назад, нажмите номер версии.</p>` : '<p>Версий пока нет.</p>'}`, [...(l.length > 1 ? [l.slice(1).map((v, i) => B(String(i + 2), `vr:${p.id}:${v.sha}`))] : []), [B('К проекту', `p:${p.id}`)]]];
    },
    async vr({ user }, id, sha) { const p = await project(user, id); return [`<h3>Вернуть версию?</h3><p>Весь код «${e(p.name)}» станет таким, каким был тогда. Текущая версия останется в списке, к ней можно вернуться.</p>`, [[B('Вернуть', `vy:${id}:${sha}`, 'danger'), B('Отмена', `vs:${id}`)]]]; },
    async n(c, at) {
      const l = await D.repos(env, await c.me()), i = +at || 0, kb = [];
      for (const r of l.slice(i, i + 8)) kb.push([B(cut(r.full.split('/')[1], 40) + (r.private ? ' (закрытый)' : ''), `nr:${await hash(r.full)}`)]);
      kb.push([...(i ? [B('Назад', `n:${i - 8}`)] : []), ...(l.length > i + 8 ? [B('Дальше', `n:${i + 8}`)] : [])], [{ text: 'Создать репозиторий', url: 'https://github.com/new' }, { text: 'Открыть доступ', url: await D.installUrl(env) }], [back]);
      return [`<h3>Новый проект</h3><p>${l.length ? 'Выберите репозиторий. Репозиторий это папка с кодом на GitHub, подойдёт и пустой.' : 'Открытых репозиториев нет. Создайте репозиторий, затем откройте к нему доступ.'}</p>`, kb.filter(r => r.length)];
    },
    async se({ user }) {
      const p = prefsOf(await row1('SELECT prefs FROM tgbox WHERE user_id=?', user));
      return ['<h3>Что присылать</h3><p>Нажмите, чтобы включить или выключить.</p>', [...Object.entries(PREFS).map(([k, t]) => [B(`${p[k] ? '✓ ' : ''}${t}${p[k] ? '' : ': выключено'}`, `t:${k}`, p[k] ? 'success' : undefined)]), [B('Отвязать Telegram', 'off', 'danger')], [back]]];
    },
    async off() { return ['<h3>Отвязать Telegram?</h3><p>Сообщения прекратятся, доступ бота к GitHub удалится. Сайт попросит привязать бота снова.</p>', [[B('Отвязать', 'offy', 'danger'), B('Отмена', 'se')]]]; },
    async tl() {
      return ['<h3>Инструменты</h3><p>Пришлите прямо сюда:</p><ul><li>журнал сборки или текст с ошибкой: объясню причину</li><li>отчёт о сбое <code>.ips</code>: скажу, почему приложение закрылось</li><li>ZIP с кодом: разложу файлы в проект</li><li>ответ ИИ с кодом: вставлю в проект</li></ul><p>Остальное открывается в приложении.</p>',
        [[B('Цвет для Swift', 'w:color', 'primary')], [app('project.yml', '/toolkit/?tool=project'), app('Задание для ИИ', '/toolkit/?tool=prompt')], [app('JSON в Swift', '/toolkit/?tool=codable'), app('Иконка', '/toolkit/?tool=icon')], [app('Все инструменты', '/toolkit/')], [back]]];
    },
    async he() {
      return [`<h2>Как всё устроено</h2><p>Вы пишете код, Mac на GitHub собирает приложение, я присылаю готовый IPA. IPA это файл приложения для iPhone.</p>
<details open><summary>Собрать приложение</summary><ol><li>Меню, «Новый проект», выберите репозиторий.</li><li>Нажмите «Собрать». Появится живая карточка с ходом сборки.</li><li>IPA придёт сюда файлом.</li></ol></details>
<details><summary>Поставить IPA на iPhone</summary><ol><li>Нажмите на файл, «Поделиться», «Сохранить в Файлы».</li><li>Включите Loopback в WireGuard, другой VPN выключите.</li><li>Откройте a-Shell mini, наберите <code>siboot</code>.</li><li>Выберите Custom .ipa, Choose an IPA и свой файл, затем Install.</li></ol><p>Подпись с бесплатным Apple ID работает 7 дней. Нажмите «Уже поставил» под файлом, и я напомню.</p></details>
<details><summary>Править код с ИИ</summary><ol><li>После ошибки нажмите «Задача для ИИ» и отправьте файл в ChatGPT или Claude.</li><li>Ответ пришлите сюда текстом. Длинный лучше файлом <code>.txt</code>.</li><li>Я покажу, что изменится, и сохраню после вашего «да».</li></ol></details>
<details><summary>Прислать свой код</summary><p>Отправьте ZIP или отдельный файл и выберите проект.</p></details>
<footer>Пароли, коды и ключи сюда не присылайте: они не нужны.</footer>`, [[app('Подробные инструкции', '/guide/')], [{ text: 'Спросить человека', url: 'https://t.me/verifure' }], [back]]];
    },
  };
  function history(l, title, foot) {
    const kb = []; for (let i = 0; i < l.length; i += 5) kb.push(l.slice(i, i + 5).map((x, k) => B(String(i + k + 1), `b:${x.id}`)));
    return [`<h3>${title}</h3>${l.length ? `<table compact><tr><th>№</th><th>Проект</th><th>Итог</th></tr>${l.map((x, i) => `<tr><td>${i + 1}</td><td>${e(cut(x.name, 22))}</td><td>${NAME[x.status]}, ${ago(x.created)}</td></tr>`).join('')}</table>` : '<p>Сборок пока нет.</p>'}`, [...kb, foot]];
  }
  async function showFile(c, p, f) {
    const h = await hash(f.path), dir = f.path.includes('/') ? `f:${p.id}:${await hash(f.path.split('/').slice(0, -1).join('/'))}` : `f:${p.id}`, foot = [[B('К файлам', dir), B('К проекту', `p:${p.id}`)]];
    if (!f.text) return [`<h3>${e(f.path.split('/').pop())}</h3><p>${size(f.size)}. Это не текст, посмотреть его здесь нельзя.</p>`, foot];
    const { text } = await readFile(env, await c.me(), p.repo, f.sha), lang = { swift: 'swift', yml: 'yaml', yaml: 'yaml', json: 'json', html: 'html', css: 'css', js: 'javascript', ts: 'typescript', md: 'markdown', plist: 'xml' }[f.path.split('.').pop()] || '', short = text.length > 9000;
    return [`<h4>${e(f.path)}</h4><pre><code${lang ? ` class="language-${lang}"` : ''}>${e(short ? text.slice(0, 9000) : text)}</code></pre>${short ? '<p>Показано начало. Целиком: «Файлом» или в студии.</p>' : ''}`, [[B('Заменить', `fe:${p.id}:${h}`, 'primary'), B('Файлом', `fd:${p.id}:${h}`), B('Удалить', `fx:${p.id}:${h}`, 'danger')], ...foot]];
  }
  const findFile = async (c, id, h) => { const p = await project(c.user, id), { files } = await listFiles(env, await c.me(), p.repo); for (const f of files) if (await hash(f.path) === h) return { p, f }; throw new Oops(404, 'Этого файла уже нет.'); };
  const doc = async (chat, name, text, caption, kb) => { const f = new FormData(); f.set('chat_id', String(chat)); f.set('document', new File([text], name)); if (caption) { f.set('caption', caption); f.set('parse_mode', 'HTML'); } if (kb) f.set('reply_markup', JSON.stringify({ inline_keyboard: kb })); return call(env, b, 'sendDocument', f); };

  // ---------- действия ----------
  const say = (c, html, kb) => rich(env, b, c.chat, html, kb, { user: c.user });
  const show = async (c, name, ...a) => { const [html, kb] = await S[name](c, ...a); return rich(env, b, c.chat, html, kb, { edit: c.mid, user: c.user }); };
  async function run(c, id, fast) {
    const p = await project(c.user, id), me = await c.me(), r = await D.startBuild(env, me, { project: p.id, sim: fast ? { ...(p.sim || {}), fast: true } : { ...(p.sim || {}), fast: false } }), s = await D.buildState(env, me, r.id).catch(() => ({ id: r.id, name: p.name, project: p.id, status: 'queued', created: Date.now() }));
    if (!await sendLive(c.user, c.chat, s)) await say(c, `<p><b>${e(p.name)}</b>: сборка запущена. Напишу, когда IPA будет готов.</p>`, [[B('Как идёт', `b:${r.id}`)]]);
    return r;
  }
  async function sendIpa(c, id, note) {
    const me = await c.me(), x = await build(c.user, id), kb = [[B('Уже поставил, напомнить о подписи', `g:${id}`)], [app('Как установить', `/builds/?id=${id}&install=1`)]];
    const r = await D.openIpa(env, me, id), n = +r.headers.get('content-length');
    // Telegram принимает от бота файлы до 50 МБ, но в памяти сервера помещается меньше
    if (n <= 40e6) {
      const f = new FormData(), file = `${(x.name || 'app').replace(/[\\/:*?"<>|]/g, '')}.ipa`;
      f.set('chat_id', String(c.chat)); f.set('document', new File([await r.arrayBuffer()], file, { type: 'application/octet-stream' })); f.set('caption', `<b>${e(x.name)}</b>: ${note || 'готовый IPA'}, ${size(n)}\nСохраните в «Файлы» и поставьте через siboot.`); f.set('parse_mode', 'HTML'); f.set('reply_markup', JSON.stringify({ inline_keyboard: kb }));
      if ((await call(env, b, 'sendDocument', f)).ok) return;
    } else r.body?.cancel().catch(() => {});
    await say(c, `<p><b>${e(x.name)}</b>: IPA готов, ${size(n)}.</p><p>Файл слишком большой для чата, скачайте его в приложении.</p>`, kb);
  }
  async function sendShots(c, id) {
    const x = await build(c.user, id), z = await unzip(await (await D.file(env, await c.me(), id, 'preview')).arrayBuffer()), names = Object.keys(z).filter(n => /^\d+\.jpg$/.test(n)).sort((p, q) => parseInt(p) - parseInt(q)).slice(0, 10);
    if (!names.length) throw new Oops(404, 'Снимков нет: симулятор не запустился. На IPA это не влияет.');
    const f = new FormData(); f.set('chat_id', String(c.chat));
    if (names.length === 1) { f.set('photo', new File([z[names[0]]], '1.jpg', { type: 'image/jpeg' })); f.set('caption', x.name); return call(env, b, 'sendPhoto', f); }
    f.set('media', JSON.stringify(names.map((n, i) => ({ type: 'photo', media: `attach://s${i}`, ...(i ? {} : { caption: x.name }) })))); names.forEach((n, i) => f.set(`s${i}`, new File([z[n]], n, { type: 'image/jpeg' })));
    return call(env, b, 'sendMediaGroup', f);
  }
  async function sendTask(c, id) {
    const me = await c.me(), s = await D.buildState(env, me, id), p = await project(c.user, s.project), { files } = await listFiles(env, me, p.repo), errs = (s.issues || []).filter(i => i.level === 'error');
    let want = [...new Set(errs.map(i => i.path))].map(x => files.find(f => f.path === x && f.text)).filter(Boolean).slice(0, 6);
    if (!want.length) want = files.filter(f => f.text && /(^|\/)(project\.yml|\w*App\.swift|ContentView\.swift|package\.json|index\.html)$/.test(f.path)).slice(0, 4);
    const src = await Promise.all(want.map(async f => ({ path: f.path, text: (await readFile(env, me, p.repo, f.sha)).text })));
    const text = makeTask({ name: p.name, mode: p.mode, want: errs.length ? '' : `Сборка упала: ${s.why?.title || ''}. ${s.why?.text || ''} Исправь причину.`, issues: errs, files: src, all: files.filter(f => f.text).map(f => f.path), fixed: false });
    await setSt(c.user, { k: 'answer', p: p.id });
    await doc(c.chat, 'Задача для ИИ.txt', text, `<b>${e(p.name)}</b>: ошибка и нужный код внутри.\n\n1. Отправьте этот файл в ChatGPT, Claude или другой ИИ.\n2. Ответ пришлите сюда. Длинный лучше файлом .txt.\n3. Я покажу изменения и сохраню их.`);
  }
  // Изменения всегда сначала показываем, а сохраняем после нажатия
  async function propose(c, id, changes) {
    const p = await project(c.user, id), { files } = await listFiles(env, await c.me(), p.repo), has = new Map(files.map(f => [f.path, f])), warn = [];
    changes = changes.filter(x => x.text !== null || has.has(x.path));
    if (!changes.length) throw new Oops(400, 'Не нашёл в сообщении файлов для сохранения.');
    if (changes.length > 40 || JSON.stringify(changes).length > 6e5) throw new Oops(400, 'Слишком много кода за один раз. Вставьте ответ в студии.');
    for (const x of changes) { const f = has.get(x.path); if (x.text !== null && f?.text) { const w = suspicious(x.text, (await readFile(env, await c.me(), p.repo, f.sha)).text); if (w) warn.push(`<b>${e(x.path.split('/').pop())}</b>: ${e(w)}`); } }
    await setSt(c.user, { k: 'save', p: p.id, files: changes.map(x => ({ ...x, was: has.get(x.path)?.sha ?? null })) });
    await say(c, `<h3>Сохранить в «${e(p.name)}»?</h3><ul>${changes.slice(0, 20).map(x => `<li>${x.text === null ? 'Удалить' : has.has(x.path) ? 'Изменить' : 'Создать'} <code>${e(x.path)}</code></li>`).join('')}</ul>${warn.length ? `<blockquote>${warn.slice(0, 4).join('<br>')}</blockquote>` : ''}`, [[B('Сохранить и собрать', 'sv:1', 'primary'), B('Только сохранить', 'sv:0')], [B('Отмена', 'cx')]]);
  }
  async function fromZip(c, id, z) {
    const p = await project(c.user, id), me = await c.me(), box = await unzip(await tgFile(env, b, z.id, 12e6)), { files, skipped, secrets } = arrange(Object.keys(box).map(name => ({ name })));
    if (!files.length) throw new Oops(400, 'В архиве нет подходящих файлов.');
    const text = [], heavy = [], dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    for (const f of files) { const d = box[f.e.name]; let t = null; if (d.byteLength < 5e5) try { t = dec.decode(d); if (t.includes('\0')) t = null; } catch {} t === null ? heavy.push([f.path, d]) : text.push({ path: f.path, text: t }); }
    if (files.length > 400 || heavy.length > 25) throw new Oops(400, `В архиве ${files.length} файлов, картинок и других нетекстовых: ${heavy.length}. Для чата это много, загрузите его в студии: «Код», «Загрузить ZIP».`);
    for (const [path, d] of heavy) { const r = await gh(env, me.t, `/repos/${p.repo}/git/blobs`, { method: 'POST', body: { encoding: 'base64', content: Buffer.from(d).toString('base64') } }); if (!r.ok) throw new Oops(502, 'GitHub не принял файл из архива. Попробуйте через минуту.'); text.push({ path, sha: (await r.json()).sha }); }
    await importFiles(env, me, { repo: p.repo, files: text, last: true, name: z.name });
    await setSt(c.user, null);
    await say(c, `<p><b>Готово.</b> В «${e(p.name)}» загружено файлов: ${files.length}.</p>${skipped ? `<p>Лишних пропущено: ${skipped}.</p>` : ''}${secrets.length ? `<blockquote>Не загрузил файлы с ключами: ${e(secrets.slice(0, 3).join(', '))}. На GitHub их хранить опасно.</blockquote>` : ''}`, [[B('Собрать', `r:${p.id}`, 'primary'), B('Код', `f:${p.id}`)], [B('Вернуть как было', `vs:${p.id}`)]]);
  }
  const pick = async (c, title, act) => { const l = await myProjects(c.user); if (!l.length) return say(c, '<p>Проектов ещё нет. Сначала создайте проект.</p>', [[B('Новый проект', 'n:0', 'primary')]]); return say(c, `<p>${title}</p>`, [...l.slice(0, 10).map(p => [B(cut(nameOf(p), 40), `${act}:${p.id}`)]), [B('Отмена', 'cx')]]); };
  async function remindAt(c, id) {
    const x = await row1('SELECT build_id, name FROM remind WHERE build_id=? AND user_id=?', String(id), c.user) || await build(c.user, id), key = x.build_id || x.id;
    await exec('INSERT INTO remind (build_id,user_id,name,at) VALUES (?,?,?,?) ON CONFLICT(build_id) DO UPDATE SET at=excluded.at, sent=NULL', key, c.user, x.name, Date.now() + 6 * DAY);
    // У одного приложения одно напоминание: новая установка заменяет старую
    await exec('DELETE FROM remind WHERE user_id=? AND build_id<>? AND build_id IN (SELECT id FROM builds WHERE project_id=(SELECT project_id FROM builds WHERE id=?))', c.user, key, key);
  }
  const A = {
    async w(c, kind) { const d = kind === 'desk' ? await deskData(c.user) : kind === 'signs' ? await signData(c.user) : null; if (!W[kind]) return; if (!(await widget(c.chat, kind, d)).ok) await say(c, kind === 'signs' ? `<h3>Подписи</h3>${d.l.length ? `<ul>${d.l.map(x => `<li>${e(x[1])}: до ${ago(x[2] * 1000)}</li>`).join('')}</ul>` : '<p>Пока пусто.</p>'}` : '<p>Карточка не открылась. Обновите Telegram.</p>', [[back]]); },
    async r(c, id) { await run(c, id, false); }, async rf(c, id) { await run(c, id, true); },
    async lv(c, id) {
      const p = await project(c.user, id), r = await D.startBuild(env, await c.me(), { project: p.id, live: true });
      await say(c, `<p><b>${e(p.name)}</b>: включаю iPhone на Mac. Обычно это 5–12 минут.</p><p>Напишу, когда можно будет нажимать. Показ длится до 15 минут.</p>`, [[app('Открыть', `/live/?id=${r.id}`)], [B('Отменить', `x:${r.id}`)]]);
    },
    async v(c, id) { if (!await sendLive(c.user, c.chat, await D.buildState(env, await c.me(), id))) await show(c, 'b', id); },
    async x(c, id) { await D.stop(env, await c.me(), id); await say(c, '<p>Останавливаю сборку.</p>', [[B('К сборке', `b:${id}`)]]); },
    async i(c, id) { await call(env, b, 'sendChatAction', { chat_id: c.chat, action: 'upload_document' }); await sendIpa(c, id); },
    async c(c, id) { await call(env, b, 'sendChatAction', { chat_id: c.chat, action: 'upload_photo' }); await sendShots(c, id); },
    async a(c, id) { await sendTask(c, id); },
    async l(c, id) { const s = await D.buildState(env, await c.me(), id); if (!s.log) throw new Oops(404, 'Журнала нет: он бывает только у сборок с ошибкой.'); await doc(c.chat, 'Журнал.txt', s.log, `<b>${e(s.name)}</b>: последние строки журнала`); },
    async g(c, id) { await remindAt(c, id); return 'Напомню через 6 дней'; },
    async nr(c, h) {
      const me = await c.me(); let repo; for (const r of await D.repos(env, me)) if (await hash(r.full) === h) repo = r.full;
      if (!repo) throw new Oops(404, 'Репозиторий не найден. Откройте к нему доступ.');
      const d = await D.detect(env, me, repo), name = repo.split('/')[1].slice(0, 30);
      if (d.empty) { await setSt(c.user, { k: 'repo', repo }); return void await rich(env, b, c.chat, `<h3>${e(name)}</h3><p>Репозиторий пустой. С чего начнём?</p>`, [[B('Чистое приложение', 'ns', 'primary')], [B('У меня есть ZIP', 'nz')], [B('Отмена', 'n:0')]], { edit: c.mid }); }
      if (!d.mode) throw new Oops(400, d.note);
      const r = await D.saveProject(env, me, { repo, name, mode: d.mode, root: d.root || '' }); await show(c, 'p', r.id);
    },
    async ns(c) { const st = await getSt(c.user); if (!okRepo(st?.repo)) throw new Oops(409, 'Выберите репозиторий ещё раз.'); await setSt(c.user, { ...st, k: 'name' }); await say(c, '<p>Напишите название приложения, как на экране iPhone. До 30 символов.</p>', [[B('Отмена', 'cx')]]); },
    async nz(c) { const st = await getSt(c.user); if (!okRepo(st?.repo)) throw new Oops(409, 'Выберите репозиторий ещё раз.'); await setSt(c.user, { ...st, k: 'zip' }); await say(c, '<p>Пришлите ZIP с кодом, до 12 МБ. Разложу файлы по папкам и создам проект.</p>', [[B('Отмена', 'cx')]]); },
    async nf(c, id) { const p = await project(c.user, id); await setSt(c.user, { k: 'path', p: p.id }); await say(c, '<p>Напишите путь нового файла, например <code>App/SettingsView.swift</code>. Папки создадутся сами.</p>', [[B('Отмена', 'cx')]]); },
    async fe(c, id, h) { const { p, f } = await findFile(c, id, h); await setSt(c.user, { k: 'code', p: p.id, path: f.path }); await say(c, `<p>Пришлите новый код файла <code>${e(f.path)}</code> целиком: сообщением или файлом.</p>`, [[B('Отмена', 'cx')]]); },
    async fd(c, id, h) { const { p, f } = await findFile(c, id, h); await doc(c.chat, f.path.split('/').pop(), (await readFile(env, await c.me(), p.repo, f.sha)).text, e(f.path)); },
    async fx(c, id, h) { const { p, f } = await findFile(c, id, h); await propose(c, p.id, [{ path: f.path, text: null }]); },
    async sv(c, go) {
      const st = await getSt(c.user); if (st?.k !== 'save') throw new Oops(409, 'Эти изменения уже сохранены или отменены.');
      const p = await project(c.user, st.p); await saveFiles(env, await c.me(), p.repo, { files: st.files, message: `Из Telegram: ${st.files.map(f => f.path.split('/').pop()).slice(0, 3).join(', ')}` }); await setSt(c.user, null);
      await rich(env, b, c.chat, `<p><b>Сохранено в «${e(p.name)}».</b> Файлов: ${st.files.length}.</p>`, [...(go === '1' ? [] : [[B('Собрать', `r:${p.id}`, 'primary')]]), [B('К проекту', `p:${p.id}`), B('Вернуть как было', `vs:${p.id}`)]], { edit: c.mid });
      if (go === '1') await run(c, p.id, false);
    },
    async z(c, id) { const st = await getSt(c.user); if (st?.k !== 'file') throw new Oops(409, 'Пришлите файл ещё раз.'); await fromFile(c, id, st.file); },
    async an(c, id) { const st = await getSt(c.user); if (st?.k !== 'text') throw new Oops(409, 'Пришлите ответ ИИ ещё раз.'); const { files } = await listFiles(env, await c.me(), (await project(c.user, id)).repo); await propose(c, id, readAnswer(st.text, '', files.map(f => f.path))); },
    async vy(c, id, sha) { const p = await project(c.user, id); await restore(env, await c.me(), p.repo, sha); await rich(env, b, c.chat, `<p><b>Версия возвращена.</b> Соберите «${e(p.name)}» заново.</p>`, [[B('Собрать', `r:${p.id}`, 'primary'), B('К проекту', `p:${p.id}`)]], { edit: c.mid }); },
    async t(c, k) { if (!PREFS[k]) return; const p = prefsOf(await row1('SELECT prefs FROM tgbox WHERE user_id=?', c.user)); p[k] = !p[k]; await exec('INSERT INTO tgbox (user_id,prefs) VALUES (?1,?2) ON CONFLICT(user_id) DO UPDATE SET prefs=?2', c.user, JSON.stringify(p)); await show(c, 'se'); },
    async offy(c) { await forget(env, c.user); await rich(env, b, c.chat, '<p><b>Telegram отвязан.</b> Чтобы вернуть бота, откройте сайт и привяжите его снова.</p>', [[app('Открыть сайт', '/')]], { edit: c.mid }); },
    async cx(c) { await setSt(c.user, null); await show(c, 'm'); },
  };
  async function fromFile(c, id, f) {
    if (/\.zip$/i.test(f.name)) return fromZip(c, id, f);
    const p = await project(c.user, id), text = new TextDecoder().decode(await tgFile(env, b, f.id, 6e5)); if (text.includes('\0')) throw new Oops(400, 'Это не текстовый файл. Картинки добавляйте в ZIP или через студию.');
    const { files } = await listFiles(env, await c.me(), p.repo), paths = files.map(x => x.path), ans = /={2,}\s*(FILE|DELETE):/.test(text) ? readAnswer(text, '', paths) : null;
    if (ans?.length) return propose(c, id, ans);
    const same = paths.filter(x => x.split('/').pop() === f.name), path = same.length === 1 ? same[0] : files.some(x => x.path.startsWith('App/')) ? `App/${f.name}` : f.name;
    await propose(c, id, [{ path, text }]);
  }
  // Telegram превращает ``` в оформление. Возвращаем кавычки, чтобы понять, где код
  const fenced = m => { let t = m.text ?? '', out = '', at = 0; for (const x of (m.entities || []).filter(x => x.type === 'pre')) { out += t.slice(at, x.offset).replace(/([^\n])$/, '$1\n') + '```' + (x.language || '') + '\n' + t.slice(x.offset, x.offset + x.length) + '\n```\n'; at = x.offset + x.length; } return out + t.slice(at).replace(/^\n/, ''); };
  async function message(c, m) {
    const text = m.text ?? '', cmd = /^\/([a-z]+)/.exec(text)?.[1], f = m.document;
    if (cmd) {
      if (!['start', 'menu'].includes(cmd)) await setSt(c.user, null);
      if (cmd === 'run') { const l = await myProjects(c.user); return l.length === 1 ? run(c, l[0].id, false) : pick(c, 'Что собрать?', 'r'); }
      if (cmd === 'desk' || cmd === 'signs') return A.w(c, cmd);
      if (cmd === 'stop') return show(c, 'off');
      if (cmd === 'stats' && String(c.user) === await D.admin(env)) { const s = await row1("SELECT (SELECT COUNT(*) FROM users) u, (SELECT COUNT(*) FROM tg WHERE chat IS NOT NULL) t, COUNT(*) b, COALESCE(SUM(status='success'),0) ok, COALESCE(SUM(status='failure'),0) bad FROM builds WHERE created>?", Date.now() - 7 * DAY); return say(c, `<h3>Сервис</h3><table compact><tr><td>Людей</td><td>${s.u}</td></tr><tr><td>С Telegram</td><td>${s.t}</td></tr><tr><td>Сборок за 7 дней</td><td>${s.b}</td></tr><tr><td>Удачных</td><td>${s.ok}</td></tr><tr><td>С ошибкой</td><td>${s.bad}</td></tr></table>`, [[app('Админка', '/admin/')]]); }
      return show(c, { projects: 'ps', new: 'n', builds: 'bs', tools: 'tl', settings: 'se', help: 'he' }[cmd] || 'm');
    }
    const st = await getSt(c.user);
    if (f) {
      const file = { id: f.file_id, name: f.file_name || 'file.txt' };
      if (/\.ipa$/i.test(file.name)) return say(c, '<p>Готовый IPA я проверить в чате не могу, это умеет сайт.</p>', [[app('Проверить IPA', '/ipa/')]]);
      if (st?.k === 'zip' && /\.zip$/i.test(file.name)) { const me = await c.me(), r = await D.saveProject(env, me, { repo: st.repo, name: st.repo.split('/')[1].slice(0, 30), mode: 'xcode' }); await fromZip(c, r.id, file); const d = await D.detect(env, me, st.repo); if (d.mode) { const p = await project(c.user, r.id); await D.saveProject(env, me, { ...p, id: r.id, mode: d.mode, root: d.root || '' }); } return; }
      if (st?.k === 'answer') return fromFile(c, st.p, file);
      if (st?.k === 'code') return propose(c, st.p, [{ path: st.path, text: new TextDecoder().decode(await tgFile(env, b, file.id, 6e5)) }]);
      if (/\.(ips|crash|log|txt)$/i.test(file.name)) { const t = new TextDecoder().decode(await tgFile(env, b, file.id, 2e6)); if (!/={2,}\s*(FILE|DELETE):/.test(t)) return judge(c, t); }
      await setSt(c.user, { k: 'file', file }); const l = await myProjects(c.user);
      return l.length === 1 ? fromFile(c, l[0].id, file) : pick(c, `Куда загрузить <code>${e(file.name)}</code>?`, 'z');
    }
    if (!text.trim()) return say(c, '<p>Пришлите текст, код, ZIP или журнал сборки.</p>', [[back]]);
    const full = fenced(m);
    if (/={2,}\s*(FILE|DELETE):/.test(full) || st?.k === 'answer') {
      if (text.length > 4000) return say(c, '<p>Похоже, Telegram разрезал длинный ответ на части. Сохраните ответ ИИ в файл <code>.txt</code> и пришлите его, или вставьте в студии на вкладке «ИИ».</p>', [[app('Открыть студию', st?.p ? `/studio/?p=${st.p}` : '/')]]);
      if (st?.p) { const p = await project(c.user, st.p), { files } = await listFiles(env, await c.me(), p.repo), l = readAnswer(full, '', files.map(x => x.path)); if (l.length) return propose(c, p.id, l); return say(c, '<p>Не нашёл в ответе файлов. Попросите ИИ прислать каждый файл целиком со строкой <code>=== FILE: путь ===</code> перед кодом.</p>', [[B('Отмена', 'cx')]]); }
      await setSt(c.user, { k: 'text', text: full }); const l = await myProjects(c.user); return l.length === 1 ? A.an(c, l[0].id) : pick(c, 'В какой проект вставить код?', 'an');
    }
    if (st?.k === 'code') { if (text.length > 4000) return say(c, '<p>Код слишком длинный для сообщения, Telegram его разрезал. Пришлите файлом.</p>', [[B('Отмена', 'cx')]]); const pre = (m.entities || []).filter(x => x.type === 'pre'); return propose(c, st.p, [{ path: st.path, text: (pre.length === 1 ? text.slice(pre[0].offset, pre[0].offset + pre[0].length) : text).replace(/\s*$/, '\n') }]); }
    if (st?.k === 'path') {
      const path = text.trim(); if (path.length > 300 || !/^[^\\\u0000-\u001f]+\.[^./\s]+$/.test(path) || path.split('/').some(x => !x.trim() || x === '.' || x === '..')) throw new Oops(400, 'Напишите путь с расширением, например App/SettingsView.swift');
      await setSt(c.user, { k: 'code', p: st.p, path }); return say(c, `<p>Теперь пришлите код для <code>${e(path)}</code>: сообщением или файлом.</p>`, [[B('Отмена', 'cx')]]);
    }
    if (st?.k === 'name') { const me = await c.me(), name = text.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 30); if (!name) throw new Oops(400, 'Напишите название буквами или цифрами.'); await starter(env, me, { repo: st.repo, name }); const r = await D.saveProject(env, me, { repo: st.repo, name, mode: 'xcode', root: '' }); await setSt(c.user, null); await say(c, '<p><b>Приложение создано.</b> Его уже можно собрать.</p>'); return show(c, 'p', r.id); }
    if (/\berror\b|ошибк|failed|Exception|"bug_type"/i.test(text) && text.length > 25) return judge(c, text);
    const hit = (await myProjects(c.user)).find(p => nameOf(p).toLowerCase() === text.trim().toLowerCase());
    return hit ? show(c, 'p', hit.id) : show(c, 'm');
  }
  async function judge(c, t) {
    const crash = /"bug_type"|Exception Type:|Incident Identifier/.test(t) ? readCrash(t.trim()) : null;
    if (crash) return say(c, `<h3>${e(crash.title)}</h3><p>${e(crash.text)}</p>${crash.frames.length ? `<details><summary>Где произошло</summary><pre>${e(crash.frames.slice(0, 15).join('\n'))}</pre></details>` : ''}`, [[app('Разобрать подробно', '/toolkit/?tool=crash')], [back]]);
    const w = explain(t), errs = t.split('\n').filter(l => /\berror\b/i.test(l)).slice(0, 8);
    return say(c, `<h3>${e(w.title)}</h3><p>${e(w.text)}</p>${errs.length ? `<details><summary>Строки с ошибкой</summary><pre>${e(cut(errs.join('\n'), 3000))}</pre></details>` : ''}`, [[back]]);
  }
  // ---------- вход событий ----------
  const NOLOGIN = [[app('Войти через GitHub', '/')]];
  async function ctx(chat, mid) {
    const row = await row1('SELECT t.user_id, u.login, u.blocked FROM tg t JOIN users u ON u.id=t.user_id WHERE t.chat=?', chat); if (!row) return null;
    if (row.blocked) throw new Oops(403, 'Доступ к сервису закрыт владельцем.');
    let me; return { chat, mid, user: row.user_id, login: row.login, me: () => (me ??= access(env, K, row.user_id)) };
  }
  const oops = async (chat, x) => { if (!(x instanceof Oops)) console.error('bot', x.stack || x); await rich(env, b, chat, `<p>${e(x instanceof Oops ? x.message : 'Что-то пошло не так. Попробуйте ещё раз.')}</p>`, x.status === 401 ? NOLOGIN : [[back]]); };
  async function update(u) {
    const m = u.message, q = u.callback_query, w = u.widget_query, chat = m?.chat ?? q?.message?.chat ?? w?.chat;
    if (!chat || chat.type !== 'private') { if (q) await call(env, b, 'answerCallbackQuery', { callback_query_id: q.id }); return; }
    const from = chat.id;
    try {
      const code = m && /^\/start ([0-9a-f]{32})$/.exec(m.text || '')?.[1];
      if (code) {
        const r = await row1('SELECT user_id FROM tg WHERE code=? AND exp>?', code, Date.now());
        if (!r) return void await rich(env, b, from, '<p>Ссылка устарела. Откройте сайт и нажмите «Открыть бота» ещё раз.</p>', [[app('Открыть сайт', '/')]]);
        await join(env, r.user_id, from); const c = await ctx(from);
        await say(c, `<h2>Telegram привязан</h2><p>Аккаунт GitHub: <b>${e(c.login)}</b>. Это не вы? Отвяжите его в настройках.</p><p>Вернитесь на сайт, он уже открылся. А можно всё делать прямо здесь: собирать, получать IPA и править код.</p>`); return void await show(c, 'm');
      }
      const c = await ctx(from, q?.message?.message_id);
      if (!c) {
        if (q) await call(env, b, 'answerCallbackQuery', { callback_query_id: q.id }); if (w) await call(env, b, 'answerWidgetQuery', { widget_query_id: w.id, data: 'Войдите заново: /start' });
        else await rich(env, b, from, '<h2>Coder Verifure</h2><p>Собираю приложения для iPhone на настоящем Mac и присылаю готовый IPA. Компьютер не нужен.</p><p>Сначала войдите через GitHub: там хранится ваш код.</p>', [[app('Войти через GitHub', '/')], [{ text: 'Спросить человека', url: 'https://t.me/verifure' }]]);
        return;
      }
      if (m) return void await message(c, m);
      if (q) {
        const [k, ...a] = String(q.data || '').split(':'); let told = false; const ok = text => { if (told) return; told = true; return call(env, b, 'answerCallbackQuery', { callback_query_id: q.id, ...(text ? { text } : {}) }); };
        // Под файлом, фото и виджетом текст заменить нельзя, там отвечаем новым сообщением
        if (!q.message?.rich_message && !q.message?.text) c.mid = undefined;
        if (k !== 'g') await ok({ lv: 'Включаю', r: 'Запускаю', rf: 'Запускаю', i: 'Готовлю файл', c: 'Готовлю снимки', a: 'Собираю задачу' }[k]);
        const r = S[k] ? await show(c, k, ...a) : A[k] ? await A[k](c, ...a) : await show(c, 'm');
        await ok(typeof r === 'string' ? r : undefined); return;
      }
      if (w) return void await fromWidget(c, w);
    } catch (x) { if (q) await call(env, b, 'answerCallbackQuery', { callback_query_id: q.id }); if (w && x.answered !== true) await call(env, b, 'answerWidgetQuery', { widget_query_id: w.id, data: cut(x instanceof Oops ? x.message : 'Не получилось, попробуйте ещё раз', 300) }); else await oops(from, x); }
  }
  async function fromWidget(c, w) {
    const data = w.data ?? w.type?.data ?? '', [k, id] = String(data).split(':'), say_ = d => call(env, b, 'answerWidgetQuery', { widget_query_id: w.id, ...(d ? { data: typeof d === 'string' ? d : JSON.stringify(d) } : {}) });
    if (k === 'd') return say_(await deskData(c.user));
    if (k === 's') { const s = await D.buildState(env, await c.me(), id); await say_(liveData(s)); return pushLive(s); }
    if (k === 'u' || k === 'k') { if (k === 'u') await remindAt(c, id); else await exec('DELETE FROM remind WHERE build_id=? AND user_id=?', String(id), c.user); const d = await signData(c.user); await say_(d); return call(env, b, 'editMessageWidgetData', { chat_id: c.chat, message_id: w.message_id, chat_data: JSON.stringify(d) }); }
    if (k === 'r') { await say_('Запускаю, карточка сборки ниже'); }
    else if (k === 'x') { await D.stop(env, await c.me(), id); return say_('Останавливаю'); }
    else await say_({ i: 'Присылаю файл', c: 'Присылаю снимки', a: 'Присылаю задачу', l: 'Присылаю журнал' }[k]);
    // Виджет уже получил ответ, дальше об ошибке пишем в чат
    try { if (k === 'o') await show({ ...c, mid: undefined }, 'p', id); else if (k === 'w') { const l = await row1("SELECT id FROM builds WHERE project_id=? AND user_id=? ORDER BY created DESC LIMIT 1", String(id), c.user); if (l) await A.v(c, l.id); } else if ('rical'.includes(k)) await A[k](c, id); } catch (x) { x.answered = true; throw x; }
  }
  // ---------- по расписанию ----------
  async function tick(old) {
    const now = Date.now(); await exec('DELETE FROM watch WHERE exp<?', now);
    const list = await all('SELECT w.*, t.chat, u.login, x.prefs FROM watch w JOIN tg t ON t.user_id=w.user_id AND t.chat IS NOT NULL JOIN users u ON u.id=w.user_id AND u.blocked=0 JOIN builds b ON b.id=w.build_id LEFT JOIN tgbox x ON x.user_id=w.user_id ORDER BY w.seen LIMIT 5');
    for (const w of list) {
      await exec('UPDATE watch SET seen=? WHERE build_id=?', now, w.build_id);
      const p = prefsOf(w); let me; const c = { chat: w.chat, user: w.user_id, login: w.login, me: () => (me ??= access(env, K, w.user_id).catch(() => old(w))) }, end = () => exec('DELETE FROM watch WHERE build_id=?', w.build_id), tell = n => exec('UPDATE watch SET told=? WHERE build_id=?', n, w.build_id);
      try {
        const s = await D.buildState(env, await c.me(), w.build_id), fin = !LIVEST(s.status); let told = w.told;
        await pushLive(s).catch(x => console.error('live', x.message));
        if (s.files?.ipa && !told) { told = 1; await tell(1); if (p.ipa) await sendIpa(c, s.id); else await say(c, `<p><b>${e(s.name)}</b>: IPA готов, можно ставить на iPhone.</p>`, [[B('Прислать IPA', `i:${s.id}`, 'primary'), app('Установить', `/builds/?id=${s.id}&install=1`)], [B('Уже поставил, напомнить о подписи', `g:${s.id}`)]]); }
        if (fin) { await end(); if (s.status === 'success' && s.files?.preview && p.shots) await sendShots(c, s.id); if (s.status === 'failure' && !told && p.fail) { const [h, kb] = await S.b({ ...c, me: async () => me }, s.id); await say(c, h, kb); } }
      } catch (x) {
        if (x.status !== 401 && x.status !== 404) { console.error('tick', x.stack || x); continue; }
        await end(); if (x.status === 401 && !w.told) await oops(w.chat, x);
      }
    }
    for (const r of await all('SELECT r.*, t.chat, x.prefs FROM remind r JOIN tg t ON t.user_id=r.user_id AND t.chat IS NOT NULL LEFT JOIN tgbox x ON x.user_id=r.user_id WHERE r.at<? AND r.sent IS NULL LIMIT 5', now)) {
      // Напоминаем один раз, а в списке подписей приложение остаётся до следующего обновления
      if ((await exec('UPDATE remind SET sent=1 WHERE build_id=? AND sent IS NULL', r.build_id)).meta.changes && prefsOf(r).sign) await say({ chat: r.chat, user: r.user_id }, `<h3>${e(r.name)}: завтра закончится подпись</h3><p>После этого приложение перестанет открываться.</p><ol><li>Включите Loopback в WireGuard.</li><li>Откройте siboot в a-Shell mini.</li><li>На вкладке My apps нажмите Refresh.</li></ol><p>Не удаляйте приложение, иначе пропадут данные.</p>`, [[B('Обновил, напомнить снова', `g:${r.build_id}`, 'success')], [app('Как обновить', '/install/')]]);
    }
  }
  return { update, tick };
}

export async function hook(env, K, D, req) {
  const b = await getBot(env, K);
  if (!b || req.headers.get('x-telegram-bot-api-secret-token') !== b.secret) throw new Oops(403, 'Не найдено.');
  await makeBot(env, K, D, b).update(await req.json().catch(() => ({})));
  return { ok: true };
}
export async function tick(env, K, D) {
  await upgrade(env, K);
  const b = await getBot(env, K); if (!b) return;
  await makeBot(env, K, D, b).tick(async w => ({ id: w.user_id, ...await K.unpack(env.DB, 'watch', w.box) }));
}
