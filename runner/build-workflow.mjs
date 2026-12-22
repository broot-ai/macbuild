// Собирает один файл macbuild.yml из скриптов этой папки: пользователь видит всё, что запускается.
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url);
const read = f => readFileSync(new URL(f, here), 'utf8').trimEnd();
const pad = (s, n) => s.split('\n').map(l => (l ? ' '.repeat(n) + l : '')).join('\n');
const put = f => `cat > "$T/${f}" <<'MB_EOF'\n${read(f)}\nMB_EOF`;
const files = ['App.swift', 'icon.swift', 'plist.py'].map(put).join('\n');
const yml = `# macbuild:1 Файл создан сервисом MacBuild. Его можно удалить в любой момент.
name: MacBuild
run-name: MacBuild \${{ inputs.build_id }}
on:
  workflow_dispatch:
    inputs:
      build_id: { description: Номер сборки, required: true, type: string }
      mode: { description: repo или url, required: true, type: string, default: repo }
      url: { description: Адрес сайта, required: false, type: string }
      app_name: { description: Название, required: true, type: string, default: App }
      bundle_id: { description: ID приложения, required: true, type: string, default: app.macbuild.demo }
      root: { description: Папка проекта, required: false, type: string, default: "." }
permissions:
  contents: read
jobs:
  build:
    runs-on: macos-latest
    timeout-minutes: 30
    env:
      MB_MODE: \${{ inputs.mode }}
      MB_URL: \${{ inputs.url }}
      MB_NAME: \${{ inputs.app_name }}
      MB_BUNDLE: \${{ inputs.bundle_id }}
      MB_ROOT: \${{ inputs.root }}
    steps:
      - name: Скачиваем код
        uses: actions/checkout@v6
        with: { persist-credentials: false }
      - name: Собираем сайт
        if: inputs.mode == 'repo'
        shell: bash
        run: |
${pad(read('web.sh'), 10)}
      - name: Готовим оболочку
        shell: bash
        run: |
          T="$RUNNER_TEMP/mb"; mkdir -p "$T"
${pad(files, 10)}
      - name: Собираем приложение
        shell: bash
        run: |
${pad(read('app.sh'), 10)}
      - name: Сохраняем IPA
        uses: actions/upload-artifact@v6
        with: { name: macbuild-ipa, path: "\${{ runner.temp }}/mb/out/App.ipa", if-no-files-found: error, retention-days: 7, compression-level: 0 }
      - name: Снимаем экран
        continue-on-error: true
        timeout-minutes: 10
        shell: bash
        run: |
${pad(read('screens.sh'), 10)}
      - name: Сохраняем скриншоты
        if: always()
        uses: actions/upload-artifact@v6
        with: { name: macbuild-screens, path: "\${{ runner.temp }}/mb/screens", if-no-files-found: ignore, retention-days: 7 }
`;
writeFileSync(new URL('../src/macbuild.yml', here), yml);

// Проверка самого сервиса: та же сборка на примере из папки example при изменении скриптов.
import { mkdirSync } from 'node:fs';
mkdirSync(new URL('../.github/workflows/', here), { recursive: true });
const on = yml.indexOf('run-name:'), perm = yml.indexOf('permissions:');
const test = ('# Создан из runner/build-workflow.mjs\nname: Проверка на Mac\non:\n  push:\n    branches: [main]\n    paths: ["runner/**", "example/**", ".github/workflows/test-mac.yml"]\n' + yml.slice(perm))
  .replace('${{ inputs.mode }}', 'repo').replace('${{ inputs.url }}', '""').replace('${{ inputs.app_name }}', 'Проверка')
  .replace('${{ inputs.bundle_id }}', 'app.macbuild.demo').replace('${{ inputs.root }}', 'example').replace("inputs.mode == 'repo'", 'true');
const save = `      - name: Кладём результат в ветку ci-result
        shell: bash
        env: { GH_TOKEN: "\${{ github.token }}" }
        run: |
          T="$RUNNER_TEMP/mb"; R="$RUNNER_TEMP/result"; mkdir -p "$R"
          cp "$T"/screens/* "$T/out/App.ipa" "$R/"
          cd "$R" && git init -qb ci-result && git add . 
          git -c user.name=macbuild -c user.email=macbuild@users.noreply.github.com commit -qm "Результат проверки"
          git push -qf "https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY" ci-result
`;
if (on < 0 || test.includes('inputs.')) throw new Error('Не удалось подготовить проверку');
writeFileSync(new URL('../.github/workflows/test-mac.yml', here), test.replace('contents: read', 'contents: write') + save);
