set -euo pipefail
fail() { echo "::error::[$1] $2"; exit 1; }
T="$RUNNER_TEMP/mb"; mkdir -p "$T/out" "$T/device" "$T/sim"
cd "$GITHUB_WORKSPACE/$MB_ROOT" 2>/dev/null || fail MB_ROOT "Папка $MB_ROOT не найдена"
xcodebuild -version
look() { find . -maxdepth 4 -name "$1" -not -path '*/Pods/*' -not -path '*/node_modules/*' -not -path '*.xcodeproj/*' -print | awk '{print length, $0}' | sort -n | head -n 1 | cut -d' ' -f2-; }
proj=$(look '*.xcodeproj')
if [ -z "$proj" ]; then
  spec=$(look project.yml)
  [ -n "$spec" ] || fail MB_NO_XCODE "Не найден проект Xcode (.xcodeproj или project.yml)"
#XCODEGEN
  (cd "$(dirname "$spec")" && xcodegen generate)
  proj=$(look '*.xcodeproj')
fi
cd "$(dirname "$proj")"
if [ -f Podfile ]; then pod install || fail MB_INSTALL "Не установились библиотеки CocoaPods"; fi
space=$(find . -maxdepth 1 -name '*.xcworkspace' -print | head -n 1)
if [ -n "$space" ]; then box=(-workspace "$space"); else box=(-project "$(basename "$proj")"); fi
xcodebuild -list -json "${box[@]}" > "$T/list.json"
scheme=$(python3 - "$T/list.json" <<'PY'
import json, os, sys
raw = open(sys.argv[1]).read(); d = json.loads(raw[raw.index("{"):])
names = (d.get("workspace") or d.get("project"))["schemes"]
want = os.environ.get("MB_SCHEME", "")
good = [n for n in names if not n.lower().endswith("tests") and not n.startswith("Pods")]
print("Схемы:", ", ".join(names), file=sys.stderr)
print(want if want in names else "" if want else (good or [""])[0])
PY
)
[ -n "$scheme" ] || fail MB_SCHEME "Схема «${MB_SCHEME:-}» не найдена. Список схем есть в журнале"
echo "Собираем схему: $scheme"
# Живому iPhone файл IPA не нужен, сразу собираем копию для симулятора
if [[ "$MB_SIM" == *'"live":'* ]]; then { printf 'cd %q\n' "$PWD"; declare -p box scheme; } > "$T/project.sh"; exit 0; fi
xcodebuild "${box[@]}" -scheme "$scheme" -configuration "$MB_CONFIG" -destination "generic/platform=iOS" \
  -derivedDataPath "$T/dd" -skipMacroValidation -skipPackagePluginValidation -quiet \
  CODE_SIGNING_ALLOWED=NO COMPILER_INDEX_STORE_ENABLE=NO DEBUG_INFORMATION_FORMAT=dwarf build || fail MB_XCODE "Xcode не собрал проект"
app=$(find "$T/dd/Build/Products/$MB_CONFIG-iphoneos" -maxdepth 1 -name '*.app' -print | head -n 1)
[ -n "$app" ] || fail MB_NO_APP "Схема не создаёт приложение для iPhone"
mkdir -p "$T/Payload"; cp -R "$app" "$T/Payload/"
(cd "$T" && zip -qry out/App.ipa Payload)
ls -lh "$T/out/App.ipa"
# Копию для снимков экрана соберём следующим шагом, чтобы IPA её не ждал
{ printf 'cd %q\n' "$PWD"; declare -p box scheme; } > "$T/project.sh"
