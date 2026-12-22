// Работа с кодом проекта через GitHub: чтение, сохранение без потери чужих правок, история.
import { Oops, api as apiOf, gh, ghJson, unb64, okRepo } from './github.js';
const TEXT = /\.(swift|m|mm|h|c|cpp|metal|js|jsx|ts|tsx|mjs|cjs|vue|svelte|astro|html?|css|scss|sass|less|json|ya?ml|toml|md|txt|xml|plist|entitlements|strings|xcstrings|xcprivacy|pbxproj|xcscheme|xcconfig|storyboard|xib|svg|sh|py|rb|podspec|env\.example|gitignore|resolved)$|(^|\/)(Podfile|Gemfile|Dockerfile|Makefile|LICENSE|README)$/i;
const SKIP = /(^|\/)(node_modules|Pods|\.git|DerivedData|\.build|\.next|dist|build)\//;
const MAX_FILE = 600000;
const okPath = p => typeof p === 'string' && p.length < 400 && !/[\u0000-\u001f\\]/.test(p) && !p.startsWith('/') && !p.split('/').some(x => !x || x === '.' || x === '..');
const enc = p => p.split('/').map(encodeURIComponent).join('/');

export async function head(env, me, repo) {
  const r = await ghJson(env, me.t, `/repos/${repo}`, 'Репозиторий'), branch = r.default_branch;
  const ref = await gh(env, me.t, `/repos/${repo}/git/ref/heads/${enc(branch)}`);
  if (ref.status === 404 || ref.status === 409) return { branch, sha: null };
  if (!ref.ok) throw new Oops(502, `GitHub ответил ошибкой ${ref.status}. Попробуйте через минуту.`);
  return { branch, sha: (await ref.json()).object.sha };
}
async function treeAt(env, me, repo, sha) {
  const t = await ghJson(env, me.t, `/repos/${repo}/git/trees/${sha}?recursive=1`, 'Файлы');
  return { cut: t.truncated, blobs: t.tree.filter(x => x.type === 'blob') };
}
export async function listFiles(env, me, repo) {
  const h = await head(env, me, repo);
  if (!h.sha) return { branch: h.branch, head: null, files: [], cut: false };
  const { cut, blobs } = await treeAt(env, me, repo, h.sha);
  return { branch: h.branch, head: h.sha, cut, files: blobs.filter(x => !SKIP.test(x.path)).slice(0, 5000).map(x => ({ path: x.path, sha: x.sha, size: x.size, text: TEXT.test(x.path) && x.size <= MAX_FILE })) };
}
export async function readFile(env, me, repo, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha || '')) throw new Oops(400, 'Неверный файл.');
  const b = await ghJson(env, me.t, `/repos/${repo}/git/blobs/${sha}`, 'Файл');
  if (b.size > MAX_FILE) throw new Oops(400, 'Файл слишком большой для редактора.');
  const text = new TextDecoder().decode(unb64(b.content.replace(/\s/g, '')));
  if (text.includes('\0')) throw new Oops(400, 'Это не текстовый файл.');
  return { text };
}
async function send(env, me, path, method, body, what) {
  const r = await gh(env, me.t, path, { method, body });
  if (r.ok) return r.json();
  if (r.status === 403) throw new Oops(403, 'GitHub не дал сохранить. Проверьте, что у Coder Verifure есть доступ к этому репозиторию.');
  if (r.status === 422 || r.status === 409) throw new Oops(409, `${what}: GitHub отклонил изменение. Возможно, основная ветка защищена.`);
  throw new Oops(502, `${what}: ошибка GitHub ${r.status}.`);
}
async function commit(env, me, repo, h, tree, message) {
  const c = await send(env, me, `/repos/${repo}/git/commits`, 'POST', { message, tree, parents: [h.sha] }, 'Сохранение');
  await send(env, me, `/repos/${repo}/git/refs/heads/${enc(h.branch)}`, 'PATCH', { sha: c.sha, force: false }, 'Сохранение');
  return c.sha;
}
// files: [{ path, text | null, was }], was: версия файла, которую видел человек
export async function saveFiles(env, me, repo, body) {
  const files = Array.isArray(body.files) ? body.files : [];
  if (!files.length || files.length > 60) throw new Oops(400, 'За один раз можно сохранить от 1 до 60 файлов.');
  let total = 0;
  for (const f of files) {
    if (!okPath(f.path)) throw new Oops(400, `Неверный путь файла: ${String(f.path).slice(0, 80)}`);
    if (/^\.github\/workflows\//i.test(f.path)) throw new Oops(400, 'Файлы запуска GitHub (.github/workflows) отсюда менять нельзя.');
    if (f.text !== null && typeof f.text !== 'string') throw new Oops(400, 'Неверное содержимое файла.');
    total += f.text?.length ?? 0;
  }
  if (total > 3e6) throw new Oops(400, 'Слишком много текста за один раз.');
  const h = await head(env, me, repo);
  if (!h.sha) throw new Oops(409, 'Репозиторий пустой.');
  const { blobs } = await treeAt(env, me, repo, h.sha), now = new Map(blobs.map(b => [b.path, b]));
  const lost = files.filter(f => (now.get(f.path)?.sha ?? null) !== (f.was ?? null));
  if (lost.length) throw new Oops(409, `Файл изменился на GitHub после того, как вы его открыли: ${lost.map(f => f.path).join(', ')}. Скопируйте свои правки и обновите файлы.`);
  const t = await send(env, me, `/repos/${repo}/git/trees`, 'POST', {
    base_tree: h.sha, tree: files.map(f => (f.text === null ? { path: f.path, mode: '100644', type: 'blob', sha: null } : { path: f.path, mode: now.get(f.path)?.mode ?? '100644', type: 'blob', content: f.text })),
  }, 'Сохранение');
  const message = String(body.message || '').trim().slice(0, 200) || `Изменения из Coder Verifure: ${files.map(f => f.path.split('/').pop()).slice(0, 3).join(', ')}`;
  await commit(env, me, repo, h, t.sha, message);
  return listFiles(env, me, repo);
}
export async function versions(env, me, repo) {
  const h = await head(env, me, repo);
  if (!h.sha) return [];
  const l = await ghJson(env, me.t, `/repos/${repo}/commits?sha=${encodeURIComponent(h.branch)}&per_page=25`, 'История');
  return l.map(c => ({ sha: c.sha, message: c.commit.message.split('\n')[0], at: Date.parse(c.commit.committer.date), who: c.author?.login ?? c.commit.author.name }));
}
// Возврат не стирает историю: старое содержимое сохраняется новой версией поверх
export async function restore(env, me, repo, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha || '')) throw new Oops(400, 'Неверная версия.');
  const h = await head(env, me, repo);
  const cmp = await ghJson(env, me.t, `/repos/${repo}/compare/${sha}...${h.sha}?per_page=1`, 'Версия');
  if (cmp.status !== 'ahead') throw new Oops(400, cmp.status === 'identical' ? 'Это и есть текущая версия.' : 'Эта версия не из основной ветки.');
  const old = await ghJson(env, me.t, `/repos/${repo}/git/commits/${sha}`, 'Версия');
  await commit(env, me, repo, h, old.tree.sha, `Возврат к версии «${old.message.split('\n')[0].slice(0, 100)}»`);
  return listFiles(env, me, repo);
}

