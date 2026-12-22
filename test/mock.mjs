import http from 'node:http'; import { execSync } from 'node:child_process'; import { readFileSync } from 'node:fs';
let file = null, runs = [], polls = 0, scenario = 'ok', dispatchTries = 0; const seen = [];
execSync(`rm -rf /tmp/mk && mkdir -p /tmp/mk && cd /tmp/mk && head -c 300000 /dev/urandom > App.ipa && python3 -c "
from PIL import Image
for i,c in enumerate(['#cde','#edc','#ced'],1): Image.new('RGB',(390,844),c).save(f'{i}.png')" && zip -q0 ipa.zip App.ipa && zip -q s.zip 1.png 2.png 3.png`);
http.createServer(async (q, s) => {
  let body = ''; for await (const c of q) body += c; const u = new URL(q.url, 'http://x'), p = u.pathname;
  const j = (d, c = 200) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(d)); };
  seen.push(q.method + ' ' + p);
  if (p === '/_set') { scenario = u.searchParams.get('s'); polls = 0; return j(1); }
  if (p === '/_seen') return j({ seen, file: file && Buffer.from(file, 'base64').toString().slice(0, 20), runs });
  if (p === '/users/broot-ai') return j({ type: 'User' });
  if (p === '/login/oauth/authorize') { s.writeHead(302, { location: u.searchParams.get('redirect_uri') + '?code=c&state=' + u.searchParams.get('state') }); return s.end(); }
  if (p === '/login/oauth/access_token') return j({ access_token: 'tok', expires_in: 28800 });
  if (p.startsWith('/app-manifests/')) return j({ slug: 'mb', client_id: 'i', client_secret: 's', owner: { login: 'broot-ai' } }, 201);
  if (q.headers.authorization !== 'Bearer tok') return j({}, 401);
  if (p === '/user') return j({ id: 7, login: 'broot-ai', avatar_url: '' });
  const repo = { full_name: 'broot-ai/dalia', private: false, default_branch: 'main', permissions: { push: true }, pushed_at: '2026-12-20T00:00:00Z' };
  if (p === '/user/installations') return j({ installations: [{ id: 1 }] });
  if (p === '/user/installations/1/repositories') return j({ repositories: [repo, { ...repo, full_name: 'broot-ai/surgut-transport', private: true }] });
  if (p === '/repos/broot-ai/dalia') return j(repo);
  if (p.includes('/contents/')) { if (q.method === 'PUT') { file = JSON.parse(body).content; return j({}, 201); } return file ? j({ content: file, sha: 'a' }) : j({}, 404); }
  if (p.endsWith('/dispatches')) { if (++dispatchTries < 3) return j({}, 404); runs.unshift({ id: 100 + runs.length, inputs: JSON.parse(body).inputs, display_title: 'MacBuild ' + JSON.parse(body).inputs.build_id }); s.writeHead(204); return s.end(); }
  if (p.endsWith('macbuild.yml/runs')) return j({ workflow_runs: runs });
  const done = polls > 1, bad = scenario === 'bad';
  if (/runs\/\d+$/.test(p)) { polls++; return j({ status: done ? 'completed' : 'in_progress', conclusion: done ? (bad ? 'failure' : 'success') : null, updated_at: new Date().toISOString() }); }
  if (p.endsWith('/jobs')) { const n = ['Set up job', 'Скачиваем код', 'Собираем сайт', 'Готовим оболочку', 'Собираем приложение', 'Сохраняем IPA', 'Снимаем экран', 'Сохраняем скриншоты'];
    return j({ jobs: [{ id: 5, status: done ? 'completed' : 'in_progress', started_at: new Date(Date.now() - 3e5).toISOString(), steps: n.map((name, i) => done ? { name, status: 'completed', conclusion: bad ? (i < 2 ? 'success' : i === 2 ? 'failure' : 'skipped') : 'success' } : { name, status: i < 2 ? 'completed' : i === 2 ? 'in_progress' : 'queued', conclusion: i < 2 ? 'success' : null }) }] }); }
  if (p.endsWith('/artifacts')) return j({ artifacts: [{ id: 1, name: 'macbuild-ipa', size_in_bytes: 3e5 }, { id: 2, name: 'macbuild-screens', size_in_bytes: 2e4 }] });
  if (p.endsWith('/zip')) { s.writeHead(200); return s.end(readFileSync(p.includes('/1/') ? '/tmp/mk/ipa.zip' : '/tmp/mk/s.zip')); }
  if (p.endsWith('/logs')) { s.writeHead(200); return s.end("2026-12-22T10:00:00.1Z ##[group]Run set -e\n2026-12-22T10:00:01.1Z src/App.tsx(12,5): error TS2322: Type 'string' is not assignable to type 'number'.\n2026-12-22T10:00:02.1Z ##[error][MB_BUILD] Команда build завершилась с ошибкой\n"); }
  j({}, 404);
}).listen(8899);
