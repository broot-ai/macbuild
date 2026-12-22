set -euo pipefail
T="$RUNNER_TEMP/mb"; S="$T/screens"; . "$T/sim.env"
app=$(find "$T/sim" -maxdepth 1 -name '*.app' -print 2>/dev/null | head -n 1 || true)
[ -n "$app" ] || { echo "::warning::Копия для снимков не собралась, IPA готов"; exit 0; }
bundle=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")
note() { python3 -c 'import json,sys;p=sys.argv[1];d=json.load(open(p));d[sys.argv[2]]=True;json.dump(d,open(p,"w"),ensure_ascii=False)' "$S/info.json" "$1"; }
start=$(date +%s); xcrun simctl bootstatus "$DEV" -b > /dev/null; echo "iPhone готов, ждали ещё $(( $(date +%s) - start )) с"
xcrun simctl ui "$DEV" appearance "$LOOK" || true
xcrun simctl ui "$DEV" content_size "$TEXT" || true
xcrun simctl status_bar "$DEV" override --time "$CLOCK" --batteryState discharging --batteryLevel "$BATTERY" --dataNetwork "$NET" || true
if [ -n "$PLACE" ]; then xcrun simctl location "$DEV" set "$PLACE" || true; fi
xcrun simctl install "$DEV" "$app"
printf '%s' "${MB_FLOW:-[]}" > "$T/flow.json"
steps=$(python3 -c 'import json,sys;print(len(json.load(open(sys.argv[1]))))' "$T/flow.json")
if [ "$steps" -gt 0 ]; then
#XCODEGEN
  mkdir -p "$T/flow/Host" "$T/flow/Flow"; cp "$T/Flow.swift" "$T/flow/Flow/"
  printf 'import SwiftUI\n@main struct Host: App { var body: some Scene { WindowGroup { Text("") } } }\n' > "$T/flow/Host/Host.swift"
  cat > "$T/flow/project.yml" <<'YML'
name: Flow
targets:
  Host: { type: application, platform: iOS, deploymentTarget: "16.0", sources: [Host], settings: { GENERATE_INFOPLIST_FILE: YES, PRODUCT_BUNDLE_IDENTIFIER: app.vibemac.flowhost } }
  Flow: { type: bundle.ui-testing, platform: iOS, deploymentTarget: "16.0", sources: [Flow], dependencies: [{ target: Host }], settings: { GENERATE_INFOPLIST_FILE: YES, SWIFT_VERSION: "5.0", PRODUCT_BUNDLE_IDENTIFIER: app.vibemac.flow } }
schemes:
  Flow: { build: { targets: { Flow: [test] } }, test: { targets: [Flow] } }
YML
  (cd "$T/flow" && xcodegen generate -q && xcodebuild build-for-testing -project Flow.xcodeproj -scheme Flow -destination "id=$DEV" -derivedDataPath dd CODE_SIGNING_ALLOWED=NO -quiet)
fi
xcrun simctl io "$DEV" recordVideo --codec h264 --force "$S/video.mp4" & rec=$!
sleep 3
xcrun simctl launch "$DEV" "$bundle" -MBTour
sleep 6; xcrun simctl io "$DEV" screenshot "$S/1.png"
if [ "$steps" -gt 0 ]; then
  (cd "$T/flow" && TEST_RUNNER_VM_OUT="$S" TEST_RUNNER_VM_BUNDLE="$bundle" TEST_RUNNER_VM_FLOW="$T/flow.json" \
    xcodebuild test-without-building -project Flow.xcodeproj -scheme Flow -destination "id=$DEV" -derivedDataPath dd 2>&1 | tail -n 40) || true
  if [ -f "$S/flow.json" ]; then cat "$S/flow.json"; echo; else echo "::warning::Сценарий не выполнился"; note flowFailed; fi
else
  sleep 5; xcrun simctl io "$DEV" screenshot "$S/2.png"
  sleep 5; xcrun simctl io "$DEV" screenshot "$S/3.png"
fi
running=$(xcrun simctl spawn "$DEV" launchctl list || true)
crash=$(find ~/Library/Logs/DiagnosticReports -name '*.ips' -newer "$T/flow.json" -print0 2>/dev/null | xargs -0 grep -l "\"$bundle\"" 2>/dev/null | head -n 1 || true)
if [ -n "$crash" ]; then echo "::warning::Приложение закрылось само"; note crashed; cp "$crash" "$S/crash.ips"
elif [ "$steps" -eq 0 ] && [[ "$running" != *"$bundle"* ]]; then echo "::warning::Приложение закрылось само"; note crashed; fi
kill -INT "$rec"; wait "$rec" || true
# Лёгкие копии для ИИ-агентов: им не нужны снимки по 3 МБ
mkdir -p "$T/preview"
for f in "$S"/*.png; do sips -s format jpeg -s formatOptions 70 -Z 1100 "$f" --out "$T/preview/$(basename "$f" .png).jpg" >/dev/null; done
for f in info.json flow.json screen.txt; do if [ -f "$S/$f" ]; then cp "$S/$f" "$T/preview/"; fi; done
if [ -f "$S/crash.ips" ]; then head -c 20000 "$S/crash.ips" > "$T/preview/crash.txt"; fi
ls -lh "$S" "$T/preview"