// ---------- загрузка ZIP ----------
// Архив распаковывает браузер. Сюда приходят готовые файлы: текст пачками, остальное по одному
const FIRST = 'README.md';
export async function importBlob(env, me, repo, req) {
  if (!okRepo(repo)) throw new Oops(400, 'Выберите репозиторий.');
  if (+req.headers.get('content-length') > 28e6) throw new Oops(400, 'Файл больше 20 МБ.');
  const r = await fetch(`${apiOf(env)}/repos/${repo}/git/blobs`, { method: 'POST', body: req.body, headers: { accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'VibeMac', 'x-github-api-version': '2022-11-28', authorization: `Bearer ${me.t}` } });
  if (r.status === 401) throw new Oops(401, 'Вход устарел. Войдите через GitHub ещё раз.');
  if (r.status === 429 || (r.status === 403 && (r.headers.get('retry-after') || r.headers.get('x-ratelimit-remaining') === '0'))) throw new Oops(429, 'GitHub просит подождать минуту: слишком много файлов сразу.');
  if (!r.ok) throw new Oops(r.status === 403 || r.status === 404 ? 403 : 502, r.status === 403 || r.status === 404 ? 'GitHub не дал записать файлы. Проверьте доступ к этому репозиторию.' : `GitHub не принял файл (ошибка ${r.status}).`);
  return { sha: (await r.json()).sha };
}
export async function importFiles(env, me, body) {
  const repo = body.repo, files = Array.isArray(body.files) ? body.files : [];
  if (!okRepo(repo)) throw new Oops(400, 'Выберите репозиторий.');
  if (!files.length || files.length > 400) throw new Oops(400, 'Неверная пачка файлов.');
  for (const f of files) {
    if (!okPath(f.path) || /^\.github\/workflows\//i.test(f.path)) throw new Oops(400, `Неверный путь файла: ${String(f.path).slice(0, 80)}`);
    if (!(typeof f.text === 'string' || /^[0-9a-f]{40}$/.test(f.sha || ''))) throw new Oops(400, 'Неверное содержимое файла.');
  }
  let h = await head(env, me, repo);
  if (!h.sha) {
    const r = await gh(env, me.t, `/repos/${repo}/contents/${FIRST}`, { method: 'PUT', body: { message: 'Новый проект', content: b64u(`# ${repo.split('/')[1]}\n`) } });
    if (!r.ok) throw new Oops(r.status === 403 ? 403 : 502, 'GitHub не дал записать файлы. Проверьте доступ Coder Verifure к этому репозиторию.');
    h = await head(env, me, repo);
  }
  // Пачки складываются в одно дерево, а версия создаётся одна, в самом конце
  if (body.tree && (!/^[0-9a-f]{40}$/.test(body.tree) || body.head !== h.sha)) throw new Oops(409, 'Пока шла загрузка, код на GitHub изменился. Загрузите архив ещё раз.');
  const t = await send(env, me, `/repos/${repo}/git/trees`, 'POST', { base_tree: body.tree || h.sha, tree: files.map(f => ({ path: f.path, mode: '100644', type: 'blob', ...(f.sha ? { sha: f.sha } : { content: f.text }) })) }, 'Загрузка');
  if (body.last) await commit(env, me, repo, h, t.sha, `Загружен архив ${String(body.name || 'ZIP').replace(/[\u0000-\u001f]/g, '').slice(0, 80)}`);
  return { head: h.sha, tree: t.sha };
}

const b64u = t => { let s = ''; for (const b of new TextEncoder().encode(t)) s += String.fromCharCode(b); return btoa(s); };
export async function starter(env, me, body) {
  const repo = body.repo, name = String(body.name || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 30);
  if (!okRepo(repo) || !name) throw new Oops(400, 'Выберите репозиторий и напишите название.');
  const h = await head(env, me, repo), slug = repo.toLowerCase().split('/').map(p => p.replace(/[^a-z0-9]/g, '') || 'x').map(p => (/^\d/.test(p) ? 'a' + p : p)).join('.');
  if (h.sha) { const { blobs } = await treeAt(env, me, repo, h.sha); if (blobs.some(b => !/^(README(\.md)?|LICENSE(\.\w+)?|\.gitignore|\.gitattributes)$/i.test(b.path))) throw new Oops(409, 'В репозитории уже есть код. Для нового приложения нужен пустой.'); }
  else {
    const r = await gh(env, me.t, `/repos/${repo}/contents/README.md`, { method: 'PUT', body: { message: 'Новый проект', content: b64u(`# ${name}\n`) } });
    if (!r.ok) throw new Oops(r.status === 403 ? 403 : 502, 'GitHub не дал записать файлы. Проверьте доступ Coder Verifure к этому репозиторию.');
  }
  const files = {
    'project.yml': `name: App\noptions:\n  createIntermediateGroups: true\ntargets:\n  App:\n    type: application\n    platform: iOS\n    deploymentTarget: "17.0"\n    sources: [App]\n    settings:\n      PRODUCT_BUNDLE_IDENTIFIER: app.vibemac.${slug}\n      INFOPLIST_KEY_CFBundleDisplayName: ${JSON.stringify(name)}\n      GENERATE_INFOPLIST_FILE: YES\n      INFOPLIST_KEY_UILaunchScreen_Generation: YES\n      INFOPLIST_KEY_UIApplicationSceneManifest_Generation: YES\n      INFOPLIST_KEY_ITSAppUsesNonExemptEncryption: NO\n      MARKETING_VERSION: "1.0"\n      CURRENT_PROJECT_VERSION: "1"\n      SWIFT_VERSION: "5.0"\n      TARGETED_DEVICE_FAMILY: "1"\n`,
    'App/MainApp.swift': `import SwiftUI\n\n@main\nstruct MainApp: App {\n    var body: some Scene {\n        WindowGroup {\n            ContentView()\n        }\n    }\n}\n`,
    'App/ContentView.swift': `import SwiftUI\n\nstruct ContentView: View {\n    @State private var count = 0\n\n    var body: some View {\n        NavigationStack {\n            VStack(spacing: 24) {\n                Text("\\(count)")\n                    .font(.system(.largeTitle, design: .rounded, weight: .bold))\n                    .contentTransition(.numericText())\n                Button("Нажми меня") {\n                    withAnimation { count += 1 }\n                }\n                .buttonStyle(.borderedProminent)\n                .controlSize(.large)\n            }\n            .navigationTitle(${JSON.stringify(name)})\n        }\n    }\n}\n\n#Preview {\n    ContentView()\n}\n`,
    '.gitignore': `.DS_Store\nxcuserdata/\nDerivedData/\n*.xcodeproj\n`,
  };
  const l = await listFiles(env, me, repo), sha = new Map(l.files.map(f => [f.path, f.sha]));
  await saveFiles(env, me, repo, { files: Object.entries(files).map(([path, text]) => ({ path, text, was: sha.get(path) ?? null })), message: 'Стартовое приложение SwiftUI' });
  return { ok: true };
}

// Точные места ошибок из журнала: файл, строка, текст
export function findIssues(log, repo) {
  const name = repo.split('/')[1], out = [], seen = new Set();
  for (const raw of log.split('\n')) {
    const l = raw.replace(/^\d{4}-\S+Z /, '').replace(/\u001b\[[\d;]*m/g, '');
    const m = l.match(/^(?:##\[error\])?\s*(\S.*?\.(?:swift|m|mm|h|c|cpp|metal|storyboard|xib|xcassets)):(\d+):(?:(\d+):)?\s*(?:fatal )?(error|warning): (.+)$/) || l.match(/^\s*(\S+?\.(?:tsx?|jsx?|vue|svelte))\((\d+),(\d+)\): (error|warning)(?: TS\d+)?: (.+)$/);
    if (!m) continue;
    const i = m[1].indexOf(`/${name}/${name}/`), path = (i >= 0 ? m[1].slice(i + name.length * 2 + 3) : m[1]).replace(/^\.\//, ''), k = `${path}:${m[2]}:${m[5]}`;
    if (seen.has(k) || /SourcePackages|DerivedData|\/Pods\//.test(path)) continue;
    seen.add(k); out.push({ path, line: +m[2], col: +(m[3] || 1), level: m[4], text: m[5].trim() });
  }
  return [...out.filter(x => x.level === 'error').slice(0, 60), ...out.filter(x => x.level === 'warning').slice(0, 40)];
}
