# XcodeGen берём готовым файлом с GitHub и сверяем, Homebrew на этих Mac иногда падает
if ! command -v xcodegen >/dev/null; then
  X="$RUNNER_TEMP/xcodegen"; mkdir -p "$X"
  if curl -fsSL --retry 4 --retry-all-errors --max-time 180 -o "$X/x.zip" https://github.com/yonaskolb/XcodeGen/releases/download/2.49.1/xcodegen.zip && echo "85a9fc411a8d0c1679093b9cd56f6cc4d6b360758eb8a0819cc730e10730f63b  $X/x.zip" | shasum -a 256 -c -; then unzip -qo "$X/x.zip" -d "$X"; export PATH="$X/xcodegen/bin:$PATH"; fi
  command -v xcodegen >/dev/null || HOMEBREW_NO_AUTO_UPDATE=1 brew install xcodegen || true
  command -v xcodegen >/dev/null || { echo "::error::[MB_TOOL] Не установился XcodeGen"; exit 1; }
fi
