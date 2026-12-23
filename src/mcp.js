// MCP-сервер Coder Verifure: даёт ИИ-агенту весь цикл «код → запуск на iPhone → снимок экрана → исправление».
import { Oops, gh, ghJson } from './github.js';
import { listFiles, readFile, saveFiles, versions, restore, starter } from './code.js';
import { whoIs, seen, cors } from './agents.js';

const MODERN = '2026-07-28', LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'], K = 'io.modelcontextprotocol/';
const INFO = { name: 'coder-verifure', title: 'Coder Verifure', version: '1.0.0', websiteUrl: 'https://vibemac.brootai.workers.dev' };
const GUIDE = `Coder Verifure builds iOS apps on a real Mac (GitHub Actions) and runs them in the iOS Simulator. There is no local shell or Xcode: use only these tools.
Work loop: list_projects → list_files / read_files → edit_files → run_app → get_run (repeat until finished) → get_screenshots and look at the images → fix and run again.
Rules:
- A small app takes 5-10 minutes, a large one 15-20, plus the wait for a free GitHub Mac (often 5-10 minutes). Make all related edits first, then run once. Keep calling get_run with wait_seconds until status is success, failure or cancelled. Never start a second run while one is active.
- To check behaviour, pass a scenario to run_app: it taps, types and verifies text like a user, then returns screenshots and the list of on-screen elements.
- After a successful run always look at the screenshots before telling the user it works.
- edit_files commits straight to the main branch. Every commit can be undone with restore_version. Prefer small exact replacements to rewriting whole files.
- If list_projects says new_swift_files_need_xcode=true, new .swift files are ignored by that Xcode project: put code into existing files.
- Talk to the user in their language and in plain words: many of them are not programmers.`;

const S = (description, extra = {}) => ({ type: 'string', description, ...extra }), PROJECT = S('Project id from list_projects'), RUN = S('Run id from run_app or list_runs');
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const STEP = { type: 'object', description: 'Exactly one key per step', properties: { tap: S('Tap the element with this visible text or accessibility label'), type: S('Type text into the focused field'), see: S('Fail unless this text is on screen'), gone: S('Fail if this text is still on screen'), swipe: { type: 'string', enum: ['up', 'down', 'left', 'right'] }, wait: { type: 'number', description: 'Seconds, up to 15' }, back: { type: 'boolean', description: 'Tap the navigation back button' }, shot: { type: 'boolean', description: 'Take a screenshot' } }, additionalProperties: false };
const DEVICE = { type: 'object', description: 'Simulator settings', properties: { device: S('For example "iPhone 17 Pro", "iPhone 17 Pro Max", "iPhone Air"'), dark: { type: 'boolean' }, bigText: { type: 'boolean', description: 'Accessibility text size' }, fast: { type: 'boolean', description: 'Only build the IPA, without screenshots. About twice as fast; use it when the user only wants to install the app' }, time: S('Status bar time, 9:41'), battery: S('0-100'), net: { type: 'string', enum: ['wifi', '4g', '5g'] }, place: S('lat,lon') }, additionalProperties: false };

