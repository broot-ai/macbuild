# Готовит Python для iOS: скачивает сборку BeeWare и раскладывает её внутрь приложения. Вызов: python.sh get | embed (из Xcode)
set -euo pipefail
cd "$(dirname "$0")"; V=3.13-b11; X=Python.xcframework
SUM=e79184f72d8fbc3dbac7fb57145396bd231fe7d0d11da81206dd4a47d9ae0295
if [ "$1" = get ]; then
  # Живые примеры показывают в приложении тот же код, на котором работают
  for f in Patterns/*.swift; do cp "$f" "Recipes/p-$(basename "$f" .swift).txt"; done
  [ -d $X ] && exit 0
  curl -fsSL --retry 4 -o py.tgz "https://github.com/beeware/Python-Apple-support/releases/download/$V/Python-${V%-*}-iOS-support.${V#*-}.tar.gz"
  echo "$SUM  py.tgz" | shasum -a 256 -c - && tar xzf py.tgz $X && rm py.tgz; exit 0
fi
APP="$CODESIGNING_FOLDER_PATH"; [ "$PLATFORM_NAME" = iphoneos ] && S=ios-arm64 || S=ios-arm64_x86_64-simulator
L="$APP/python/lib/python3.13"; rm -rf "$APP/python" "$APP/py"; mkdir -p "$L"
rsync -a --exclude 'test' --exclude tests --exclude idlelib --exclude tkinter --exclude turtledemo --exclude ensurepip --exclude lib2to3 --exclude pydoc_data --exclude _pyrepl --exclude sqlite3 --exclude curses --exclude dbm --exclude 'config-*' --exclude __pycache__ --exclude 'lib-dynload' --exclude venv --exclude wsgiref --exclude unittest --exclude multiprocessing --exclude asyncio "$X/$S/lib/python3.13/" "$L/"
mkdir -p "$L/lib-dynload" "$APP/Frameworks"; rsync -a --exclude __pycache__ Engine/py "$APP/"
# Только те части Python, которые нужны движку: каждая становится отдельным фреймворком, иначе iOS её не загрузит
for M in _socket _ssl _hashlib _struct _json select math _random zlib _datetime binascii _bisect _heapq _queue _uuid _contextvars _opcode pyexpat array unicodedata _sha1 _sha2 _sha3 _md5 _blake2 _pickle _elementtree _posixsubprocess fcntl; do
  F=$(find "$X/$S/lib/python3.13/lib-dynload" -name "$M.*.so" -print -quit); [ -n "$F" ] || continue
  D="$APP/Frameworks/$M.framework"; mkdir -p "$D"; cp "$F" "$D/$M"; B=$(basename "$F" .so)
  cp $X/build/iOS-dylib-Info-template.plist "$D/Info.plist"; plutil -replace CFBundleExecutable -string "$M" "$D/Info.plist"; plutil -replace CFBundlePackageType -string FMWK "$D/Info.plist"; plutil -replace CFBundleIdentifier -string "app.verifure.py$(echo "$M" | tr _ -)" "$D/Info.plist"
  echo "Frameworks/$M.framework/$M" > "$L/lib-dynload/$B.fwork"; echo "python/lib/python3.13/lib-dynload/$B.fwork" > "$D/$M.origin"
  if [ "${CODE_SIGNING_ALLOWED:-NO}" = YES ]; then codesign --force --sign "${EXPANDED_CODE_SIGN_IDENTITY:--}" --timestamp=none "$D"; fi
done
