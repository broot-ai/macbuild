set -euo pipefail
T="$RUNNER_TEMP/mb"; . "$T/project.sh"
# Копия нужна только для снимков: один процессор и без долгой оптимизации
xcodebuild "${box[@]}" -scheme "$scheme" -configuration "$MB_CONFIG" -destination "generic/platform=iOS Simulator" \
  -derivedDataPath "$T/dd" -skipMacroValidation -skipPackagePluginValidation -quiet \
  CODE_SIGNING_ALLOWED=NO COMPILER_INDEX_STORE_ENABLE=NO DEBUG_INFORMATION_FORMAT=dwarf \
  ARCHS=arm64 SWIFT_OPTIMIZATION_LEVEL=-Onone SWIFT_COMPILATION_MODE=singlefile GCC_OPTIMIZATION_LEVEL=0 build || { echo "::error::[MB_XCODE] Xcode не собрал проект"; exit 1; }
app=$(find "$T/dd/Build/Products/$MB_CONFIG-iphonesimulator" -maxdepth 1 -name '*.app' -print | head -n 1)
mkdir -p "$T/sim"; cp -R "$app" "$T/sim/"
