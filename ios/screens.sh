# Проверка приложения на симуляторе: рядом работает сам сервис с ненастоящим GitHub, поэтому на снимках живые данные
set -uo pipefail
OUT="$1"; mkdir -p "$OUT"; cd "$(dirname "$0")/.."
python3 -c 'import PIL' 2>/dev/null || python3 -m pip install -q --break-system-packages pillow 2>&1 | tail -1
rm -rf .wrangler/state /tmp/app.json
node test/mock.mjs > "$OUT/mock.log" 2>&1 &
sed 's/"build": {[^}]*},//' wrangler.jsonc > .wr-test.jsonc
npx wrangler dev -c .wr-test.jsonc --port 8787 --test-scheduled --var GH_API:http://localhost:8899 --var GH_WEB:http://localhost:8899 --var TG_API:http://localhost:8899 --var OIDC:http://localhost:8898 > "$OUT/wrangler.log" 2>&1 &
for i in $(seq 60); do curl -s localhost:8787/api/me && break; sleep 1; done; echo
node test/app.mjs | tee "$OUT/api.txt"; [ -f /tmp/app.json ] || { echo 'нет ключа'; exit 1; }; J() { node -p "JSON.parse(require('fs').readFileSync('/tmp/app.json'))['$1']"; }
xcrun simctl ui booted appearance light
export SIMCTL_CHILD_CV_SITE=http://localhost:8787; TOKEN=$(J token); P=$(J project); G=$(J good); E_=$(J bad)
APP=app.verifure.coder; n=0
shot() { n=$((n + 1)); SIMCTL_CHILD_CV_TOKEN="$TOKEN" SIMCTL_CHILD_CV_OPEN="${2:-}" SIMCTL_CHILD_CV_TAB="${3:-}" SIMCTL_CHILD_CV_PUSH="${4:-}" xcrun simctl launch --terminate-running-process booted $APP ${6:-} > /dev/null; sleep "${5:-7}"; xcrun simctl io booted screenshot "$OUT/$(printf %02d $n)-$1.png" 2>/dev/null; xcrun simctl spawn booted launchctl list | grep "$APP" > /dev/null || { echo "УПАЛО: $1"; }; }
# Запуск: кадры подряд, чтобы увидеть фото до первого экрана
if [ -n "${ONLY_LOOK:-}" ]; then TOKEN=$(J token); shot список "" 0 "" 14; xcrun simctl terminate booted $APP; sleep 2
  xcrun simctl io booted recordVideo --codec h264 --force /tmp/l.mov > /dev/null 2>&1 & V=$!; sleep 4; shot запуск "" 0 "" 5; kill -INT $V; wait $V; which ffmpeg > /dev/null || HOMEBREW_NO_AUTO_UPDATE=1 brew install -q ffmpeg > /dev/null 2>&1
  ffmpeg -v error -i /tmp/l.mov -vf fps=5,scale=300:-1 "$OUT/кадр-%02d.png"; shot настройки "coderverifure://settings/x" "" "" 9; shot инструменты "" 2 "" 9; shot путь "" 2 "road"; shot тексты "" 2 "listing"; shot пример "" 2 "recipe"; shot просьбы "" 2 "asks"; shot касание "" 4 "tap"; shot о-программе "" 0 "about"; exit; fi
if [ -n "${ONLY_UI:-}" ]; then TOKEN=$(J token); for i in 1 2 3; do shot приёмы-$i "" 2 "patterns" $((6 + i)); done; for p in tabs sheet swipe refresh carousel skeleton toast steps dial; do shot пример-$p "" 2 "pattern:$p" 5; done; xcrun simctl ui booted appearance dark; shot тёмные-приёмы "" 2 "patterns" 8; exit; fi
if [ -n "${ONLY_TOOLS:-}" ]; then TOKEN=$(J token); cp "$RUNNER_TEMP/out/CoderVerifure.ipa" /tmp/self.ipa; shot инструменты "" 2 "" 12; for p in ipa shots:demo prompt project perms codable scale log crash json store strings icon privacy size assets a11y deep universal diff color swift device plist; do shot и-${p%%:*} "" 2 "tool:$p" 5; done
  shot инструкции "" 2 guides; for p in build name words; do shot т-$p "" 2 "topic:$p" 4; done; shot агенты "" 2 agents; shot доступ "" 2 access; shot админка "" 2 admin; shot команды "" 4 tap; shot лупбек "" 4 loop; shot установка "" 4 "" 9; shot настройки "coderverifure://settings/x" "" "" 9
  xcrun simctl ui booted appearance dark; shot тёмные-инструменты "" 2 "" 8; shot тёмный-цвет "" 2 "tool:color"; shot тёмная-инструкция "" 2 "topic:build"; exit; fi
