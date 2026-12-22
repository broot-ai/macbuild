set -euo pipefail
T="$RUNNER_TEMP/mb"; S="$T/screens"; mkdir -p "$S"
dev=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
found = []
for runtime, devices in json.load(sys.stdin)["devices"].items():
    m = re.search(r"iOS-(\d+)-(\d+)", runtime)
    if m:
        for d in devices:
            if d["name"].startswith("iPhone"):
                found.append(((int(m[1]), int(m[2])), "Pro" in d["name"] and "Max" not in d["name"], d["name"], d["udid"]))
print(max(found)[3] if found else "")')
[ -n "$dev" ] || { echo "::warning::Симулятор iPhone не найден"; exit 1; }
xcrun simctl boot "$dev"
xcrun simctl bootstatus "$dev" -b
xcrun simctl status_bar "$dev" override --time 9:41 --batteryState charged --batteryLevel 100 || true
xcrun simctl install "$dev" "$T/sim/App.app"
xcrun simctl io "$dev" recordVideo --codec h264 --force "$S/video.mp4" & rec=$!
sleep 2
xcrun simctl launch "$dev" "$MB_BUNDLE" -MBTour
sleep 8;  xcrun simctl io "$dev" screenshot "$S/1.png"
sleep 6;  xcrun simctl io "$dev" screenshot "$S/2.png"
sleep 6;  xcrun simctl io "$dev" screenshot "$S/3.png"
kill -INT "$rec"; wait "$rec" || true
xcrun simctl shutdown "$dev" || true
ls -lh "$S"
