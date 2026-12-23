// Что из архива попадёт в проект и по каким путям. Общее для сайта и бота
const JUNK = /(^|\/)(__MACOSX|\.git|node_modules|Pods|DerivedData|\.build|\.next|xcuserdata|\.idea|\.vscode)(\/|$)|(^|\/)(\.DS_Store|Thumbs\.db|\._[^/]*)$|^\.github\/workflows\//i;
const SECRET = /(^|\/)(\.env(\.(?!example|sample|template)[^/]*)?|[^/]*\.(p12|p8|pem|key|mobileprovision|cer|keystore|jks))$/i;
const ROOT = /^([^/]+\.xcodeproj\/|(project\.yml|package\.json|index\.html|Package\.swift|Podfile|README(\.md)?)$)/i;
export function arrange(list) {
  const secrets = []; let skipped = 0;
  let files = list.map(e => ({ path: e.name.normalize('NFC').replace(/\\/g, '/').replace(/^(\.?\/)+/, ''), e }));
  // Архив часто хранит всё в одной общей папке. Убираем её, если проект начинается внутри
  for (let i = 0; i < 3; i++) {
    const useful = files.filter(f => !JUNK.test(f.path)), dir = useful[0]?.path.split('/')[0] + '/';
    if (!useful.length || !useful.every(f => f.path.startsWith(dir)) || /\.(xcodeproj|xcassets)\/$/i.test(dir) || !useful.some(f => ROOT.test(f.path.slice(dir.length)))) break;
    files = useful.map(f => ({ ...f, path: f.path.slice(dir.length) }));
  }
  files = files.filter(f => {
    if (!f.path || f.path.split('/').some(x => !x || x === '.' || x === '..') || JUNK.test(f.path)) { skipped++; return false; }
    if (SECRET.test(f.path)) { secrets.push(f.path); return false; }
    return true;
  });
  return { files, skipped, secrets };
}
