// Проверка MCP: официальный клиент проходит вход и весь цикл агента; отдельно новый протокол и защита.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const B = 'http://localhost:8787', M = 'http://localhost:8899', cb = 'http://localhost:7777/cb';
const jar = {}; const cookies = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
const hop = async (u, o = {}) => { const r = await fetch(u, { redirect: 'manual', ...o, headers: { cookie: cookies(), ...(o.headers || {}) } }); for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'), i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); } return r; };
let bad = 0; const is = (n, v, x) => { const ok = typeof x === 'function' ? x(v) : v === x; if (!ok) bad++; console.log(ok ? '  ok ' : '  НЕТ', n, ok ? '' : JSON.stringify(v)?.slice(0, 300)); };
if (!(await (await fetch(B + '/api/me')).json()).ready) { const h = await (await hop(B + '/setup')).text(); const st = h.match(/state=([0-9a-f]+)/)[1]; let r = await hop(`${B}/setup/done?code=x&state=${st}`); while (r.status === 302) r = await hop(new URL(r.headers.get('location'), B).href); }
async function connect(mode, name = 'Тест Агент') {
  const store = {}; const provider = {
    redirectUrl: cb, clientMetadata: { client_name: name, redirect_uris: [cb], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' },
    clientInformation: () => store.c, saveClientInformation: c => { store.c = c; }, tokens: () => store.t, saveTokens: t => { store.t = t; }, saveCodeVerifier: v => { store.v = v; }, codeVerifier: () => store.v,
    async redirectToAuthorization(u) {
      let r = await hop(u.href); const h = await r.text(); is('страница согласия', [r.status, h.includes(name), r.headers.get('x-frame-options')].join(), '200,true,DENY');
      const f = new URLSearchParams({ n: h.match(/name="n" value="(\w+)"/)[1], mode });
      is('чужой сайт не подтвердит', (await fetch(B + '/oauth/approve', { method: 'POST', body: f, headers: { cookie: cookies(), origin: 'https://evil.ru' } })).status, 400);
      r = await hop(B + '/oauth/approve', { method: 'POST', body: f, headers: { origin: B } });
      while (r.status === 302 && !r.headers.get('location').startsWith(cb)) r = await hop(new URL(r.headers.get('location'), B).href);
      store.back = new URL(r.headers.get('location'));
    },
  };
  let tr = new StreamableHTTPClientTransport(new URL(B + '/mcp'), { authProvider: provider }), c = new Client({ name, version: '1' });
  await c.connect(tr).catch(e => { if (e.constructor.name !== 'UnauthorizedError') throw e; });
  is('iss в ответе', store.back.searchParams.get('iss'), B);
  await tr.finishAuth(store.back.searchParams.get('code'));
  tr = new StreamableHTTPClientTransport(new URL(B + '/mcp'), { authProvider: provider }); c = new Client({ name, version: '1' }); await c.connect(tr);
  return { c, store, call: async (n, a = {}) => { const r = await c.callTool({ name: n, arguments: a }); return { err: !!r.isError, text: r.content.filter(x => x.type === 'text').map(x => x.text).join('\n'), img: r.content.filter(x => x.type === 'image') }; } };
}
console.log('Вход'); const { c, store, call } = await connect('write');
is('инструкция', c.getInstructions()?.length, x => x > 500); const tools = (await c.listTools()).tools; is('инструментов', tools.length, 15);
console.log('Цикл агента');
is('репозитории', (await call('list_repos')).text, x => x.includes('broot-ai/new-app'));
const np = JSON.parse((await call('create_project', { repo: 'broot-ai/new-app', name: 'Новое' })).text); is('новое приложение', (await call('list_files', { project: np.project })).text, x => x.includes('App/ContentView.swift'));
const id = JSON.parse((await call('create_project', { repo: 'broot-ai/dalia', name: 'Далия' })).text).project;
is('старый проект Xcode распознан', (await call('list_files', { project: id })).text, x => x.includes('new_swift_files_need_xcode: true'));
is('чтение', (await call('read_files', { project: id, paths: ['ios/Demo/ContentView.swift', 'нет'] })).text, x => x.includes('Foo()') && x.includes('[no such file]'));
is('поиск', (await call('search_code', { project: id, query: 'Foo' })).text, x => x.includes('ContentView'));
let r = await call('edit_files', { project: id, message: 'м', files: [{ path: 'ios/Demo/ContentView.swift', replacements: [{ old: 'нет такого', new: 'x' }] }] }); is('неточная правка отклонена целиком', r.err && r.text.includes('Nothing was saved'), true);
r = await call('edit_files', { project: id, message: 'x', files: [{ path: '.github/workflows/a.yml', content: 'x' }] }); is('файлы запуска закрыты', r.err, true);
await fetch(M + '/_set?s=bad'); const [a1, a2] = await Promise.all([call('run_app', { project: id, scenario: [{ tap: 'Нажми меня' }, { see: 'Привет' }] }), call('run_app', { project: id })]); const run = JSON.parse(a1.text).run; is('двойной запуск дал один', run, JSON.parse(a2.text).run);
is('GitHub запущен один раз', (await (await fetch(M + '/_seen')).json()).runs.length, 1);
r = await call('get_run', { run, wait_seconds: 30 }); while (/"(queued|running)"/.test(r.text)) r = await call('get_run', { run, wait_seconds: 30 }); is('ошибка с кодом вокруг', r.text, x => />\s+5 /.test(x) && x.includes("cannot find 'Foo'")); 
r = await call('edit_files', { project: id, message: 'Исправил экран', files: [{ path: 'ios/Demo/ContentView.swift', replacements: [{ old: 'Foo()', new: 'Text("Привет")' }] }] }); is('правка сохранена', r.err, false);
await fetch(M + '/_set?s=ok'); const run2 = JSON.parse((await call('run_app', { project: id, scenario: [{ tap: 'Нажми меня' }, { see: 'Привет' }, { shot: true }], device: { dark: true } })).text).run; do { r = await call('get_run', { run: run2 }); } while (/"(queued|running)"/.test(r.text)); is('успех', r.text, x => x.includes('success'));
r = await call('get_screenshots', { run: run2 }); is('снимки', r.img.length, 3); is('это JPEG', Buffer.from(r.img[0].data, 'base64').subarray(0, 3).toString('hex'), 'ffd8ff'); is('итог сценария', r.text, x => x.includes('FAIL') && x.includes('Not reached: 1') && x.includes('кнопка: Нажми меня'));
is('версии', (await call('list_versions', { project: id })).text, x => x.includes('Исправил экран (Тест Агент)')); is('история', (await call('list_runs', { project: id })).text, x => x.includes('Тест Агент'));
is('неверный аргумент', (await call('run_app', { project: id, scenario: [{ fly: 'x' }] })).err, true); is('чужой проект', (await call('read_files', { project: 'zzz', paths: ['a'] })).err, true);
console.log('Установка на iPhone'); const want = (await import('node:fs')).readFileSync('/tmp/mk/App.ipa'), post = (p, o = B) => hop(B + p, { method: 'POST', body: '{}', headers: { origin: o, 'content-type': 'application/json' } });
{ let r = await hop(B + '/login'); while (r.status === 302) r = await hop(new URL(r.headers.get('location'), B).href); }
for (const f of ['ipa.zip', 'ipa9.zip']) { await fetch(M + '/_zip?f=' + f); const { url } = await (await post(`/api/builds/${run2}/link`)).json(), x = await fetch(url), got = Buffer.from(await x.arrayBuffer()); is(`IPA целиком (${f})`, [x.status, got.equals(want), x.headers.get('content-length')].join(), `200,true,${want.length}`); if (f === 'ipa.zip') { is('HEAD', (await fetch(url, { method: 'HEAD' })).headers.get('content-length'), String(want.length)); is('испорченная ссылка', (await fetch(url.replace(/.(?=\/app\.ipa)/, c => c === 'A' ? 'B' : 'A'))).status, x => x === 404 || x === 200); is('подделка', (await fetch(url.replace(/\/i\/.{8}/, '/i/AAAAAAAA'))).status, 404); is('чужая сборка', (await post('/api/builds/0000000000/link')).status, 404); is('чужой сайт', (await post(`/api/builds/${run2}/link`, 'https://evil.ru')).status, 403); } }
console.log('Новый протокол 2026-07-28'); const V = '2026-07-28', K = 'io.modelcontextprotocol/', T = store.t.access_token;
const raw = (method, params = {}, h = {}, tok = T) => fetch(B + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(tok ? { authorization: 'Bearer ' + tok } : {}), 'mcp-protocol-version': V, 'mcp-method': method, ...(params.name ? { 'mcp-name': params.name } : {}), ...h }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { [K + 'protocolVersion']: V, [K + 'clientCapabilities']: {} } } }) }).then(async x => [x.status, await x.json()]);
let [s, j] = await raw('server/discover'); is('discover', [s, j.result.resultType, j.result.supportedVersions[0]].join(), `200,complete,${V}`);
[s, j] = await raw('tools/list'); is('tools/list', [j.result.tools.length, j.result.cacheScope].join(), '15,private');
[s, j] = await raw('tools/call', { name: 'list_projects', arguments: {} }); is('tools/call', [s, j.result.resultType].join(), '200,complete');
[s, j] = await raw('tools/call', { name: 'list_projects', arguments: {} }, { 'mcp-name': 'x' }); is('заголовок не совпал', [s, j.error.code].join(), '400,-32020'); [s, j] = await raw('нет/такого', {}, { 'mcp-method': 'x' }); is('ещё раз', s, 400); [s, j] = await raw('foo'); is('нет метода', [s, j.error.code].join(), '404,-32601');
console.log('Защита'); const no = await fetch(B + '/mcp', { method: 'POST', body: '{}' }); is('без входа', [no.status, no.headers.get('www-authenticate')?.includes('/.well-known/oauth-protected-resource/mcp')].join(), '401,true'); is('чужой токен', (await raw('tools/list', {}, {}, T.slice(0, -1) + (T.endsWith('0') ? '1' : '0')))[0], 401);
const reg = (uris) => fetch(B + '/oauth/register', { method: 'POST', body: JSON.stringify({ client_name: 'x', redirect_uris: uris }) }).then(x => x.status); is('опасные адреса', [await reg(['javascript:alert(1)']), await reg(['http://evil.ru/']), await reg(['cursor://a/b']), await reg(['https://claude.ai/api/mcp/auth_callback'])].join(), '400,400,201,201');
is('подмена адреса возврата', (await fetch(`${B}/oauth/authorize?response_type=code&client_id=${store.c.client_id}&redirect_uri=https://evil.ru/&code_challenge=${'a'.repeat(43)}&code_challenge_method=S256`, { redirect: 'manual' })).status, 400);
const tok = b => fetch(B + '/oauth/token', { method: 'POST', body: new URLSearchParams(b) }).then(async x => [x.status, await x.json()]); is('код одноразовый', (await tok({ grant_type: 'authorization_code', code: store.back.searchParams.get('code'), client_id: store.c.client_id, redirect_uri: cb, code_verifier: store.v }))[0], 400);
const old = store.t.refresh_token, [s1, t1] = await tok({ grant_type: 'refresh_token', refresh_token: old, client_id: store.c.client_id }); is('продление', s1, 200); is('старый токен отключён', (await raw('tools/list'))[0], 401); is('новый работает', (await raw('tools/list', {}, {}, t1.access_token))[0], 200);
await fetch(M + '/_ghexp?s=60'); const two = await connect('read', 'Читатель'); await fetch(M + '/_ghexp?s=28800');
is('только чтение', (await two.c.listTools()).tools.length, 10); is('правка запрещена', await two.call('edit_files', { project: id, message: 'x', files: [{ path: 'a', content: 'x' }] }).then(() => 'пропустил', () => 'отказ'), 'отказ');
const many = await Promise.all([1, 2, 3, 4].map(() => two.call('list_projects'))); is('продление GitHub без гонки', [many.filter(x => !x.err).length, (await (await fetch(M + '/_ghexp?s=28800')).json()).length].join(), '4,1');
const mine = await (await hop(B + '/api/agents')).json(); is('список агентов', mine.map(a => a.mode).sort().join(), 'read,write'); await hop(B + '/api/agents/delete', { method: 'POST', body: JSON.stringify({ id: mine.find(a => a.mode === 'read').id }), headers: { origin: B, 'content-type': 'application/json' } }); is('отключение сразу', (await raw('tools/list', {}, {}, two.store.t.access_token))[0], 401);
console.log('Возврат сборок');
const send = async (u, b) => (await hop(B + u, { method: 'POST', body: JSON.stringify(b), headers: { origin: B, 'content-type': 'application/json' } })).json();
await fetch(M + '/_set?s=ok'); const was = (await (await hop(B + '/api/storage')).json()).find(f => f.kind === 'ipa'); is('IPA в файлах', !!was, true);
await send('/api/projects/delete', { id }); is('после удаления проекта пусто', (await (await hop(B + '/api/builds')).json()).some(x => x.id === was?.build), false);
await send('/api/projects', { repo: 'broot-ai/dalia', name: 'Снова', mode: 'xcode' });
for (let i = 0; i < 3; i++) await hop(B + '/api/storage');
const back = (await (await hop(B + '/api/storage')).json()).find(f => f.kind === 'ipa'); is('сборка вернулась', [back?.build === was?.build, back?.name].join(), 'true,Снова'); is('и открывается', (await (await hop(B + '/api/builds/' + back?.build)).json()).status, 'success');
console.log('Очередь и ранний IPA'); const pr = (await (await hop(B + '/api/projects')).json())[0].id, look = async x => (await hop(B + '/api/builds/' + x)).json();
await fetch(M + '/_set?s=nomac'); const q = (await send('/api/builds', { project: pr, sim: { fast: true } })).id; let st = [];
for (let i = 0; i < 3; i++) { const x = await look(q); st.push(x.status + x.attempt); } is('дважды встаёт в очередь сам', st.join(), 'queued2,queued3,failure3'); is('режим сохранён', (await look(q)).sim.fast, true);
await fetch(M + '/_set?s=ipa'); const e = (await send('/api/builds', { project: pr })).id, ex = await look(e); is('IPA до конца сборки', [ex.status, Object.keys(ex.files ?? {}).join()].join(), 'running,ipa'); is('ссылка на ранний IPA', !!(await send(`/api/builds/${e}/link`, {})).url, true);
console.log(bad ? `ПРОБЛЕМ: ${bad}` : 'ВСЁ ПРОШЛО'); process.exit(0);
