set -uo pipefail
# Симулятор забирает почти всю мощность Mac, поэтому включаем его только после сборки
T="$RUNNER_TEMP/mb"; mkdir -p "$T/screens"
xcrun simctl list devices available -j > "$T/devices.json"
# В команды попадают только проверенные значения
python3 - "$T/devices.json" "$T/screens/info.json" > "$T/sim.env" <<'PY'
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
. "$T/sim.env"; cat "$T/screens/info.json"; echo
xcrun simctl boot "$DEV" || true
xcrun simctl bootstatus "$DEV" > "$T/boot.log" 2>&1 || { tail -n 5 "$T/boot.log"; xcrun simctl shutdown "$DEV" || true; sleep 3; xcrun simctl boot "$DEV"; xcrun simctl bootstatus "$DEV" > /dev/null; }
