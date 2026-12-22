# VibeMac

Бесплатный сервис: собирает iOS-приложения на Mac от GitHub Actions в репозитории самого пользователя, запускает их в iOS Simulator и проверяет IPA.

- `web/`: интерфейс (Next.js, TypeScript, Tailwind), собирается в статические файлы
- `src/worker.js`: сервер (Cloudflare Worker + база D1)
- `web/lib/errors.js`: объяснения ошибок сборки, общие для сервера и интерфейса
- `runner/`: то, что выполняется на Mac. После правок запустить `npm run workflow`
- `example/`: сайт и проект Swift, на которых проверяется сборка
- `test/`: проверка интерфейса с имитацией GitHub

Публикация: `npx wrangler deploy`. Первый запуск: открыть `/setup` и один раз создать вход через GitHub.