# Связка целиком: приложение объявляет себя через Bonjour, ненастоящий iPhone находит его и вводит код
python3 -m pip install -q --break-system-packages cryptography 2>&1 | tail -1; rm -f /tmp/cv-code
xcrun simctl privacy booted grant all $APP 2>/dev/null; SIMCTL_CHILD_SIBOOT_IOS_TEST=1 SIMCTL_CHILD_SIBOOT_IOS=27.3 shot связка-ждём "" 4 "pair" 15; python3 test/pair.py sim > "$OUT/pair.txt" 2>&1 & W=$!; sleep 9; xcrun simctl io booted screenshot "$OUT/связка-код.png"; wait $W; sleep 3; xcrun simctl io booted screenshot "$OUT/связка-готово.png"; cat "$OUT/pair.txt"
D=$(xcrun simctl get_app_container booted $APP data); find "$D/Library/Engine" -name "*log*" -exec cp {} "$OUT/" \;
if [ -n "${ONLY_PAIR:-}" ]; then TOKEN=$(J token); shot список "" 0 "" 14; SIMCTL_CHILD_CV_SITE=http://localhost:9 shot без-сайта "" 0 "" 12; shot инструкция "" 4 "help" 9; shot запуск "" 0 "" 1; shot о-программе "" 0 "about" 9; shot настройки "coderverifure://settings/x" "" "" 9; exit; fi
TOKEN="" shot вход "" "" "" 12
TOKEN=$(J token)
S() { curl -s "localhost:8899/_set?s=$1" > /dev/null; }; Q() { curl -s "localhost:8787/api/builds/$1" -H "Authorization: Bearer $TOKEN" > /dev/null; }
xcrun simctl spawn booted defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
S ok; for i in 1 2 3 4; do Q $G; sleep 1; done; S bad; for i in 1 2 3 4; do Q $E_; sleep 1; done
shot проекты; S ok; for i in 1 2 3 4 5; do Q $G; sleep 1; done; shot проект "coderverifure://project/$P" "" "" 9; shot установка "coderverifure://install/$G" "" "" 9; shot сборка "coderverifure://build/$G" "" "" 24; S bad; shot ошибка "coderverifure://build/$E_" "" "" 24
shot код "" "" "code:$P"; shot редактор "" "" "edit:$P:$(J file)" 9; shot ии "" "" "ai:$P:$E_"; shot версии "" "" "versions:$P"
S ok; shot сборки "" 1; shot инструменты "" 2; shot настройки "coderverifure://settings/x"; shot виджеты "" "" "wall"; shot криптография "" 4 "crypto" 60; shot установщик "" 4 "" 12; shot инструкция "" 4 "help";  cp "$RUNNER_TEMP/out/CoderVerifure.ipa" /tmp/self.ipa; shot ставим "" 4 "ipa:/tmp/self.ipa" 25;  shot поиск "" 3; shot страница "" 2 "tool:project" 9; shot новый "" "" "new" 9
# Живой iPhone с настоящими записанными кадрами
if [ -f test/live-frames.bin ]; then node test/mac.mjs > /dev/null 2>&1 & sleep 1; S live; B=$(curl -s localhost:8787/api/builds -H "Authorization: Bearer $TOKEN" -d "{\"project\":\"$P\",\"live\":true}" | node -p 'JSON.parse(require("fs").readFileSync(0)).id'); curl -s "localhost:8787/api/builds/$B" -H "Authorization: Bearer $TOKEN" > /dev/null
  R=$(curl -s localhost:8899/_seen | node -p 'JSON.parse(require("fs").readFileSync(0)).runs[0].id'); curl -s -G "localhost:8898/join" --data-urlencode "id=$B" --data-urlencode "bad={\"run_id\":\"$R\"}" > /dev/null; shot живой "coderverifure://live/$B" "" "" 10; shot живой-весь "coderverifure://live/$B" "" "" 12 "-liveFull YES -liveHint YES"
  # Нажатия: приложение само правит код, запускает сборку и трогает экран
  (cd ios && TEST_RUNNER_CV_OUT="$OUT" TEST_RUNNER_CV_TOKEN="$TOKEN" TEST_RUNNER_CV_PROJECT="$P" TEST_RUNNER_CV_LIVE="$B" xcodebuild test -project CoderVerifure.xcodeproj -scheme CoderVerifureUI -destination "id=$(xcrun simctl list devices booted -j | python3 -c 'import json,sys;print([x["udid"] for l in json.load(sys.stdin)["devices"].values() for x in l][0])')" -derivedDataPath "$RUNNER_TEMP/dd3" -only-testing:CoderVerifureUI/Flow/test4Live CODE_SIGNING_ALLOWED=YES) > "$OUT/ui4.log" 2>&1
  curl -s localhost:8898/got > "$OUT/live.json"; curl -s localhost:8787/api/builds/$B/cancel -X POST -H "Authorization: Bearer $TOKEN" -d '{}' > /dev/null; S ok; for i in 1 2 3 4 5 6; do Q $B; sleep 1; done; S hold
  (cd ios && TEST_RUNNER_CV_OUT="$OUT" TEST_RUNNER_CV_TOKEN="$TOKEN" TEST_RUNNER_CV_PROJECT="$P" xcodebuild test -project CoderVerifure.xcodeproj -scheme CoderVerifureUI -destination "id=$(xcrun simctl list devices booted -j | python3 -c 'import json,sys;print([x["udid"] for l in json.load(sys.stdin)["devices"].values() for x in l][0])')" -derivedDataPath "$RUNNER_TEMP/dd3" -skip-testing:CoderVerifureUI/Flow/test4Live CODE_SIGNING_ALLOWED=YES) > "$OUT/ui.log" 2>&1; curl -s 'localhost:8899/_repo?r=dalia' > "$OUT/repo.json"; fi
S ok; xcrun simctl ui booted appearance dark; shot тёмный-список; shot тёмный-проект "coderverifure://project/$P" "" "" 9; shot тёмный-настройки "coderverifure://settings/x"; shot тёмный-виджеты "" "" "wall"; xcrun simctl ui booted appearance light; xcrun simctl ui booted content_size accessibility-extra-large; shot крупно-проект "coderverifure://project/$P"; shot крупно-настройки "coderverifure://settings/x"; shot крупно-список; xcrun simctl ui booted content_size large
find ~/Library/Logs/DiagnosticReports -name 'CoderVerifure*' -newer "$OUT/api.txt" -exec cp {} "$OUT/" \; 2>/dev/null; ls "$OUT"
