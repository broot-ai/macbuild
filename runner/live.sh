set -euo pipefail
T="$RUNNER_TEMP/mb"; . "$T/sim.env"
app=$(find "$T/sim" -maxdepth 1 -name '*.app' -print | head -n 1)
[ -n "$app" ] || { echo "::error::[MB_NO_APP] Приложение не собралось"; exit 1; }
export DEV LIVE_BUILD LIVE_DIR="$T/live" LIVE_BUNDLE LIVE_URL
LIVE_BUNDLE=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")
LIVE_URL=$(python3 -c 'import json,os,re;u=json.loads(os.environ["MB_SIM"])["live"];assert re.fullmatch(r"https://[a-z0-9.-]+",u);print(u)')
xcrun simctl ui "$DEV" appearance "$LOOK" || true
xcrun simctl ui "$DEV" content_size "$TEXT" || true
if [ -n "$PLACE" ]; then xcrun simctl location "$DEV" set "$PLACE" || true; fi
xcrun simctl install "$DEV" "$app"
mkdir -p "$LIVE_DIR"
npm install --prefix "$LIVE_DIR" --ignore-scripts --no-audit --no-fund serve-sim@0.1.50 || { sleep 5; npm install --prefix "$LIVE_DIR" --ignore-scripts --no-audit --no-fund serve-sim@0.1.50; }
node "$T/live.mjs"
