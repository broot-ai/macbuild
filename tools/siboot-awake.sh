#!/bin/sh
# VibeMac: siboot без засыпания. Вставляется в a-Shell mini: curl -fsSL <адрес этого файла> | sh
# Строки пишет printf: heredoc в a-Shell зависает. Последняя строка запускает.
B="$HOME/Documents/bin"
mkdir -p "$B"
printf '%s\n' \
  '#!/usr/bin/env python3' \
  '# VibeMac: siboot, который не засыпает и сразу виден в Настройках. Сам siboot не меняется.' \
  '# 1. Тихий звук самого siboot (awake.py) держит a-Shell, пока открыты Настройки.' \
  '# 2. Сигнал идёт каждую секунду всё время, а не только первые 30 секунд: iPhone' \
  '#    принимает его лишь в первые 2 секунды после открытия Режима разработчика.' \
  '# siboot-awake log печатает только строки о связке, без почты и паролей.' \
  'import os, sys, time' \
  'BIN = os.path.dirname(os.path.abspath(__file__))' \
  'HOME = os.path.join(os.path.dirname(BIN), ".siboot")' \
  'if sys.argv[1:] == ["log"]:' \
  '    try:' \
  '        with open(os.path.join(HOME, "siboot.log"), encoding="utf-8", errors="replace") as f:' \
  '            lines = [l.rstrip() for l in f if " pair: " in l or " awake: " in l]' \
  '    except OSError:' \
  '        lines = []' \
  '    print("\n".join(lines[-25:]) or "Записей о связке нет.")' \
  '    sys.exit(0)' \
  'try:' \
  '    os.chmod(os.path.abspath(__file__), 0o755)' \
  '    with open(os.path.join(HOME, "app", "current"), encoding="utf-8") as f:' \
  '        build = os.path.join(HOME, "app", f.read().strip())' \
  '    if not os.path.isfile(build):' \
  '        raise OSError' \
  'except OSError:' \
  '    print("Сначала установите siboot: команда в шаге 3 на странице VibeMac.")' \
  '    sys.exit(1)' \
  'for name in [m for m in sys.modules if m == "siboot" or m.startswith("siboot.")]:' \
  '    del sys.modules[name]' \
  'sys.path.insert(0, build)' \
  'from siboot import awake, main' \
  'from siboot.pairing import announcer' \
  'announcer.FAST_FOR = 86400.0' \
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
  '    print("ГОТОВО 2: a-Shell не уснет, сигнал идет каждую секунду.")' \
  'else:' \
  '    print("Не вышло включить защиту от сна: " + " ".join(seen or ["нет ответа"]))' \
  'start = time.time()' \
  'try:' \
  '    if main.main([]) == main.UPDATED:' \
  '        print("siboot обновился. Наберите siboot-awake еще раз.")' \
  'finally:' \
  '    release()' \
  'if time.time() - start < 5:' \
  '    print("Если siboot уже был открыт: закройте a-Shell mini совсем и вставьте команду снова.")' \
  > "$B/siboot-awake"
python3 "$B/siboot-awake"
