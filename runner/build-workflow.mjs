// Собирает один файл vibemac.yml из скриптов этой папки: пользователь видит всё, что запускается.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const here = new URL('.', import.meta.url);
const text = f => readFileSync(new URL(f, here), 'utf8').trimEnd();
const read = f => text(f).replace('#XCODEGEN', () => pad(text('xcodegen.sh'), 2));
const pad = (s, n) => s.split('\n').map(l => (l ? ' '.repeat(n) + l : '')).join('\n');
const put = f => `cat > "$T/${f}" <<'MB_EOF'\n${read(f)}\nMB_EOF`;
const files = ['App.swift', 'icon.swift', 'plist.py'].map(put).join('\n');
const head = `# vibemac:4 Файл создан сервисом VibeMac. Его можно удалить в любой момент.
name: VibeMac
run-name: VibeMac \${{ inputs.build_id }}
on:
  workflow_dispatch:
    inputs:
      build_id: { description: Номер сборки, required: true, type: string }
      mode: { description: "xcode, repo или url", required: true, type: string, default: xcode }
      url: { description: Адрес сайта, required: false, type: string }
      app_name: { description: Название, required: true, type: string, default: App }
      bundle_id: { description: ID приложения, required: true, type: string, default: app.vibemac.demo }
      root: { description: Папка проекта, required: false, type: string, default: "." }
      scheme: { description: Схема Xcode, required: false, type: string }
      configuration: { description: Debug или Release, required: false, type: string, default: Release }
      sim: { description: Настройки симулятора в JSON, required: false, type: string, default: "{}" }
      flow: { description: Сценарий проверки в JSON, required: false, type: string, default: "[]" }
permissions:
  contents: read
  id-token: write # живой iPhone доказывает сервису, что это ваш запуск
`;
// Режим «Только IPA» пропускает всё, что нужно лишь для снимков экрана
const FULL = `!contains(env.MB_SIM, '"fast":true')`;
const LIVE = `contains(env.MB_SIM, '"live":')`;
const job = (id, v, extra = '') => `  ${id}:
    runs-on: macos-latest
    timeout-minutes: 60
    env:
      MB_MODE: ${v.mode}
      MB_URL: ${v.url}
      MB_NAME: ${v.app_name}
      MB_BUNDLE: ${v.bundle_id}
      MB_ROOT: ${v.root}
      MB_SCHEME: ${v.scheme}
      MB_CONFIG: ${v.configuration}
      MB_SIM: ${v.sim}
      MB_FLOW: ${v.flow}
    steps:
      - name: Скачиваем код
        uses: actions/checkout@v6
        with: { persist-credentials: false }
      - name: Собираем проект Xcode
        if: env.MB_MODE == 'xcode'
        shell: bash
        run: |
${pad(read('xcode.sh'), 10)}
      - name: Собираем сайт
        if: env.MB_MODE == 'repo'
        shell: bash
        run: |
${pad(read('web.sh'), 10)}
      - name: Собираем приложение из сайта
        if: env.MB_MODE != 'xcode'
        shell: bash
        run: |
          T="$RUNNER_TEMP/mb"; mkdir -p "$T"
${pad(files, 10)}
${pad(read('app.sh'), 10)}
      - name: Сохраняем IPA
        if: \${{ !${LIVE} }}
        uses: actions/upload-artifact@v6
        with: { name: "vibemac-ipa${v.suffix || ''}", path: "\${{ runner.temp }}/mb/out/App.ipa", if-no-files-found: error, retention-days: 14, compression-level: 0 }
      - name: Готовим копию для снимков
        if: \${{ ${FULL} && env.MB_MODE == 'xcode' }}
        continue-on-error: \${{ !${LIVE} }}
        timeout-minutes: 25
        shell: bash
        run: |
${pad(read('sim.sh'), 10)}
      - name: Включаем iPhone
        if: \${{ ${FULL} }}
        continue-on-error: true
        timeout-minutes: 10
        shell: bash
        run: |
${pad(read('boot.sh'), 10)}
      - name: Живой iPhone
        if: \${{ ${LIVE} }}
        timeout-minutes: 25
        shell: bash
        env: { LIVE_BUILD: "\${{ inputs.build_id }}" }
        run: |
${pad(put('live.mjs').replace('"$T/', '"$RUNNER_TEMP/mb/'), 10)}
${pad(read('live.sh'), 10)}
      - name: Запускаем на iPhone
        if: \${{ ${FULL} && !${LIVE} }}
        continue-on-error: true
        timeout-minutes: 15
        shell: bash
        run: |
${pad(put('Flow.swift').replace('"$T/', '"$RUNNER_TEMP/mb/'), 10)}
${pad(read('screens.sh'), 10)}
      - name: Сохраняем скриншоты
        if: \${{ always() && !${LIVE} }}
        uses: actions/upload-artifact@v6
        with: { name: "vibemac-screens${v.suffix || ''}", path: "\${{ runner.temp }}/mb/screens", if-no-files-found: ignore, retention-days: 14 }
      - name: Сохраняем превью
        if: \${{ always() && !${LIVE} }}
        uses: actions/upload-artifact@v6
        with: { name: "vibemac-preview${v.suffix || ''}", path: "\${{ runner.temp }}/mb/preview", if-no-files-found: ignore, retention-days: 14, compression-level: 0 }
${extra}`;
const names = ['mode', 'url', 'app_name', 'bundle_id', 'root', 'scheme', 'configuration', 'sim', 'flow'];
writeFileSync(new URL('../src/vibemac.yml', here), head + 'jobs:\n' + job('build', Object.fromEntries(names.map(n => [n, `\${{ inputs.${n} }}`]))));

// Проверка самого сервиса: сборка двух примеров из папки example.
const save = `      - name: Кладём результат в отдельную ветку
        shell: bash
        env: { GH_TOKEN: "\${{ github.token }}" }
        run: |
          T="$RUNNER_TEMP/mb"; R="$RUNNER_TEMP/result"; mkdir -p "$R"
          cp -R "$T"/screens/* "$T/preview" "$T/out/App.ipa" "$R/"
          cd "$R" && git init -qb "ci-$MB_MODE" && git add .
          git -c user.name=vibemac -c user.email=vibemac@users.noreply.github.com commit -qm "Результат проверки"
          git push -qf "https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY" "ci-$MB_MODE"
`;
const base = { url: '""', bundle_id: 'app.vibemac.demo', scheme: '""', configuration: 'Release', flow: "'[]'" };
mkdirSync(new URL('../.github/workflows/', here), { recursive: true });
writeFileSync(new URL('../.github/workflows/test-mac.yml', here), `# Создан из runner/build-workflow.mjs
name: Проверка на Mac
on:
  push:
    branches: [main, "try-*"]
    paths: ["runner/**", "example/**", ".github/workflows/test-mac.yml"]
concurrency: { group: test-mac, cancel-in-progress: true }
permissions:
  contents: write
jobs:
` + job('site', { ...base, mode: 'repo', app_name: 'Проверка', root: 'example/site', sim: `'{"dark":true,"time":"10:20"}'`, suffix: '-site' }, save)
  + job('swift', { ...base, mode: 'xcode', app_name: 'Demo', root: 'example/swift', sim: `'{}'`, flow: `'[{"tap":"Нажми меня"},{"tap":"Нажми меня"},{"see":"2"},{"shot":true},{"tap":"Такой кнопки нет"}]'`, suffix: '-swift' }, save));
