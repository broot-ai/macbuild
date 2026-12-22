set -euo pipefail
T="$RUNNER_TEMP/mb"; S="$T/screens"; mkdir -p "$S"
app=$(find "$T/sim" -maxdepth 1 -name '*.app' -print | head -n 1)
bundle=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")
xcrun simctl list devices available -j > "$T/devices.json"
# Настройки приходят от сервиса; в команды попадают только проверенные значения
python3 - "$T/devices.json" "$S/info.json" > "$T/sim.env" <<'PY'
import json, os, re, shlex, sys
want = json.loads(os.environ.get("MB_SIM") or "{}")
found = []
for runtime, devices in json.load(open(sys.argv[1]))["devices"].items():
    m = re.search(r"iOS-(\d+)-(\d+)", runtime)
    if m:
        for d in devices:
            if d["name"].startswith("iPhone"):
                v = (int(m[1]), int(m[2]))
                found.append((d["name"] == want.get("device"), v, "Pro" in d["name"] and "Max" not in d["name"], d["name"], d["udid"]))
if not found: sys.exit("Симулятор iPhone не найден")
same, v, _, name, udid = max(found)
json.dump({"device": name, "ios": "%d.%d" % v, "asked": want.get("device") or "", "matched": same or not want.get("device")}, open(sys.argv[2], "w"), ensure_ascii=False)
pick = lambda k, rx, d: str(want.get(k)) if re.fullmatch(rx, str(want.get(k, ""))) else d
out = {"DEV": udid, "LOOK": "dark" if want.get("dark") else "light", "CLOCK": pick("time", r"\d{1,2}:\d{2}", "9:41"),
       "BATTERY": pick("battery", r"\d{1,3}", "100"), "PLACE": pick("place", r"-?\d{1,3}(\.\d+)?,-?\d{1,3}(\.\d+)?", ""),
       "TEXT": "accessibility-large" if want.get("bigText") else "large", "NET": pick("net", r"wifi|4g|5g", "wifi")}
for k, x in out.items(): print(f"{k}={shlex.quote(x)}")
PY
. "$T/sim.env"; cat "$S/info.json"; echo
xcrun simctl boot "$DEV"
xcrun simctl bootstatus "$DEV" -b > /dev/null
xcrun simctl ui "$DEV" appearance "$LOOK" || true
xcrun simctl ui "$DEV" content_size "$TEXT" || true
xcrun simctl status_bar "$DEV" override --time "$CLOCK" --batteryState discharging --batteryLevel "$BATTERY" --dataNetwork "$NET" || true
if [ -n "$PLACE" ]; then xcrun simctl location "$DEV" set "$PLACE" || true; fi
xcrun simctl install "$DEV" "$app"
xcrun simctl io "$DEV" recordVideo --codec h264 --force "$S/video.mp4" & rec=$!
sleep 4
xcrun simctl launch "$DEV" "$bundle" -MBTour
sleep 7; xcrun simctl io "$DEV" screenshot "$S/1.png"
sleep 6; xcrun simctl io "$DEV" screenshot "$S/2.png"
sleep 6; xcrun simctl io "$DEV" screenshot "$S/3.png"
if ! xcrun simctl spawn "$DEV" launchctl list | grep -q "$bundle"; then
  echo "::warning::Приложение закрылось само"; python3 -c 'import json,sys;p=sys.argv[1];d=json.load(open(p));d["crashed"]=True;json.dump(d,open(p,"w"),ensure_ascii=False)' "$S/info.json"
  crash=$(ls -t ~/Library/Logs/DiagnosticReports/*.ips 2>/dev/null | head -n 1 || true)
  if [ -n "$crash" ]; then cp "$crash" "$S/crash.ips"; fi
fi
kill -INT "$rec"; wait "$rec" || true
xcrun simctl shutdown "$DEV" || true
ls -lh "$S"
