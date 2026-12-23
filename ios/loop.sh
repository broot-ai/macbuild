# Пока Mac занят нами, он сам берёт новые правки из ветки и пересобирает: очередь стоим один раз
set -uo pipefail
END=$(( $(date +%s) + 50 * 60 )); LAST=""; URL="https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY"; BR="$GITHUB_REF_NAME"
X=$(ls -d /Applications/Xcode_26*.app 2>/dev/null | sort -V | tail -1); [ -n "$X" ] && sudo xcode-select -s "$X"; xcodebuild -version
brew list xcodegen >/dev/null 2>&1 || HOMEBREW_NO_AUTO_UPDATE=1 brew install -q xcodegen
ID=$(xcrun simctl list devices available -j | python3 -c 'import json,sys;d=json.load(sys.stdin)["devices"];l=[(k,x["udid"]) for k in sorted(d) if "iOS-26" in k for x in d[k] if "Pro Max" in x["name"]];print(l[-1][1])'); xcrun simctl boot "$ID"; READY=""
while [ "$(date +%s)" -lt "$END" ]; do
  git fetch -q "$URL" "$BR" && NOW=$(git rev-parse FETCH_HEAD); [ "$NOW" = "$LAST" ] && { sleep 8; continue; }; LAST=$NOW; git checkout -qf "$NOW"
  [ -f ios/stop ] && break
  OUT="$RUNNER_TEMP/r"; rm -rf "$OUT"; mkdir -p "$OUT"; echo "$NOW" > "$OUT/commit"; (cd ios && xcodegen generate -q && xcodebuild -project CoderVerifure.xcodeproj -scheme CoderVerifure -configuration Debug -destination "id=$ID" -derivedDataPath "$RUNNER_TEMP/dd2" -quiet CODE_SIGNING_ALLOWED=NO COMPILER_INDEX_STORE_ENABLE=NO build) > "$OUT/build.log" 2>&1; echo $? > "$OUT/code"
  if [ "$(cat "$OUT/code")" = 0 ]; then
    [ -z "$READY" ] && { npm ci --no-audit --no-fund >/dev/null 2>&1; (cd web && npm ci --no-audit --no-fund >/dev/null 2>&1 && npx next build >/dev/null 2>&1); READY=1; }
    xcrun simctl bootstatus "$ID" -b >/dev/null; xcrun simctl install booted "$RUNNER_TEMP/dd2/Build/Products/Debug-iphonesimulator/CoderVerifure.app"
    perl -e 'alarm 1100; exec @ARGV' bash ios/screens.sh "$OUT" </dev/null > "$OUT/run.log" 2>&1; pkill -f wrangler; pkill -f workerd; pkill -f mock.mjs; pkill -f mac.mjs; (cd "$OUT" && for f in *.png; do sips -Z 1100 "$f" >/dev/null 2>&1; done)
  fi
  (cd "$OUT" && rm -rf .git && git init -qb ci-app && git add -A . && git -c user.name=vibemac -c user.email=vibemac@users.noreply.github.com commit -qm "Результат $NOW" && git push -qf "$URL" ci-app); echo "готово $NOW: $(cat "$OUT/code")"
done
