/** Темы раздела «Инструкции». Тексты лежат в app/guide/page.tsx, здесь названия: их берёт и поиск. */
export type Topic = { id: string; title: string; hint: string };
export const GUIDE: [string, Topic[]][] = [
  ['Первый запуск, по порядку', [
    { id: 'start', title: 'Войти через GitHub', hint: 'Создать аккаунт и зайти в Coder Verifure' },
    { id: 'repo', title: 'Создать репозиторий', hint: 'Место на GitHub, где лежит код' },
    { id: 'access', title: 'Открыть доступ к репозиторию', hint: 'Чтобы он появился в списке' },
    { id: 'project', title: 'Создать проект', hint: 'Из пустого репозитория или готового кода' },
    { id: 'build', title: 'Собрать IPA', hint: 'Какую кнопку нажать и сколько ждать' },
    { id: 'ipa', title: 'Скачать и установить IPA', hint: 'Где лежит файл и как поставить на iPhone' },
  ]],
  ['Файлы и код', [
    { id: 'files', title: 'Какие файлы нужны', hint: 'Из чего состоит приложение' },
    { id: 'new', title: 'Создать файл или папку', hint: 'В студии и на GitHub' },
    { id: 'upload', title: 'Загрузить готовый код', hint: 'ZIP или отдельные файлы' },
    { id: 'edit', title: 'Изменить и удалить файл', hint: 'И как не потерять правки' },
    { id: 'ai', title: 'Писать код с ИИ', hint: 'ChatGPT, Claude и другие' },
    { id: 'bot', title: 'Всё делать в Telegram', hint: 'Сборка, IPA и правка кода прямо в чате' },
    { id: 'name', title: 'Название и иконка', hint: 'Что видно на экране «Домой»' },
  ]],
  ['Если что-то не так', [
    { id: 'error', title: 'Сборка не удалась', hint: 'Где смотреть ошибку и как исправить' },
    { id: 'wait', title: 'Сборка долго ждёт', hint: 'Почему нет Mac и что делать' },
    { id: 'back', title: 'Вернуть прошлую версию', hint: 'Когда после правок стало хуже' },
    { id: 'words', title: 'Словарь', hint: 'Репозиторий, коммит, IPA и другие слова' },
  ]],
];
export const TOPICS = GUIDE.flatMap(g => g[1]);
