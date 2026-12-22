set -euo pipefail
fail() { echo "::error::[$1] $2"; exit 1; }
WWW="$RUNNER_TEMP/mb/www"; mkdir -p "$WWW"
cd "$GITHUB_WORKSPACE/$MB_ROOT" 2>/dev/null || fail MB_ROOT "Папка $MB_ROOT не найдена"
built=no
if [ -f package.json ] && node -e 'process.exit((require("./package.json").scripts||{}).build?0:1)'; then
  built=yes
  if [ -f bun.lock ] || [ -f bun.lockb ]; then
    npm i -g bun; bun install || fail MB_INSTALL "Не установились зависимости"; run="bun run build"
  elif [ -f pnpm-lock.yaml ]; then
    npm i -g pnpm; pnpm install --no-frozen-lockfile || fail MB_INSTALL "Не установились зависимости"; run="pnpm run build"
  elif [ -f yarn.lock ]; then
    command -v yarn >/dev/null || npm i -g yarn
    yarn install || fail MB_INSTALL "Не установились зависимости"; run="yarn run build"
  else
    if [ -f package-lock.json ]; then npm ci || npm install || fail MB_INSTALL "Не установились зависимости"
    else npm install || fail MB_INSTALL "Не установились зависимости"; fi
    run="npm run build"
  fi
  $run || fail MB_BUILD "Команда build завершилась с ошибкой"
  dirs="dist build out dist/client .output/public www _site docs public"
else
  dirs=". docs public dist build out www"
fi
found=""
for d in $dirs dist/*/browser; do
  if [ -f "$d/index.html" ]; then found="$d"; break; fi
done
[ -n "$found" ] || fail MB_NO_INDEX "Не найден index.html (сборка: $built)"
echo "Берём сайт из папки: $found"
rsync -a --exclude .git --exclude .github --exclude node_modules --exclude '.env*' "$found/" "$WWW/"
