const $view = document.getElementById('view'), $nav = document.getElementById('nav');
let me = null, timer = null, turn = 0, urls = [];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const STATUS = { queued: 'Ждёт Mac', running: 'Собирается', success: 'Готово', failure: 'Ошибка', cancelled: 'Остановлена' };
const STEPS = ['Скачиваем код', 'Собираем сайт', 'Готовим оболочку', 'Собираем приложение', 'Сохраняем IPA', 'Снимаем экран', 'Сохраняем скриншоты'];
const ERR = { LIMIT: 'Кончились минуты GitHub', TIMEOUT: 'Дольше 30 минут', NO_START: 'Mac не запустился', MB_ROOT: 'Нет папки проекта', MB_NO_INDEX: 'Нет index.html', PEER: 'Конфликт библиотек', PKG_404: 'Нет такой библиотеки', ENGINE: 'Версия Node.js', TS: 'Ошибка TypeScript', MODULE: 'Нет файла или модуля', ENV: 'Нет переменных окружения', MEMORY: 'Не хватило памяти', MB_INSTALL: 'Не установились библиотеки', MB_BUILD: 'Сайт не собрался', MB_SWIFT: 'Ошибка MacBuild', UNKNOWN: 'Не определена' };
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'только что' : m < 60 ? `${m} мин назад` : m < 1440 ? `${Math.floor(m / 60)} ч назад` : new Date(t).toLocaleDateString('ru'); };
const mb = n => `${(n / 1048576).toFixed(1).replace('.', ',')} МБ`;

async function api(path, body) {
  let r;
  try { r = await fetch('/api' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined); }
  catch { throw new Error('Нет связи с сервисом. Проверьте интернет.'); }
  const d = await r.json().catch(() => ({ error: 'Сервис ответил непонятно. Попробуйте ещё раз.' }));
  if (r.ok) return d;
  const e = new Error(d.error); e.status = r.status; throw e;
}
const problem = e => `<div class="note" role="alert"><b>Не получилось</b><span>${esc(e.message)}</span>${e.status === 401 ? '<a href="/login">Войти через GitHub</a>' : ''}</div>`;

