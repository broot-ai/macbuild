#!/bin/sh
# VibeMac: siboot без засыпания. Вставляется в a-Shell mini:
#   curl -fsSL <адрес этого файла> | sh
# Строки пишет printf: heredoc в a-Shell зависает. Последняя строка запускает.
B="$HOME/Documents/bin"
mkdir -p "$B"
printf '%s\n' \
  '#!/usr/bin/env python3' \
  '# VibeMac: запускает siboot так, чтобы iPhone не усыплял a-Shell, пока открыты Настройки.' \
  '# Сам siboot не меняется: включаем его же тихий звук (siboot/awake.py), который он держит для JIT.' \
  'import os, runpy, sys, time' \
  'BIN = os.path.dirname(os.path.abspath(__file__))' \
  'APP = os.path.join(os.path.dirname(BIN), ".siboot", "app")' \
  'CMD = os.path.join(BIN, "siboot")' \
  'try:' \
  '    os.chmod(os.path.abspath(__file__), 0o755)' \
  '    with open(os.path.join(APP, "current"), encoding="utf-8") as f:' \
  '        build = os.path.join(APP, f.read().strip())' \
  '    if not (os.path.isfile(build) and os.path.isfile(CMD)):' \
  '        raise OSError' \
  'except OSError:' \
  '    print("Сначала установите siboot: команда в шаге 3 на странице VibeMac.")' \
  '    sys.exit(1)' \
  'sys.path.insert(0, build)' \
  'from siboot import awake' \
  'seen, write = [], awake.log' \
  'def note(text):' \
  '    seen.append(text)' \
  '    write(text)' \
  'awake.log = note' \
  'release = awake.hold()' \
  'for _ in range(40):' \
  '    if seen:' \
  '        break' \
  '    time.sleep(0.1)' \
  'if any("audio on" in t for t in seen):' \
  '    print("ГОТОВО: a-Shell не уснет. Окошко больше не нужно.")' \
  'else:' \
  '    print("Не вышло включить защиту от сна: " + " ".join(seen or ["нет ответа"]))' \
  'start = time.time()' \
  'sys.argv = [CMD]' \
  'try:' \
  '    runpy.run_path(CMD, run_name="__main__")' \
  'except SystemExit:' \
  '    pass' \
  'finally:' \
  '    release()' \
  'if time.time() - start < 5:' \
  '    print("Если siboot уже был открыт: закройте a-Shell mini совсем и вставьте команду снова.")' \
  > "$B/siboot-awake"
python3 "$B/siboot-awake"