const READ = { readOnlyHint: true, openWorldHint: false }, WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const TOOLS = [
  { name: 'list_projects', title: 'Проекты', description: 'List the user\'s projects with their last run. Start here.', inputSchema: obj({}), annotations: READ },
  { name: 'list_repos', title: 'Репозитории', description: 'List GitHub repositories the user has opened to Coder Verifure. Use before create_project.', inputSchema: obj({}), annotations: READ },
  { name: 'list_files', title: 'Файлы проекта', description: 'List files of a project. Use filter to narrow by a part of the path.', inputSchema: obj({ project: PROJECT, filter: S('Case-insensitive part of the path') }, ['project']), annotations: READ },
  { name: 'read_files', title: 'Прочитать файлы', description: 'Read up to 12 text files at once.', inputSchema: obj({ project: PROJECT, paths: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 12 } }, ['project', 'paths']), annotations: READ },
  { name: 'search_code', title: 'Поиск по коду', description: 'Search text in the project code. Very recent edits may not be indexed yet; then use list_files and read_files.', inputSchema: obj({ project: PROJECT, query: S('Words or an identifier') }, ['project', 'query']), annotations: READ },
  { name: 'get_run', title: 'Результат запуска', description: 'Status of a run: steps, the reason of a failure, compiler errors with surrounding code, scenario results. Set wait_seconds to wait for changes instead of polling quickly.', inputSchema: obj({ run: RUN, wait_seconds: { type: 'integer', minimum: 0, maximum: 45, default: 40 } }, ['run']), annotations: READ },
  { name: 'get_screenshots', title: 'Снимки экрана iPhone', description: 'Screenshots of the app on the iPhone from a finished run, plus the visible elements as text when a scenario was used.', inputSchema: obj({ run: RUN }, ['run']), annotations: READ },
  { name: 'get_log', title: 'Журнал сборки', description: 'Raw log of a failed run. Only needed when get_run does not explain the failure.', inputSchema: obj({ run: RUN, find: S('Return only lines containing this text') }, ['run']), annotations: READ },
  { name: 'list_runs', title: 'История запусков', description: 'Recent runs of a project.', inputSchema: obj({ project: PROJECT }, ['project']), annotations: READ },
  { name: 'list_versions', title: 'Версии кода', description: 'Recent commits of a project, newest first.', inputSchema: obj({ project: PROJECT }, ['project']), annotations: READ },
  { name: 'create_project', title: 'Создать проект', description: 'Add a repository as a project. The type (Xcode or website) is detected. If the repository is empty, a working SwiftUI starter app is added.', inputSchema: obj({ repo: S('owner/name from list_repos'), name: S('App name, up to 30 characters') }, ['repo', 'name']), annotations: WRITE, write: true },
  { name: 'edit_files', title: 'Изменить код', description: 'Change files and save them as one commit to the main branch. For each file give either replacements (old must match the file exactly once), or content for a new or fully rewritten file, or delete:true. Nothing is saved if any edit does not apply.', inputSchema: obj({ project: PROJECT, message: S('Short commit message in the user\'s language'), files: { type: 'array', minItems: 1, maxItems: 12, items: obj({ path: S('Path from list_files'), replacements: { type: 'array', maxItems: 30, items: obj({ old: S('Exact existing text, with indentation'), new: S('New text') }, ['old', 'new']) }, content: S('Full file content'), delete: { type: 'boolean' } }, ['path']) } }, ['project', 'message', 'files']), annotations: { ...WRITE, destructiveHint: true }, write: true },
  { name: 'run_app', title: 'Запустить на iPhone', description: 'Build the project on a Mac and run it on an iPhone. Returns a run id at once; then use get_run. Optionally give a scenario of user actions to verify the app.', inputSchema: obj({ project: PROJECT, scenario: { type: 'array', maxItems: 30, items: STEP, description: 'For example [{"tap":"Sign in"},{"type":"Ivan"},{"see":"Welcome"},{"shot":true}]' }, device: DEVICE, configuration: { type: 'string', enum: ['Release', 'Debug'] } }, ['project']), annotations: { ...WRITE, openWorldHint: true }, write: true },
  { name: 'stop_run', title: 'Остановить запуск', description: 'Cancel an active run.', inputSchema: obj({ run: RUN }, ['run']), annotations: WRITE, write: true },
  { name: 'restore_version', title: 'Вернуть версию', description: 'Return all code to an earlier commit. The current state is kept in history. Ask the user first.', inputSchema: obj({ project: PROJECT, sha: S('Full sha from list_versions') }, ['project', 'sha']), annotations: { ...WRITE, destructiveHint: true }, write: true },
];
const shown = me => TOOLS.filter(t => me.mode === 'write' || !t.write).map(({ write, ...t }) => t);
const say = (text, extra = []) => ({ content: [...extra, { type: 'text', text: typeof text === 'string' ? text : JSON.stringify(text, null, 1) }] });
const iso = t => (t ? new Date(t).toISOString() : null);

async function project(env, me, id) {
  const p = await env.DB.prepare('SELECT * FROM projects WHERE id=? AND user_id=?').bind(String(id), me.id).first();
  if (!p) throw new Oops(404, 'Project not found. Call list_projects for valid ids.');
  return { ...p, ...JSON.parse(p.settings) };
}
// Архив с превью без сжатия, но на всякий случай умеем и deflate
export async function unzip(buf) {
  const v = new DataView(buf), out = {}; let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return out;
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) {
    const m = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl)), from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const part = buf.slice(from, from + size); if (!name.endsWith('/')) out[name] = m ? await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer() : part;
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
const base64 = buf => Buffer.from(buf).toString('base64'), text = b => (b ? new TextDecoder().decode(b) : '');