// Архив GitHub распаковываем прямо в браузере
async function unzip(buf) {
  const v = new DataView(buf), out = {};
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Файл пришёл повреждённым. Попробуйте ещё раз.');
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
    const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const part = new Blob([new Uint8Array(buf, from, size)]);
    if (!name.endsWith('/')) out[name] = method ? await new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : part;
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
async function files(id, kind) {
  const r = await fetch(`/api/builds/${id}/${kind}`);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Файл не скачался. Попробуйте ещё раз.');
  return unzip(await r.arrayBuffer());
}
const blobUrl = (b, type) => { const u = URL.createObjectURL(new Blob([b], { type })); urls.push(u); return u; };

function nav(here) {
  const a = (h, t) => `<a href="${h}"${h === '#' + here ? ' aria-current="page"' : ''}>${t}</a>`;
  $nav.innerHTML = me?.user ? a('#/repos', 'Собрать') + a('#/builds', 'Сборки') + (me.user.admin ? a('#/admin', 'Админка') : '') : '<a href="/login">Войти</a>';
  const out = document.getElementById('out');
  out.hidden = !me?.user;
  out.onclick = async e => { e.preventDefault(); await api('/logout', {}).catch(() => {}); me = await api('/me'); location.hash = '#/'; draw(); };
}
const stepList = (steps, whole) => `<ol class="steps">${steps.map(s => `<li class="${s.status === 'in_progress' ? 'now' : s.result === 'success' ? 'ok' : s.result === 'failure' ? 'bad' : whole || s.result === 'skipped' ? 'skip' : ''}">${esc(s.name)}</li>`).join('')}</ol>`;

const pages = {
  home() {
    const start = me.user ? '<a class="btn main" href="#/repos">Выбрать проект</a>' : me.ready ? '<a class="btn main" href="/login">Войти через GitHub</a>' : '<a class="btn main" href="/setup">Запустить сервис</a>';
    $view.innerHTML = `<section class="hero"><div class="stack"><h1>Приложение для iPhone из вашего сайта. Без своего Mac</h1>
      <p>Подключите GitHub и нажмите «Собрать». GitHub включит Mac, соберёт приложение и покажет, как оно выглядит на iPhone.</p>
      <div class="row">${start}</div></div>
      <div class="phone" aria-hidden="true"><img class="big" src="/icon.svg" alt="">${stepList([['Скачиваем код', 1], ['Собираем сайт', 1], ['Собираем приложение', 1], ['Снимаем экран', 0]].map(([name, d]) => ({ name, status: d ? 'completed' : 'in_progress', result: d ? 'success' : null })))}</div></section>
      <section class="facts">
      <div><h2>Что вы получите</h2><p>Файл IPA (это само приложение), три скриншота и видео с экрана iPhone.</p></div>
      <div><h2>Сколько это стоит</h2><p>Сервис бесплатный. Для открытых репозиториев минуты Mac тоже бесплатны, для закрытых GitHub тратит ваш месячный лимит.</p></div>
      <div><h2>Как поставить на iPhone</h2><p>IPA выходит без подписи. Подпишите его через Sideloadly своим Apple ID, и приложение проработает 7 дней. Для App Store нужен аккаунт разработчика Apple.</p></div>
      <div><h2>Если это Telegram Mini App</h2><p>Приложение откроется, но вход через Telegram вне Telegram не сработает. Добавьте на сайт обычный вход, например через Telegram Login.</p></div></section>`;
  },
  async repos(t) {
    $view.innerHTML = '<div class="stack"><h1>Выберите проект</h1><p class="dim">Загружаем репозитории…</p></div>';
    const list = await api('/repos');
    if (t !== turn) return;
    $view.innerHTML = `<div class="stack"><h1>Выберите проект</h1>${list.length ? `${list.length > 7 ? '<input type="search" id="q" placeholder="Найти репозиторий" aria-label="Найти репозиторий">' : ''}<div class="list" id="list"></div>` : '<p>Пока ни один репозиторий не подключён. Откройте доступ хотя бы к одному, остальные сервис не увидит.</p>'}
      <div class="row"><a class="btn${list.length ? '' : ' main'}" href="${esc(me.install)}">${list.length ? 'Изменить список на GitHub' : 'Подключить репозиторий'}</a></div></div>`;
    const el = document.getElementById('list'), q = document.getElementById('q');
    const fill = () => { el.innerHTML = list.filter(r => r.full.toLowerCase().includes((q?.value || '').toLowerCase())).map(r => `<a href="#/new/${esc(r.full)}"><span><b>${esc(r.full.split('/')[1])}</b><small>${r.private ? 'Закрытый, тратит ваши минуты' : 'Открытый, минуты бесплатны'}</small></span><span class="tag">${ago(Date.parse(r.pushed))}</span></a>`).join('') || '<span class="dim">Ничего не нашлось</span>'; };
    if (el) fill(); if (q) q.oninput = fill;
  },
  new(t, owner, name) {
    const repo = `${owner}/${name}`;
    $view.innerHTML = `<form class="stack narrow"><div><h1>${esc(name)}</h1></div>
      <label>Название под иконкой<input name="name" maxlength="30" required value="${esc(name)}"></label>
      <fieldset class="pick"><legend style="font-weight:600;margin-bottom:8px">Откуда взять сайт</legend>
      <label><input type="radio" name="mode" value="repo" checked><span>Из репозитория<small>Сайт лежит внутри приложения. Подходит для React, Vite, Vue и обычного HTML.</small></span></label>
      <label><input type="radio" name="mode" value="url"><span>По адресу сайта<small>Приложение открывает работающий сайт. Нужен интернет.</small></span></label></fieldset>
      <label id="url" hidden>Адрес сайта<input name="url" type="url" inputmode="url" placeholder="https://"></label>
      <details><summary>Дополнительно</summary><div class="stack"><label id="root">Папка проекта<small>Заполните, если сайт лежит не в корне репозитория</small><input name="root" placeholder="например, web" autocapitalize="none"></label>
      <label>ID приложения<small>Нужен для App Store. Можно не заполнять</small><input name="bundle" placeholder="com.ivan.shop" autocapitalize="none"></label></div></details>
      <p class="dim small">При первой сборке мы добавим в основную ветку файл .github/workflows/macbuild.yml. Остальные файлы не трогаем.</p>
      <div id="err"></div><div><button class="btn main">Собрать</button></div></form>`;
    const f = $view.querySelector('form'), url = f.querySelector('#url'), btn = f.querySelector('button');
    f.onchange = () => { const u = f.mode.value === 'url'; url.hidden = !u; f.url.required = u; f.querySelector('#root').hidden = u; };
    f.onsubmit = async e => {
      e.preventDefault(); btn.disabled = true; btn.textContent = 'Запускаем…'; f.querySelector('#err').innerHTML = '';
      try { location.hash = `#/build/${(await api('/builds', { repo, ...Object.fromEntries(new FormData(f)) })).id}`; }
      catch (x) { f.querySelector('#err').innerHTML = problem(x); btn.disabled = false; btn.textContent = 'Собрать'; }
    };
  },
  async build(t, id) {
    if (!$view.querySelector('[data-build]')) $view.innerHTML = '<p class="dim">Загружаем сборку…</p>';
    const b = await api('/builds/' + id);
    if (t !== turn) return;
    const live = b.status === 'queued' || b.status === 'running';
    const steps = b.steps.length ? b.steps : STEPS.map(name => ({ name }));
    const head = { queued: 'Ждём свободный Mac', running: 'Собираем', success: 'Приложение готово', failure: 'Сборка остановилась', cancelled: 'Сборка отменена' }[b.status];
    const mins = b.started && b.finished ? Math.max(1, Math.round((b.finished - Date.parse(b.started)) / 6e4)) : 0;
    $view.innerHTML = `<div class="stack" data-build><div><p class="dim">${esc(b.name)}, ${esc(b.repo)}</p><h1>${head}</h1></div>
      ${live ? '<p class="dim">Обычно это занимает несколько минут. Страницу можно закрыть, сборка продолжится.</p>' : ''}
      ${b.why ? `<div class="note" role="alert"><b>${esc(b.why.title)}</b><span>${esc(b.why.text)}</span></div>` : ''}
      ${b.status === 'success' ? `<div class="row">${b.files?.ipa ? `<button class="btn main" id="ipa">Скачать IPA, ${mb(b.files.ipa)}</button>` : '<p>Файлы уже удалены: GitHub хранит их 7 дней.</p>'}<a class="btn" href="#/new/${esc(b.repo)}">Собрать ещё раз</a></div><div id="err"></div><div id="shots">${b.files?.screens ? '<p class="dim">Загружаем скриншоты…</p>' : '<p class="dim">Скриншотов нет: симулятор не запустился. На IPA это не влияет.</p>'}</div>` : ''}
      <div>${stepList(steps, !live)}</div>
      ${b.log ? `<pre class="log" tabindex="0" id="log">${esc(b.log)}</pre>` : ''}
      <div class="row">${b.log ? '<button class="btn" id="copy">Скопировать журнал</button>' : ''}${b.status === 'failure' || b.status === 'cancelled' ? `<a class="btn main" href="#/new/${esc(b.repo)}">Собрать ещё раз</a>` : ''}${live && b.steps.length ? '<button class="btn" id="stop">Остановить</button>' : ''}${b.link ? `<a class="btn" href="${esc(b.link)}" target="_blank" rel="noopener">Открыть на GitHub</a>` : ''}</div>
      ${mins ? `<p class="dim small">Mac работал примерно ${mins} мин.</p>` : ''}</div>`;
    const on = (i, fn) => { const x = document.getElementById(i); if (x) x.onclick = () => fn(x); };
    on('copy', async x => { try { await navigator.clipboard.writeText(b.log); x.textContent = 'Скопировано'; } catch { getSelection().selectAllChildren(document.getElementById('log')); x.textContent = 'Выделено, скопируйте'; } });
    on('stop', async x => { x.disabled = true; x.textContent = 'Останавливаем…'; await api(`/builds/${id}/cancel`, {}).catch(e => { x.textContent = e.message; }); });
    on('ipa', async x => {
      const old = x.textContent; x.disabled = true; x.textContent = 'Скачиваем…';
      try {
        const z = await files(id, 'ipa'), a = document.createElement('a');
        a.href = blobUrl(z['App.ipa'], 'application/octet-stream'); a.download = `${b.name.replace(/[\\/:*?"<>|]/g, '')}.ipa`; document.body.append(a); a.click(); a.remove();
      } catch (e) { document.getElementById('err').innerHTML = problem(e); }
      x.disabled = false; x.textContent = old;
    });
    if (live) { timer = setTimeout(() => t === turn && pages.build(t, id).catch(e => fail(e, t)), 5000); return; }
    if (b.files?.screens) {
      try {
        const z = await files(id, 'screens'); if (t !== turn) return;
        const pics = Object.keys(z).filter(n => n.endsWith('.png')).sort();
        document.getElementById('shots').innerHTML = `<div class="shots">${pics.map((n, i) => `<div class="phone"><img alt="Скриншот ${i + 1}" src="${blobUrl(z[n], 'image/png')}"></div>`).join('')}${z['video.mp4'] ? `<div class="phone"><video controls playsinline muted src="${blobUrl(z['video.mp4'], 'video/mp4')}"></video></div>` : ''}</div>`;
      } catch (e) { if (t === turn) document.getElementById('shots').innerHTML = problem(e); }
    }
  },
  async builds(t) {
    const l = await api('/builds'); if (t !== turn) return;
    $view.innerHTML = `<div class="stack"><h1>Мои сборки</h1>${l.length ? `<div class="list">${l.map(b => `<a href="#/build/${b.id}"><span><b>${esc(b.name)}</b><small>${esc(b.repo)}, ${ago(b.created)}</small></span><span class="tag ${b.status}">${STATUS[b.status]}</span></a>`).join('')}</div>` : '<p>Сборок пока нет.</p><div><a class="btn main" href="#/repos">Выбрать проект</a></div>'}</div>`;
  },
  async admin(t) {
    const d = await api('/admin'); if (t !== turn) return;
    const s = d.sum;
    $view.innerHTML = `<div class="stack"><h1>Админка</h1><div class="nums"><div><b>${s.users}</b>всего людей</div><div><b>${s.builds}</b>сборок за 7 дней</div><div><b>${s.ok || 0}</b>удачных</div><div><b>${s.bad || 0}</b>с ошибкой</div></div>
      ${d.errors.length ? `<h2>Частые ошибки за 7 дней</h2><div class="list">${d.errors.map(e => `<div><b>${esc(ERR[e.error] || e.error)}</b><span class="tag">${e.n}</span></div>`).join('')}</div>` : ''}
      <h2>Последние сборки</h2><div class="list">${d.builds.map(b => `<div><span><b>${esc(b.name || b.repo)}</b><small>${esc(b.login)}, ${ago(b.created)}${b.error ? ', ' + esc(ERR[b.error] || b.error) : ''}</small></span><span class="tag ${b.status}">${STATUS[b.status]}</span></div>`).join('') || '<div class="dim">Сборок пока нет</div>'}</div>
      <h2>Люди</h2><div class="list">${d.users.map(u => `<div><span><b>${esc(u.login)}</b><small>Сборок: ${u.builds}. Был ${ago(u.last)}</small></span>${u.login === me.user.login ? '<span class="tag">Это вы</span>' : `<button class="btn" data-id="${u.id}" data-on="${u.blocked ? '' : 1}">${u.blocked ? 'Открыть доступ' : 'Закрыть доступ'}</button>`}</div>`).join('')}</div></div>`;
    $view.querySelectorAll('[data-id]').forEach(x => x.onclick = async () => { x.disabled = true; try { await api('/admin/block', { id: +x.dataset.id, on: !!x.dataset.on }); draw(); } catch (e) { fail(e, turn); } });
  },
  privacy() {
    $view.innerHTML = `<div class="stack narrow"><h1>Доступ и данные</h1>
      <p><b>К чему есть доступ.</b> Только к репозиториям, которые вы сами отметили на GitHub. Сервис может читать и менять в них файлы и запускать сборку. Меняет он один файл: .github/workflows/macbuild.yml.</p>
      <p><b>Что мы храним.</b> Ваш логин, ссылку на аватар, название репозитория и приложения, время и итог сборок. Код и готовые файлы у себя не храним: они остаются на GitHub.</p>
      <p><b>Ключ доступа</b> лежит в зашифрованном виде в вашем браузере и действует до 8 часов. Потом нужно войти снова.</p>
      <p><b>Что видит владелец сервиса.</b> Логины, число сборок и их итог. Названия закрытых репозиториев в админке скрыты.</p>
      <p><b>Как отключить.</b> На GitHub откройте Settings, затем Applications, и удалите MacBuild. Файл сборки можно удалить из репозитория в любой момент.</p></div>`;
  },
};
function fail(e, t) { if (t === turn) { if (e.status === 401) me.user = null, nav(''); $view.innerHTML = `<div class="stack narrow">${problem(e)}<div><button class="btn" id="again">Попробовать ещё раз</button></div></div>`; document.getElementById('again').onclick = draw; } }
async function draw() {
  const t = ++turn; clearTimeout(timer); urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  const [, page = '', ...rest] = (location.hash.slice(1) || '/').split('/').map(decodeURIComponent);
  try {
    me ??= await api('/me');
    if (t !== turn) return;
    nav('/' + page);
    const open = ['', 'privacy'].includes(page);
    if (!open && !me.user) { const e = new Error('Войдите, чтобы продолжить.'); e.status = 401; throw e; }
    $view.innerHTML = ''; await (Object.hasOwn(pages, page || 'home') ? pages[page || 'home'] : pages.home)(t, ...rest);
  } catch (e) { me ??= { user: null }; fail(e, t); }
}
if (new URLSearchParams(location.search).has('installed')) history.replaceState(null, '', '/#/repos');
addEventListener('hashchange', () => { scrollTo(0, 0); draw(); });
draw();
