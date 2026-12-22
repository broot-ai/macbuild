# Coder Verifure

Бесплатный сервис: собирает iOS-приложения на Mac от GitHub Actions в репозитории самого пользователя, запускает их в iOS Simulator и проверяет IPA.

- `web/`: интерфейс (Next.js, TypeScript, Tailwind), собирается в статические файлы
- `src/worker.js`: сервер (Cloudflare Worker + база D1)
- `src/mcp.js`, `src/agents.js`: MCP-сервер для ИИ-агентов (`/mcp`) и вход для них
- `web/lib/errors.js`: объяснения ошибок сборки, общие для сервера и интерфейса
- `runner/`: то, что выполняется на Mac. После правок запустить `npm run workflow`
- `example/`: сайт и проект Swift, на которых проверяется сборка
- `test/`: проверки с имитацией GitHub: `ui.py` весь путь, `fit.py` размеры экрана, `mcp.mjs` агенты

Публикация: `npx wrangler deploy`. Первый запуск: открыть `/setup` и один раз создать вход через GitHub.
