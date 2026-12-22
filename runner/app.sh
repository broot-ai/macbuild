set -euo pipefail
fail() { echo "::error::[$1] $2"; exit 1; }
T="$RUNNER_TEMP/mb"; mkdir -p "$T/www" "$T/icons" "$T/out"
xcodebuild -version
# Иконка: из проекта, а если её нет, то первая буква названия
pic=""
for n in icon-1024.png icon-512.png icon-512x512.png android-chrome-512x512.png logo512.png pwa-512x512.png apple-touch-icon.png icon-192.png logo192.png icon.png logo.png; do
  pic=$(find "$T/www" "$GITHUB_WORKSPACE" -name "$n" -not -path '*/node_modules/*' -print 2>/dev/null | head -n 1 || true)
  if [ -n "$pic" ]; then break; fi
done
letter=$(python3 -c 'import os;print(os.environ["MB_NAME"].strip()[0].upper())')
if [ -n "$pic" ]; then swift "$T/icon.swift" "$T/icon.png" "$letter" "$pic"; else swift "$T/icon.swift" "$T/icon.png" "$letter"; fi
mk() { sips -z "$1" "$1" "$T/icon.png" --out "$T/icons/$2" >/dev/null; }
mk 120 "AppIcon60x60@2x.png"; mk 180 "AppIcon60x60@3x.png"
mk 152 "AppIcon76x76@2x~ipad.png"; mk 167 "AppIcon83.5x83.5@2x~ipad.png"

make_app() { # sdk target папка платформа
  local app="$T/$3/App.app"; mkdir -p "$app"
  xcrun --sdk "$1" swiftc -swift-version 5 -O -parse-as-library -target "$2" "$T/App.swift" -o "$app/App" \
    || fail MB_SWIFT "Не собралась оболочка приложения"
  cp "$T"/icons/* "$app/"
  if [ "$MB_MODE" = repo ]; then cp -R "$T/www" "$app/www"; fi
  MB_PLATFORM="$4" python3 "$T/plist.py" "$app/Info.plist" "$T/www"
  printf 'APPL????' > "$app/PkgInfo"
}
make_app iphoneos arm64-apple-ios16.0 device iPhoneOS
make_app iphonesimulator "$(uname -m)-apple-ios16.0-simulator" sim iPhoneSimulator
codesign --force -s - "$T/sim/App.app"
mkdir -p "$T/Payload"; cp -R "$T/device/App.app" "$T/Payload/"
(cd "$T" && zip -qry out/App.ipa Payload)
ls -lh "$T/out/App.ipa"