const H = {
  async list_projects({ env, me, url }) {
    const l = (await env.DB.prepare('SELECT p.*, b.id run, b.status, b.created bc FROM projects p LEFT JOIN builds b ON b.id=(SELECT id FROM builds WHERE project_id=p.id ORDER BY created DESC LIMIT 1) WHERE p.user_id=? AND p.archived=0 ORDER BY COALESCE(b.created,p.updated) DESC').bind(me.id).all()).results;
    if (!l.length) return say(`No projects yet. Call list_repos, then create_project. If the user has no suitable repository, ask them to create an empty one at https://github.com/new and open it to Coder Verifure.`);
    return say(l.map(p => { const s = JSON.parse(p.settings); return { id: p.id, name: s.name, repo: p.repo, type: s.mode === 'xcode' ? 'Swift (Xcode)' : s.mode === 'repo' ? 'website bundled into an app' : `website ${s.url}`, folder: s.root, last_run: p.run ? { id: p.run, status: p.status, at: iso(p.bc) } : null, studio: `${url.origin}/studio/?p=${p.id}` }; }));
  },
  async list_repos({ env, me, D }) { const l = await D.repos(env, me); return say(l.length ? l.slice(0, 100) : 'No repositories are open to Coder Verifure. The user has to open at least one in Coder Verifure settings.'); },
  async list_files({ env, me, a }) {
    const p = await project(env, me, a.project), d = await listFiles(env, me, p.repo), q = (a.filter || '').toLowerCase(), l = d.files.filter(f => f.path.toLowerCase().includes(q));
    const pb = d.files.find(f => /\.pbxproj$/.test(f.path)); let old = false;
    if (p.mode === 'xcode' && pb?.text && !d.files.some(f => /(^|\/)project\.yml$/.test(f.path))) old = !(await readFile(env, me, p.repo, pb.sha)).text.includes('PBXFileSystemSynchronizedRootGroup');
    return say(`branch: ${d.branch}\nnew_swift_files_need_xcode: ${old}\nfiles: ${l.length}\n${l.slice(0, 600).map(f => `${f.path} (${f.size})${f.text ? '' : ' [binary]'}`).join('\n')}${l.length > 600 ? '\n… use filter to see the rest' : ''}`);
  },
  async read_files({ env, me, a }) {
    const p = await project(env, me, a.project), d = await listFiles(env, me, p.repo);
    const out = await Promise.all(a.paths.slice(0, 12).map(async path => { const f = d.files.find(x => x.path === path); if (!f) return `=== ${path} ===\n[no such file]`; if (!f.text) return `=== ${path} ===\n[binary or too large]`; return `=== ${path} ===\n${(await readFile(env, me, p.repo, f.sha)).text}`; }));
    const all = out.join('\n\n'); return say(all.length > 180000 ? all.slice(0, 180000) + '\n[cut: read fewer files at once]' : all);
  },
  async search_code({ env, me, a }) {
    const p = await project(env, me, a.project), q = String(a.query).replace(/["\n]/g, ' ').trim().slice(0, 120);
    if (!q) throw new Oops(400, 'Empty query.');
    const r = await gh(env, me.t, `/search/code?per_page=20&q=${encodeURIComponent(`"${q}" repo:${p.repo}`)}`, { accept: 'application/vnd.github.text-match+json' });
    if (!r.ok) return say('Code search is not available right now. Use list_files and read_files.');
    const d = await r.json(); return say(d.items.length ? d.items.map(i => `${i.path}\n${(i.text_matches || []).slice(0, 3).map(m => '  … ' + m.fragment.replace(/\n/g, '\n    ')).join('\n')}`).join('\n\n') : 'Nothing found. Recent edits may not be indexed yet.');
  },
  async create_project({ env, me, a, D, url }) {
    const d = await D.detect(env, me, a.repo);
    if (d.empty) await starter(env, me, { repo: a.repo, name: a.name });
    else if (!d.mode) throw new Oops(400, `This repository cannot be built: ${d.note}`);
    const r = await D.saveProject(env, me, { repo: a.repo, name: a.name, mode: d.empty ? 'xcode' : d.mode, root: d.root || '' });
    return say({ project: r.id, type: d.empty ? 'new SwiftUI app (App/ContentView.swift is the main screen)' : d.mode, studio: `${url.origin}/studio/?p=${r.id}`, next: 'list_files, then edit_files or run_app' });
  },
  async edit_files({ env, me, a }) {
    const p = await project(env, me, a.project), d = await listFiles(env, me, p.repo), bad = [];
    if (new Set(a.files.map(f => f.path)).size !== a.files.length) throw new Oops(400, 'Each path may appear only once.');
    const files = await Promise.all(a.files.map(async f => {
      const cur = d.files.find(x => x.path === f.path), was = cur?.sha ?? null;
      if (f.delete) { if (!cur) bad.push(`${f.path}: no such file`); return { path: f.path, text: null, was }; }
      if (typeof f.content === 'string') return { path: f.path, text: f.content, was };
      if (!f.replacements?.length) { bad.push(`${f.path}: give replacements, content or delete`); return null; }
      if (!cur?.text) { bad.push(`${f.path}: no such text file`); return null; }
      let t = (await readFile(env, me, p.repo, cur.sha)).text;
      f.replacements.forEach((r, i) => { const n = r.old ? t.split(r.old).length - 1 : 0; if (n !== 1) bad.push(`${f.path}: replacement ${i + 1} matches ${n} times, must match exactly once${n ? '. Add surrounding lines' : '. Read the file again and copy the text exactly'}`); else t = t.split(r.old).join(r.new); });
      return { path: f.path, text: t, was };
    }));
    if (bad.length) throw new Oops(409, `Nothing was saved.\n${bad.join('\n')}`);
    await saveFiles(env, me, p.repo, { files, message: `${a.message} (${me.agent})` });
    return say(`Saved ${files.length} file(s) to ${d.branch}. When all edits are done, call run_app to check on the iPhone.`);
  },
  async run_app({ env, me, a, D, url }) {
    const r = await D.startBuild(env, me, { project: a.project, sim: a.device, flow: a.scenario ?? [], configuration: a.configuration });
    return say({ run: r.id, already_running: !!r.same, next: 'Call get_run with this id and wait_seconds=40. Repeat until it is finished.', watch: `${url.origin}/studio/?p=${a.project}` });
  },
  async get_run({ env, me, a, D, url }) {
    const end = Date.now() + Math.min(Math.max(a.wait_seconds ?? 40, 0), 45) * 1000; let b = await D.buildState(env, me, a.run);
    const live = () => b.status === 'queued' || b.status === 'running', first = b.steps.findIndex(s => s.status === 'in_progress');
    while (live() && Date.now() + 9000 < end) { await new Promise(r => setTimeout(r, 9000)); b = await D.buildState(env, me, a.run); if (b.steps.findIndex(s => s.status === 'in_progress') !== first) break; }
    const mins = Math.round((Date.now() - b.created) / 6e4), out = { run: b.id, status: b.status, minutes: b.finished ? Math.round((b.finished - b.created) / 6e4) : mins };
    if (live()) return say({ ...out, step: b.steps.find(s => s.status === 'in_progress')?.name ?? 'waiting for a free Mac', ...(b.files?.ipa ? { ipa_ready: `${url.origin}/builds/?id=${b.id}&install=1 (the user can already install it; screenshots are still being made)` } : {}), next: 'Call get_run again with wait_seconds=40.' });
    if (b.status === 'success') return say({ ...out, next: b.sim?.fast ? 'IPA only: there are no screenshots for this run.' : 'Call get_screenshots and check how the app looks.', install_on_iphone: `${url.origin}/builds/?id=${b.id}&install=1 (give this page to the user when they want the app on their own iPhone; it signs with their own Apple ID)` });
    if (b.status === 'cancelled') return say({ ...out, note: 'The run was stopped.' });
    const errs = (b.issues || []).filter(i => i.level === 'error').slice(0, 12); let code = '';
    if (errs.length) {
      const d = await listFiles(env, me, b.repo), paths = [...new Set(errs.map(e => e.path))].slice(0, 5);
      const src = new Map(await Promise.all(paths.map(async x => { const f = d.files.find(y => y.path === x && y.text); return [x, f ? (await readFile(env, me, b.repo, f.sha)).text.split('\n') : null]; })));
      code = errs.map(e => { const s = src.get(e.path); return `${e.path}:${e.line}:${e.col} ${e.text}${s ? '\n' + s.slice(Math.max(0, e.line - 4), e.line + 3).map((l, i) => { const n = Math.max(1, e.line - 3) + i; return `${n === e.line ? '>' : ' '}${String(n).padStart(4)} ${l}`; }).join('\n') : ''}`; }).join('\n\n');
    }
    return say(`${JSON.stringify({ ...out, reason: b.why?.title, advice: b.why?.text }, null, 1)}\n\n${code ? `ERRORS\n${code}\n\nFix all of them with edit_files, then run_app once.` : `Last log lines:\n${(b.log || '').split('\n').slice(-40).join('\n')}`}`);
  },
  async get_screenshots({ env, me, a, D }) {
    const b = await D.buildState(env, me, a.run);
    if (b.status !== 'success') throw new Oops(409, `The run is ${b.status}. Screenshots exist only after a successful run.`);
    if (b.sim?.fast) throw new Oops(409, 'This run built only the IPA. Call run_app without device.fast to get screenshots.');
    const r = await D.file(env, me, a.run, 'preview'), z = await unzip(await r.arrayBuffer()), info = JSON.parse(text(z['info.json']) || '{}'), flow = JSON.parse(text(z['flow.json']) || 'null'), steps = b.flow || [];
    const names = Object.keys(z).filter(n => /^\d+\.jpg$/.test(n)).sort((x, y) => parseInt(x) - parseInt(y)), pick = names.length > 6 ? [...names.slice(0, 2), ...names.slice(-4)] : names;
    const images = pick.flatMap(n => [{ type: 'text', text: `Screenshot ${parseInt(n)}` }, { type: 'image', data: base64(z[n]), mimeType: 'image/jpeg' }]);
    const res = flow?.map((f, i) => f.end ? `end: screenshot ${parseInt(f.shot)}` : `${f.ok ? 'OK  ' : 'FAIL'} ${JSON.stringify(steps[i] ?? {})}${f.error ? ` — ${f.error}` : ''}${f.shot ? ` (screenshot ${parseInt(f.shot)})` : ''}`);
    const skipped = flow && steps.length > flow.filter(f => !f.end).length ? `Not reached: ${steps.length - flow.filter(f => !f.end).length} step(s)` : '';
    return say([`Device: ${info.device}, iOS ${info.ios}`, info.crashed ? `THE APP CRASHED.\n${text(z['crash.txt']).slice(0, 6000)}` : '', res ? `Scenario:\n${res.join('\n')}\n${skipped}` : info.flowFailed ? 'The scenario could not run; the screenshots are from the launch only.' : '', z['screen.txt'] ? `Elements on the last screen:\n${text(z['screen.txt']).slice(0, 6000)}` : ''].filter(Boolean).join('\n\n'), images);
  },
  async get_log({ env, me, a, D }) {
    const b = await D.buildState(env, me, a.run); if (!b.log) return say('No log is available: it exists only for failed runs.');
    const l = b.log.split('\n'), f = a.find ? l.filter(x => x.toLowerCase().includes(a.find.toLowerCase())) : l; return say(f.slice(-200).join('\n') || 'No matching lines.');
  },
  async list_runs({ env, me, a }) { await project(env, me, a.project); return say((await env.DB.prepare('SELECT id,status,error,created,finished,agent FROM builds WHERE project_id=? AND user_id=? ORDER BY created DESC LIMIT 15').bind(a.project, me.id).all()).results.map(b => ({ run: b.id, status: b.status, error: b.error || undefined, started: iso(b.created), by: b.agent || 'user' }))); },
  async list_versions({ env, me, a }) { const p = await project(env, me, a.project); return say((await versions(env, me, p.repo)).map(v => ({ sha: v.sha, message: v.message, at: iso(v.at) }))); },
  async restore_version({ env, me, a }) { const p = await project(env, me, a.project); await restore(env, me, p.repo, a.sha); return say('Restored. The previous state is still in list_versions.'); },
  async stop_run({ env, me, a, D }) { await D.stop(env, me, a.run); return say('Stopping.'); },
};
function check(schema, a, at = '') {
  for (const k of schema.required || []) if (a[k] === undefined) return `Missing argument: ${at}${k}`;
  for (const [k, v] of Object.entries(a)) {
    const s = schema.properties?.[k]; if (!s) return `Unknown argument: ${at}${k}`;
    const t = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
    if (s.type && !(s.type === t || (s.type === 'integer' && Number.isInteger(v)))) return `Argument ${at}${k} must be ${s.type}`;
    if (s.enum && !s.enum.includes(v)) return `Argument ${at}${k} must be one of: ${s.enum.join(', ')}`;
    if (t === 'array') { if (s.maxItems && v.length > s.maxItems) return `Argument ${at}${k}: at most ${s.maxItems} items`; for (const [i, x] of v.entries()) { const w = `${at}${k}[${i}]`; if (s.items?.type === 'object') { if (!x || typeof x !== 'object' || Array.isArray(x)) return `${w} must be an object`; const e = check(s.items, x, w + '.'); if (e) return e; } else if (s.items?.type && typeof x !== s.items.type) return `${w} must be ${s.items.type}`; } }
    if (t === 'object') { const e = check(s, v, `${at}${k}.`); if (e) return e; }
  }
  return '';
}

export async function mcp(env, req, url, D) {
  const reply = (d, status = 200) => cors(new Response(d === null ? null : JSON.stringify(d), { status, headers: d === null ? {} : { 'content-type': 'application/json', 'cache-control': 'no-store' } }));
  if (req.method === 'OPTIONS') return reply(null, 204);
  if (req.method !== 'POST') { const { no } = await whoIs(env, req, url, D.getApp); return no ?? cors(new Response(null, { status: 405, headers: { allow: 'POST' } })); }
  const { me, no } = await whoIs(env, req, url, D.getApp); if (no) return no;
  const m = await req.json().catch(() => null), id = m?.id ?? null, fail = (code, message, status = 200, data) => reply({ jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } }, status);
  if (!m || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return fail(-32600, 'Invalid request', 400);
  if (m.id === undefined) return reply(null, 202);
  const meta = m.params?._meta || {}, asked = meta[K + 'protocolVersion'], head = req.headers.get('mcp-protocol-version'), modern = !!asked || head === MODERN;
  if (modern) {
    const dec = s => { const x = s?.match(/^=\?base64\?(.*)\?=$/); return x ? new TextDecoder().decode(Uint8Array.from(atob(x[1]), c => c.charCodeAt(0))) : s; };
    if (head !== asked) return fail(-32020, 'MCP-Protocol-Version header does not match the request body', 400);
    if (asked !== MODERN) return fail(-32022, 'Unsupported protocol version', 400, { supported: [MODERN, ...LEGACY], requested: asked });
    if (req.headers.get('mcp-method') !== m.method) return fail(-32020, 'Mcp-Method header does not match the request body', 400);
    if (m.method === 'tools/call' && dec(req.headers.get('mcp-name')) !== m.params?.name) return fail(-32020, 'Mcp-Name header does not match the request body', 400);
  }
  const ok = r => reply({ jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...r, _meta: { [K + 'serverInfo']: INFO } } : r });
  switch (m.method) {
    case 'server/discover': return ok({ supportedVersions: [MODERN, ...LEGACY], capabilities: { tools: {} }, instructions: GUIDE, ttlMs: 36e5, cacheScope: 'public' });
    case 'initialize': { const v = m.params?.protocolVersion; return reply({ jsonrpc: '2.0', id, result: { protocolVersion: LEGACY.includes(v) ? v : LEGACY[0], capabilities: { tools: { listChanged: false } }, serverInfo: INFO, instructions: GUIDE } }); }
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: shown(me), ...(modern ? { ttlMs: 6e5, cacheScope: 'private' } : {}) });
    case 'tools/call': {
      const t = shown(me).find(x => x.name === m.params?.name), a = m.params?.arguments ?? {};
      if (!t) return fail(-32602, TOOLS.some(x => x.name === m.params?.name) ? 'This connection is read-only. The user can reconnect the agent with full access.' : `Unknown tool: ${m.params?.name}`);
      const wrong = check(t.inputSchema, a); if (wrong) return ok({ ...say(wrong), isError: true });
      try { const r = await H[t.name]({ env, me, a, D, url }); await seen(env, me); return ok(r); }
      catch (e) { if (!(e instanceof Oops)) console.error(e.stack || e); return ok({ ...say(e instanceof Oops ? e.message : 'Internal error in Coder Verifure. Try again.'), isError: true }); }
    }
    default: return fail(-32601, 'Method not found', modern ? 404 : 200);
  }
}
