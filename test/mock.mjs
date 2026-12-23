import http from 'node:http'; import { execSync } from 'node:child_process'; import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
// Маленький git в памяти: репозиторий с кодом и пустой
const SH = t => createHash('sha1').update(t).digest('hex'), blobs = {}, trees = {}, commits = {}, refs = {};
const blob = t => { const h = SH('b' + t); blobs[h] = t; return h; }, treeOf = m => { const h = SH(JSON.stringify(m)); trees[h] = m; return h; };
const commitOf = (tree, parents, message) => { const h = SH(tree + parents + message + Math.random()); commits[h] = { sha: h, tree, parents, message, at: new Date().toISOString() }; return h; };
const swiftUI = readFileSync(new URL('../example/swift/App/MainApp.swift', import.meta.url), 'utf8');
refs['broot-ai/dalia'] = commitOf(treeOf({ 'ios/Demo.xcodeproj/project.pbxproj': blob('// старый проект'), 'ios/Demo/DemoApp.swift': blob(swiftUI), 'ios/Demo/ContentView.swift': blob('import SwiftUI\n\nstruct ContentView: View {\n    var body: some View {\n        Foo()\n    }\n}\n'), 'README.md': blob('# Demo'), 'ios/Demo/Assets.xcassets/AppIcon.appiconset/icon.png': blob(readFileSync(new URL('../web/public/logo-96.png', import.meta.url))) }), [], 'Первая версия');
let zipKind = 'ipa.zip', ghNow = 'gr0', ghExp = 28800; const ghRefresh = [];
let file = null, runs = [], polls = 0, scenario = 'ok', dispatchTries = 0, tries = 1; const tgFiles = {}, seen = [], tg = [], blobTries = [];
execSync(`rm -rf /tmp/mk && mkdir -p /tmp/mk && cd /tmp/mk && head -c 300000 /dev/urandom > App.ipa && python3 -c "
from PIL import Image, ImageDraw
for i,c in enumerate(['#cde','#edc','#ced'],1): im=Image.new('RGB',(1206,2622),c); d=ImageDraw.Draw(im); d.rectangle((90,300,700,380),fill='#234'); [d.rounded_rectangle((60,520+k*250,1146,730+k*250),40,fill='#fff') for k in range(8)]; im.save(f'{i}.png')" && zip -q0 ipa.zip App.ipa && zip -q ipa9.zip App.ipa && echo '{"device":"iPhone 17","ios":"26.5","asked":"","matched":true}' > info.json && echo '[{"ok":true},{"ok":false,"error":"Нет кнопки","shot":"3.png"}]' > flow.json && echo 'кнопка: Нажми меня' > screen.txt && zip -q s.zip 1.png 2.png 3.png info.json flow.json screen.txt && for i in 1 2 3; do python3 -c "from PIL import Image;Image.open('$i.png').resize((506,1100)).save('$i.jpg')"; done && zip -q0 p.zip 1.jpg 2.jpg 3.jpg info.json flow.json screen.txt`);
http.createServer(async (q, s) => {
  let body = ''; for await (const c of q) body += c; const u = new URL(q.url, 'http://x'), p = u.pathname;
  const j = (d, c = 200) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(d)); };
  seen.push(q.method + ' ' + p);
  if (p === '/_set') { scenario = u.searchParams.get('s'); polls = 0; tries = 1; return j(1); }
  if (p === '/_ghexp') { ghExp = +u.searchParams.get('s'); return j(ghRefresh); }
  if (p === '/search/code') return j({ items: [{ path: 'ios/Demo/ContentView.swift', text_matches: [{ fragment: 'Foo()' }] }] });
  if (p === '/_push') { const R = 'broot-ai/dalia', m = { ...trees[commits[refs[R]].tree] }; m['ios/Demo/ContentView.swift'] = blob('// чужая правка'); refs[R] = commitOf(treeOf(m), [refs[R]], 'Чужая правка'); return j(1); }
  if (p === '/_repo') { const c = commits[refs['broot-ai/' + u.searchParams.get('r')]]; return j(Object.fromEntries(Object.entries(trees[c.tree]).map(([k, h]) => [k, blobs[h]]))); }
  if (p === '/blob') { const f = readFileSync('/tmp/mk/' + u.searchParams.get('f')), r = q.headers.range?.match(/bytes=(\d*)-(\d*)/); if (!r) { s.writeHead(200); return s.end(f); } const st = r[1] ? +r[1] : Math.max(0, f.length - +r[2]), en = r[1] ? Math.min(+r[2], f.length - 1) : f.length - 1; s.writeHead(206, { 'content-range': `bytes ${st}-${en}/${f.length}`, 'content-length': en - st + 1 }); return s.end(f.subarray(st, en + 1)); }
  if (p === '/_zip') { zipKind = u.searchParams.get('f'); return j(1); }
  if (p === '/_seen') return j({ seen, file: file && Buffer.from(file, 'base64').toString().slice(0, 20), runs });
  // Telegram: запоминаем всё, что бот отправил
  if (p === '/_tg') return j(tg);
  if (p.includes('/releases/download/ios/')) return p.endsWith('.json') ? j({ version: '1.0', build: 1, size: 5000000, notes: 'Первая версия' }) : (s.writeHead(200, { 'content-length': 4 }), s.end('PK\x03\x04'));
  if (p === '/_tgfile') { tgFiles[u.searchParams.get('id')] = u.searchParams.get('path'); return j(1); }
  if (p.startsWith('/file/bot')) { s.writeHead(200); return s.end(readFileSync(tgFiles[p.split('/').pop()])); }
  if (p.startsWith('/bot')) {
    const [, , how] = p.split('/'), form = /multipart/.test(q.headers['content-type'] || ''), d = !body ? {} : form ? { form: [...body.matchAll(/name="([^"]+)"(?:; filename="([^"]+)")?/g)].map(m => m[2] || m[1]), chat_id: +body.match(/name="chat_id"\r\n\r\n(\d+)/)?.[1], text: body.match(/name="caption"\r\n\r\n([\s\S]*?)\r\n--/)?.[1] } : JSON.parse(body);
    tg.push({ how, ...d }); if (!p.startsWith('/bot111111:')) return j({ ok: false, error_code: 401 }, 401);
    // Те же пределы, что у настоящего Telegram
    if (how === 'sendWidget' && (d.html.length > 32768 || Buffer.byteLength(d.chat_data || '') > 1024)) return j({ ok: false, error_code: 400, description: 'Bad Request: WIDGET_TOO_BIG' }, 400);
    if (d.reply_markup?.inline_keyboard?.flat().some(b => Buffer.byteLength(b.callback_data || '') > 64 || !b.text || !(b.callback_data || b.url || b.web_app))) return j({ ok: false, error_code: 400, description: 'Bad Request: BUTTON_DATA_INVALID' }, 400);
    if (how === 'answerWidgetQuery' && Buffer.byteLength(d.data || '') > 1024) return j({ ok: false, error_code: 400, description: 'Bad Request: DATA_TOO_LONG' }, 400);
    return j({ ok: true, result: how === 'getMe' ? { username: 'verifure_test_bot' } : how === 'getFile' ? { file_id: d.file_id, file_size: readFileSync(tgFiles[d.file_id]).length, file_path: d.file_id } : /^send/.test(how) ? { message_id: tg.length } : true });
  }
  if (p === '/users/broot-ai') return j({ type: 'User' });
  if (p === '/login/oauth/authorize') { s.writeHead(302, { location: u.searchParams.get('redirect_uri') + '?code=c&state=' + u.searchParams.get('state') }); return s.end(); }
  if (p === '/login/oauth/access_token') { const d = JSON.parse(body); if (d.grant_type === 'refresh_token') { ghRefresh.push(d.refresh_token); if (d.refresh_token !== ghNow) return j({ error: 'bad_refresh_token' }); ghNow = 'gr' + ghRefresh.length; return j({ access_token: 'tok', expires_in: 28800, refresh_token: ghNow }); } ghNow = 'gr0'; return j({ access_token: 'tok', expires_in: ghExp, refresh_token: ghNow }); }
  if (p.startsWith('/app-manifests/')) return j({ slug: 'mb', client_id: 'i', client_secret: 's', owner: { login: 'broot-ai' } }, 201);
  if (q.headers.authorization !== 'Bearer tok') return j({}, 401);
  if (p === '/user') return j({ id: 7, login: 'broot-ai', avatar_url: '' });
  const repo = { full_name: 'broot-ai/dalia', private: false, default_branch: 'main', permissions: { push: true }, pushed_at: '2026-12-20T00:00:00Z' };
  if (p === '/user/installations') return j({ installations: [{ id: 1 }] });
  if (p === '/user/installations/1/repositories') return j({ repositories: [repo, { ...repo, full_name: 'broot-ai/new-app', private: true }] });
  const g = p.match(/^\/repos\/(broot-ai\/[\w-]+)(?:\/(.*))?$/);
  if (g && !g[2]) return j({ ...repo, full_name: g[1] });
  if (g) {
    const R = g[1], at = g[2], asTree = m => Object.entries(m).map(([path, sha]) => ({ path, sha, type: 'blob', mode: '100644', size: blobs[sha].length })), D = body ? JSON.parse(body) : {};
    if (p === '/repos/broot-ai/_edit') return;
    if (at === 'git/ref/heads/main') return refs[R] ? j({ object: { sha: refs[R] } }) : j({}, 409);
    if (at.startsWith('git/trees/') ) { const id = at.slice(10), c = commits[id === 'main' || id === 'HEAD?recursive=1' || id === 'HEAD' ? refs[R] : id]; return c ? j({ tree: asTree(trees[c.tree]), truncated: false }) : j({}, 404); }
    if (at === 'git/blobs') { blobTries.push(q.headers['content-length'] ?? 'поток'); return j({ sha: blob(Buffer.from(D.content, 'base64').toString('latin1')) }, 201); }
    if (at === 'git/trees') { const m = { ...trees[commits[D.base_tree]?.tree ?? D.base_tree] }; for (const f of D.tree) { if (f.sha) m[f.path] = f.sha; else if (f.content === undefined) delete m[f.path]; else m[f.path] = blob(f.content); } return j({ sha: treeOf(m) }, 201); }
    if (at.startsWith('git/blobs/')) { const t = blobs[at.slice(10)]; return j({ size: t.length, content: Buffer.from(t).toString('base64') }); }
    if (at === 'git/commits') return j({ sha: commitOf(D.tree, D.parents, D.message) }, 201);
    if (at.startsWith('git/commits/')) { const c = commits[at.slice(12)]; return j({ tree: { sha: c.tree }, message: c.message }); }
    if (at === 'git/refs/heads/main') { if (commits[D.sha].parents[0] !== refs[R]) return j({}, 422); refs[R] = D.sha; return j({}); }
    if (at === 'commits') { const l = []; for (let c = commits[refs[R]]; c; c = commits[c.parents[0]]) l.push({ sha: c.sha, commit: { message: c.message, committer: { date: c.at }, author: { name: 'me' } } }); return j(l); }
    if (at.startsWith('compare/')) return j({ status: at.slice(8).split('...')[0] === refs[R] ? 'identical' : 'ahead' });
    if (at.startsWith('contents/') && q.method === 'PUT') { const m = refs[R] ? { ...trees[commits[refs[R]].tree] } : {}; m[at.slice(9)] = blob(Buffer.from(D.content, 'base64').toString()); refs[R] = commitOf(treeOf(m), refs[R] ? [refs[R]] : [], D.message); return j({}, 201); }
    if (at.startsWith('contents/')) { const h = refs[R] && trees[commits[refs[R]].tree][at.slice(9)]; return h ? j({ content: Buffer.from(blobs[h]).toString('base64'), sha: h }) : j({}, 404); }
  }
  if (p === '/repos/broot-ai/dalia/actions/artifacts') return j({ artifacts: runs.slice(0, 1).flatMap(r => [{ id: 1, name: 'vibemac-ipa', size_in_bytes: 3e5 }, { id: 2, name: 'vibemac-screens', size_in_bytes: 2e4 }, { id: 3, name: 'vibemac-preview', size_in_bytes: 2e4 }].map(a => ({ ...a, workflow_run: { id: r.id }, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 14 * 864e5).toISOString() }))) });
  if (q.method === 'DELETE') { s.writeHead(204); return s.end(); }
  if (p.includes('/contents/')) { if (q.method === 'PUT') { file = JSON.parse(body).content; return j({}, 201); } return file ? j({ content: file, sha: 'a' }) : j({}, 404); }
  if (p.endsWith('/dispatches')) { if (++dispatchTries < 3) return j({}, 404); runs.unshift({ id: 100 + runs.length, inputs: JSON.parse(body).inputs, display_title: 'VibeMac ' + JSON.parse(body).inputs.build_id }); s.writeHead(204); return s.end(); }
  if (p.endsWith('vibemac.yml/runs')) return j({ workflow_runs: runs });
  // «nomac»: Mac не нашёлся, «ipa»: IPA готов, снимки ещё делаются
  if (p.endsWith('/rerun')) { tries++; s.writeHead(201); return s.end(); }
  if (scenario === 'nomac' && /runs\/\d+$/.test(p)) return j({ status: 'completed', conclusion: 'failure', run_attempt: tries, created_at: new Date(Date.now() - 9e5).toISOString(), updated_at: new Date().toISOString() });
  if (scenario === 'nomac' && p.endsWith('/jobs')) return j({ jobs: [{ id: 5, status: 'completed', steps: [] }] });
  if (scenario === 'live' && p.endsWith('/jobs')) return j({ jobs: [{ id: 5, status: 'in_progress', started_at: new Date().toISOString(), steps: [{ name: 'Собираем проект Xcode', status: 'completed', conclusion: 'success' }, { name: 'Живой iPhone', status: 'in_progress', conclusion: null }] }] });
  if ((scenario === 'ipa' || scenario === 'live') && /runs\/\d+$/.test(p)) return j({ status: 'in_progress', conclusion: null, run_attempt: 1, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  if (scenario === 'ipa' && p.endsWith('/jobs')) return j({ jobs: [{ id: 5, status: 'in_progress', started_at: new Date().toISOString(), steps: [{ name: 'Сохраняем IPA', status: 'completed', conclusion: 'success' }, { name: 'Готовим копию для снимков', status: 'in_progress', conclusion: null }] }] });
  const done = polls > (scenario === 'hold' ? 1e9 : 1), bad = scenario === 'bad';
  if (/runs\/\d+$/.test(p)) { polls++; const r = runs.find(x => p.endsWith('/' + x.id)); return j({ status: done ? 'completed' : 'in_progress', conclusion: done ? (bad ? 'failure' : 'success') : null, updated_at: new Date().toISOString(), created_at: new Date(Date.now() - 6e5).toISOString(), display_title: r?.display_title, path: '.github/workflows/vibemac.yml', triggering_actor: { id: 7 }, repository: { private: false } }); }
  if (p.endsWith('/jobs')) { const n = ['Set up job', 'Скачиваем код', 'Включаем iPhone', 'Собираем проект Xcode', 'Сохраняем IPA', 'Запускаем на iPhone', 'Сохраняем скриншоты'];
    return j({ jobs: [{ id: 5, status: done ? 'completed' : 'in_progress', started_at: new Date(Date.now() - 3e5).toISOString(), steps: n.map((name, i) => done ? { name, status: 'completed', conclusion: bad ? (i < 2 ? 'success' : i === 2 ? 'failure' : 'skipped') : 'success' } : { name, status: i < 2 ? 'completed' : i === 2 ? 'in_progress' : 'queued', conclusion: i < 2 ? 'success' : null }) }] }); }
  if (p.endsWith('/artifacts')) return j({ artifacts: [{ id: 1, name: 'vibemac-ipa', size_in_bytes: 3e5 }, { id: 2, name: 'vibemac-screens', size_in_bytes: 2e4 }, { id: 3, name: 'vibemac-preview', size_in_bytes: 2e4 }] });
  if (p.endsWith('/zip') && p.includes('/1/')) { s.writeHead(302, { location: `http://localhost:8899/blob?f=${zipKind}` }); return s.end(); }
  if (p.endsWith('/zip')) { s.writeHead(200); return s.end(readFileSync(p.includes('/1/') ? '/tmp/mk/ipa.zip' : p.includes('/3/') ? '/tmp/mk/p.zip' : '/tmp/mk/s.zip')); }
  if (p.endsWith('/logs')) { s.writeHead(200); return s.end("2026-12-22T10:00:00.1Z ##[group]Run set -e\n2026-12-22T10:00:01.1Z /Users/runner/work/dalia/dalia/ios/Demo/ContentView.swift:5:9: error: cannot find 'Foo' in scope\n2026-12-22T10:00:02.1Z ##[error][MB_XCODE] Xcode не собрал проект\n"); }
  j({}, 404);
}).listen(8899);
