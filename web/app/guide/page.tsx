'use client';
import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, ChevronRight, Folder, FileCode2, Smartphone } from 'lucide-react';
import { useMe } from '@/lib/me';
import { GUIDE, TOPICS } from '@/lib/guide';
import { Ask, Copy, LinkBtn, Page, Section } from '@/components/ui';

const B = ({ children }: { children: ReactNode }) => <b className="font-semibold">{children}</b>;
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a className="underline underline-offset-2" href={href} target="_blank" rel="noopener">{children}</a>;
const To = ({ t, children }: { t: string; children: ReactNode }) => <Link className="underline underline-offset-2" href={`/guide/?t=${t}`}>{children}</Link>;
const Mono = ({ children }: { children: ReactNode }) => <code className="font-mono text-[.92em] text-lime break-words">{children}</code>;
/** Путь по кнопкам: куда нажать и в каком порядке */
const Way = ({ p }: { p: string[] }) => <span className="flex flex-wrap items-center gap-1.5 mt-2.5">{p.map((x, i) => <span key={x + i} className="inline-flex items-center gap-1.5">{i > 0 && <ChevronRight size={15} aria-hidden className="text-dim" />}<span className="rounded-lg border border-line2 bg-card2 px-2.5 py-1 text-[14px] font-medium">{x}</span></span>)}</span>;
const Steps = ({ children }: { children: ReactNode }) => <ol className="card p-4 pl-10 grid gap-5 list-decimal marker:text-lime marker:font-semibold [&>li]:pl-1 [&>li]:min-w-0">{children}</ol>;
const Note = ({ title, children }: { title: string; children: ReactNode }) => <div className="card bg-card2 p-4 grid gap-1"><p className="font-semibold">{title}</p><div className="text-dim">{children}</div></div>;
const Code = ({ name, text }: { name: string; text: string }) => <div className="grid gap-2 min-w-0 justify-items-start"><p className="font-mono text-[13px] text-dim">{name}</p><pre className="code w-full select-all">{text}</pre><Copy text={text} /></div>;
/** Та самая строка кнопок на GitHub, как она выглядит в телефоне */
const GitRow = () => <span role="img" aria-label="Строка кнопок GitHub: main, зелёная Code и три точки справа от неё" className="flex items-center gap-2 mt-3 rounded-xl border border-line bg-bg2 p-3 max-w-[340px] text-[13px] font-semibold"><span className="rounded-md border border-line2 px-2.5 py-1.5">main ▾</span><span className="ml-auto rounded-md bg-[#238636] text-white px-3 py-1.5">Code ▾</span><span className="rounded-md border border-line2 px-2.5 py-1.5 ring-2 ring-lime ring-offset-2 ring-offset-bg2">•••</span></span>;
const Tree = () => <div className="card p-4 grid gap-2.5">{([[0, 'project.yml', 'Паспорт проекта: название, версия, какие папки собирать'], [0, 'App', 'Папка с кодом', 1], [1, 'MainApp.swift', 'Точка входа, с неё приложение начинается'], [1, 'ContentView.swift', 'Первый экран. Начните менять с него'], [0, '.gitignore', 'Список того, что на GitHub хранить не нужно']] as [number, string, string, number?][]).map(([d, n, t, f]) => <div key={n} className="flex gap-2.5" style={{ paddingLeft: d * 22 }}>{f ? <Folder size={18} aria-hidden className="text-lime shrink-0 mt-0.5" /> : <FileCode2 size={18} aria-hidden className="text-dim shrink-0 mt-0.5" />}<div className="min-w-0"><p className="font-mono text-[14px]">{n}</p><p className="text-dim text-[14px]">{t}</p></div></div>)}</div>;

const VIEW = `import SwiftUI

struct SettingsView: View {
    var body: some View {
        Text("Настройки")
    }
}
`;

function Body({ id }: { id: string }) {
  const me = useMe(), access = me?.install ?? '/login';
  switch (id) {
    case 'start': return <><Steps>
        <li>Нет аккаунта GitHub? <Out href="https://github.com/signup">Создайте его</Out>. Это бесплатно: нужны почта, пароль и имя латиницей.</li>
        <li>Откройте Coder Verifure и нажмите <B>«Войти через GitHub»</B>.</li>
        <li>GitHub покажет страницу с разрешением. Нажмите зелёную кнопку <B>Authorize</B>.</li>
        <li>Вы вернётесь обратно и увидите раздел «Проекты». Готово.</li></Steps>
      <Note title="Пароль мы не видим">Вход идёт на странице самого GitHub. Если пароль просят в другом месте или в переписке, это обман.</Note></>;
    case 'repo': return <><p>Репозиторий это папка вашего проекта на GitHub. Одно приложение, один репозиторий.</p><Steps>
        <li>Откройте <Out href="https://github.com/new">страницу создания</Out>. Или нажмите на GitHub плюс вверху и выберите New repository.</li>
        <li>В поле <B>Repository name</B> впишите имя латиницей без пробелов, например <Mono>my-app</Mono>.</li>
        <li>В <B>Choose visibility</B> выберите, кто видит код:<ul className="list-disc pl-5 mt-1.5 grid gap-1 text-dim"><li><B>Public</B>: код видят все, минуты Mac бесплатны.</li><li><B>Private</B>: код видите только вы, но тратится месячный лимит GitHub.</li></ul></li>
        <li>Остальное не трогайте. Нажмите зелёную кнопку <B>Create repository</B>.</li>
        <li>Откроется почти пустая страница. Так и должно быть: файлы добавим дальше.</li></Steps>
      <Note title="Не кладите в код пароли и ключи">В открытом репозитории их увидит любой. Удалить их потом сложно: они остаются в истории.</Note></>;
    case 'access': return <><p>Coder Verifure видит только те репозитории, которые вы сами ему открыли. Новый репозиторий тоже нужно открыть.</p><Steps>
        <li>Перейдите на страницу доступа.<span className="block mt-2.5"><LinkBtn href={access} kind="main">Открыть доступ на GitHub</LinkBtn></span></li>
        <li>Если GitHub спросит, где установить, выберите свой аккаунт.</li>
        <li>Выберите <B>Only select repositories</B>, нажмите <B>Select repositories</B> и отметьте нужный.</li>
        <li>Нажмите <B>Install</B>. Если доступ уже был, кнопка называется <B>Save</B>.</li>
        <li>Вернитесь в «Проекты» и нажмите «Новый проект»: репозиторий будет в списке.</li></Steps>
      <Note title="Репозитория всё равно нет в списке?">Обновите страницу. Проверьте, что вошли в тот же аккаунт GitHub и что репозиторий не в архиве.</Note></>;
    case 'project': return <><Steps>
        <li>Откройте «Проекты» и нажмите «Новый проект».<Way p={['Проекты', 'Новый проект']} /></li>
        <li>Выберите репозиторий. Мы сами посмотрим, что внутри.</li>
        <li><B>Репозиторий пустой?</B> Напишите название и нажмите «Создать приложение». Мы добавим рабочее приложение с одним экраном.</li>
        <li><B>Код уже есть?</B> Проверьте поле «Что собираем» и нажмите «Открыть в студии».</li></Steps>
      <Section title="Что собираем"><div className="card rows"><p className="p-4"><B>Приложение на Swift</B><span className="block text-dim">В репозитории есть .xcodeproj или project.yml.</span></p><p className="p-4"><B>Сайт из репозитория</B><span className="block text-dim">Есть index.html или package.json. Сайт станет приложением.</span></p><p className="p-4"><B>Сайт по адресу</B><span className="block text-dim">Сайт уже работает в интернете. Приложение будет открывать его.</span></p></div></Section>
      <Note title="Flutter пока не собираем">Проекты с файлом pubspec.yaml не подойдут.</Note></>;
    case 'build': return <><p>IPA это файл приложения для iPhone. Руками его не создают: его собирает Mac из вашего кода.</p><Steps>
        <li>Откройте проект и нажмите <B>«Запустить»</B> справа вверху.<Way p={['Проекты', 'ваш проект', 'Запустить']} /></li>
        <li>Нужен только файл, без снимков экрана? Так быстрее. Включите это до запуска.<Way p={['iPhone', 'кнопка iPhone', 'Только IPA', 'Запустить с ними']} /></li>
        <li>Подождите. Сначала GitHub ищет свободный Mac, обычно 5–10 минут. Потом идёт сборка, её время зависит от размера проекта.</li>
        <li>Когда сборка дойдёт до IPA, появится кнопка <B>«Установить на iPhone»</B>. Снимки экрана могут доделываться дальше.</li></Steps>
      <Note title="В репозитории появится новый файл">Это <Mono>.github/workflows/vibemac.yml</Mono>. В нём команды для Mac. Не удаляйте его и не меняйте.</Note></>;
    case 'ipa': return <><Steps>
        <li>Откройте «Запуски» и нажмите на сборку с зелёной галочкой.<Way p={['Запуски', 'сборка', 'Скачать IPA']} /></li>
        <li>Подтвердите загрузку в Safari. Файл попадёт в приложение «Файлы», папка «Загрузки».</li>
        <li>Дальше файл нужно подписать вашим Apple ID и поставить. Просто нажать на него в «Файлах» не получится.<span className="block mt-2.5"><LinkBtn href="/install/" kind="main" icon={Smartphone}>Как установить на iPhone</LinkBtn></span></li></Steps>
      <Section title="Где ещё лежит IPA"><div className="card rows"><div className="p-4"><B>В Coder Verifure</B><Way p={['Меню', 'Файлы', 'IPA']} /></div><div className="p-4"><B>На GitHub</B><Way p={['репозиторий', 'Actions', 'сборка', 'Artifacts']} /><span className="block text-dim mt-2">Там IPA лежит внутри ZIP.</span></div></div></Section>
      <Note title="Файл хранится 14 дней">Потом GitHub его удалит. Код останется, IPA можно собрать заново.</Note></>;
    case 'files': return <><p>Если вы начали с пустого репозитория, все эти файлы мы уже создали.</p><Tree />
      <Section title="Если код уже есть"><div className="grid gap-3"><p>Для приложения на Swift нужен <Mono>project.yml</Mono> или папка <Mono>.xcodeproj</Mono>. Без них Mac не поймёт, что собирать.</p><p>Для сайта нужен <Mono>index.html</Mono> или <Mono>package.json</Mono>.</p><p>Проект лежит не в корне, а в папке? Укажите её в настройках.<Way p={['Проекты', 'три точки', 'Настройки проекта', 'Папка проекта']} /></p></div></Section></>;
    case 'new': return <><Section title="В студии"><Steps>
        <li>Откройте проект и внизу нажмите <B>«Код»</B>.</li>
        <li>Нажмите на строку с именем файла вверху: откроется список файлов.</li>
        <li>Нажмите <B>«Новый файл»</B> и напишите путь, например <Mono>App/SettingsView.swift</Mono>.</li>
        <li>Впишите код и нажмите <B>дискету с числом</B> вверху, слева от «Запустить»: так файл сохранится на GitHub.</li></Steps></Section>
      <Code name="App/SettingsView.swift" text={VIEW} />
      <Section title="На GitHub"><Steps>
        <li>Откройте репозиторий в Safari. Нажмите <B>три точки</B> справа от зелёной кнопки Code. На компьютере вместо них кнопка Add file.<GitRow /></li>
        <li>Выберите <B>Create new file</B>.</li>
        <li>Впишите имя вместе с расширением, вставьте код.</li>
        <li>Нажмите <B>Commit changes…</B>, оставьте «Commit directly to the main branch» и ещё раз <B>Commit changes</B>.</li></Steps></Section>
      <Note title="Как создать папку">Отдельно папка не создаётся. Напишите её в имени файла через косую черту: <Mono>App/Views/Home.swift</Mono>. Папки появятся сами.</Note></>;
    case 'upload': return <><Section title="ZIP: самый простой путь"><Steps>
        <li>Откройте проект и внизу нажмите <B>«Код»</B>.</li>
        <li>Нажмите на строку с именем файла вверху, затем <B>«Загрузить ZIP»</B>.</li>
        <li>Выберите архив. Покажем, сколько файлов добавится и что заменим.</li>
        <li>Нажмите «Загрузить в проект». Файлы сами встанут в свои папки.</li></Steps>
        <p className="text-dim">Репозиторий ещё пустой? Нажмите «Новый проект», выберите его и пункт «У меня есть ZIP».</p></Section>
      <Section title="Отдельные файлы через GitHub"><Steps>
        <li>Откройте репозиторий в Safari и зайдите в папку, куда нужны файлы.</li>
        <li>Нажмите <B>три точки</B> справа от кнопки Code. На компьютере это кнопка Add file.<GitRow /></li>
        <li>Выберите <B>Upload files</B>, затем <B>choose your files</B> и отметьте файлы.</li>
        <li>Дождитесь загрузки и нажмите <B>Commit changes</B>.</li></Steps></Section>
      <Section title="Важные ограничения"><ul className="card p-4 pl-8 grid gap-2 list-disc marker:text-dim"><li>ZIP: до 1500 файлов, каждый до 20 МБ, всего до 80 МБ.</li><li>Папки <Mono>node_modules</Mono>, <Mono>Pods</Mono> и <Mono>DerivedData</Mono> пропустим: Mac создаст их сам.</li><li>Файлы с ключами вроде <Mono>.env</Mono> и <Mono>.p12</Mono> не загрузим: на GitHub их хранить опасно.</li><li>Через GitHub: до 100 файлов за раз, каждый до 25 МБ. ZIP там не распакуется.</li></ul></Section>
    </>;
    case 'edit': return <><Section title="Изменить"><Steps>
        <li>Откройте проект, нажмите «Код» и выберите файл.<Way p={['ваш проект', 'Код', 'строка с файлом']} /></li>
        <li>Меняйте текст. Рядом с именем появится «не сохранено».</li>
        <li>Нажмите дискету с числом вверху: правки уйдут на GitHub. Кнопка «Запустить» тоже сначала сохраняет.</li></Steps></Section>
      <Section title="Удалить или переименовать"><Steps>
        <li>Откройте файл в студии, затем снова нажмите на строку с его именем: внизу списка появятся «Переименовать» и «Удалить».</li>
        <li>Подтвердите и нажмите дискету с числом вверху. Только тогда файл исчезнет с GitHub.</li></Steps></Section>
      <Note title="Закрыли страницу и не сохранили?">Правки остаются в этом браузере. Откройте проект снова, и они будут на месте.</Note></>;
    case 'ai': return <><Section title="Через копирование: подходит любой ИИ"><Steps>
        <li>Откройте проект и внизу нажмите <B>«ИИ»</B>.</li>
        <li>Напишите, что нужно: «добавь экран настроек». Нажмите «Скопировать задачу».</li>
        <li>Вставьте её в ChatGPT, Claude или другой ИИ. Скопируйте ответ целиком.</li>
        <li>Вернитесь и нажмите «Вставить из буфера». Проверьте изменения и нажмите «Вставить в проект».</li>
        <li>Нажмите «Запустить», чтобы проверить результат.</li></Steps></Section>
      <Section title="Через агента: копировать не нужно"><p>Агент сам меняет код, запускает сборку и смотрит на снимки экрана.</p><div><LinkBtn href="/agents/">Подключить агента</LinkBtn></div></Section></>;
    case 'live': return <><p>Mac запускает ваше приложение на виртуальном iPhone и передаёт его экран сюда. Вы нажимаете, листаете и печатаете, как на настоящем телефоне.</p><Section title="Как включить"><Steps>
        <li>Откройте проект и под экраном нажмите <B>«Живой iPhone»</B>. В боте эта кнопка есть в карточке проекта.</li>
        <li>Подождите 5–12 минут: Mac собирает приложение и включает iPhone. Бот напишет, когда всё готово.</li>
        <li>Нажимайте на экран. Кнопка «Текст» вставляет текст, «Ещё» меняет тему, место и открывает ссылки.</li></Steps></Section>
      <Section title="Что важно знать"><ul className="list-disc pl-5 grid gap-2 marker:text-dim"><li>Один показ длится до 15 минут, в сутки можно 8 показов.</li><li>Если 2 минуты никто не смотрит, Mac выключается.</li><li>Камеры, уведомлений с сервера и покупок App Store на виртуальном iPhone нет.</li><li>IPA при показе не создаётся. Для него нажмите «Запустить».</li></ul></Section></>;
    case 'bot': return <><Section title="Собрать приложение"><Steps>
        <li>Откройте бота. Ссылка есть в <Link className="underline text-ink" href="/settings/">настройках</Link>.</li>
        <li>Отправьте /menu и выберите проект.</li>
        <li>Нажмите «Собрать». Появится карточка с ходом сборки, а потом придёт IPA файлом.</li></Steps></Section>
      <Section title="Поправить код"><Steps>
        <li>После ошибки нажмите «Задача для ИИ». Придёт файл, отправьте его в ChatGPT или Claude.</li>
        <li>Ответ ИИ пришлите боту. Длинный сохраните в файл .txt, иначе Telegram разрежет его на части.</li>
        <li>Бот покажет, что изменится. Сохранит он только после вашего нажатия.</li></Steps></Section>
      <Section title="Прислать свой код"><p>Отправьте боту ZIP до 12 МБ или отдельный файл и выберите проект. Большие архивы загружайте в студии.</p></Section></>;
    case 'name': return <><Section title="Название под иконкой"><Steps>
        <li>Откройте в студии файл <Mono>project.yml</Mono>.</li>
        <li>Найдите строку <Mono>INFOPLIST_KEY_CFBundleDisplayName</Mono> и поменяйте текст в кавычках.</li>
        <li>Сохраните и соберите заново.</li></Steps></Section>
      <Section title="Иконка"><Steps>
        <li>Сделайте набор из одной картинки, лучше квадрат 1024×1024.<span className="block mt-2.5"><LinkBtn href="/toolkit/?tool=icon">Сделать иконку</LinkBtn></span></li>
        <li>Распакуйте скачанный ZIP. Нужны два файла из папки AppIcon.appiconset: <Mono>icon-1024.png</Mono> и <Mono>Contents.json</Mono>.</li>
        <li>Положите их в репозиторий в папку <Mono>App/Assets.xcassets/AppIcon.appiconset</Mono>. Папки ещё нет? Сначала создайте там файл <Mono>Contents.json</Mono> и вставьте в него текст из скачанного. Потом зайдите в эту папку и загрузите картинку. Подробно: <To t="new">создать файл</To> и <To t="upload">загрузить</To>.</li>
        <li>В <Mono>project.yml</Mono> добавьте строку под <Mono>settings:</Mono> с таким же отступом, как у соседних.</li></Steps></Section>
      <Code name="project.yml" text={'      ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon'} />
      <Note title="Bundle ID не меняйте без причины">Это имя приложения для Apple. С новым Bundle ID iPhone поставит второе приложение рядом, без старых данных.</Note></>;
    case 'error': return <><Steps>
        <li>Откройте проект и нажмите внизу <B>«Ошибки»</B>. Там причина простыми словами, файл и строка.</li>
        <li>Нажмите «Исправить с ИИ», затем «Скопировать задачу»: ошибка и нужные файлы уже внутри.</li>
        <li>Вставьте ответ ИИ обратно и запустите снова. Подробно: <To t="ai">писать код с ИИ</To>.</li>
        <li>Нужен полный журнал? Откройте сборку и нажмите на красный шаг.<Way p={['Запуски', 'сборка', 'красный шаг']} /></li></Steps>
      <Section title="Частые причины"><div className="card rows">{[['Проект Xcode не найден', 'Нет project.yml или .xcodeproj, либо неверно указана папка проекта.'], ['Код использует то, чего нет', 'Опечатка в имени, или новый файл не попал в проект Xcode.'], ['Код ссылается на файл, которого нет', 'Файл не загрузили, или в имени другие большие и маленькие буквы. Button и button для Mac разные.'], ['Закончились бесплатные минуты', 'Сделайте репозиторий открытым или подождите нового месяца.']].map(([t, d]) => <p key={t} className="p-4"><B>{t}</B><span className="block text-dim">{d}</span></p>)}</div></Section></>;
    case 'wait': return <><p>Mac даёт GitHub, и бесплатных на всех не хватает. Пока Mac не выдали, сборка стоит в очереди.</p><ul className="card p-4 pl-8 grid gap-2.5 list-disc marker:text-dim">
        <li>Обычно ждать 5–10 минут, в часы пик дольше.</li>
        <li>Если за 15 минут Mac не нашёлся, GitHub снимает сборку. Мы поставим её в очередь ещё раз, до двух раз. Для этого оставьте страницу открытой или включите сообщения в Telegram в <Link className="underline text-ink" href="/settings/">настройках</Link>.</li>
        <li>Когда Mac уже работает, страницу можно закрыть.</li>
        <li>Не нажимайте «Запустить» много раз: у проекта всё равно идёт одна сборка.</li>
        <li>Проверьте, нет ли сбоя у GitHub, на <Out href="https://www.githubstatus.com">странице состояния</Out>, строка Actions.</li></ul></>;
    case 'back': return <><Steps>
        <li>Откройте проект и нажмите внизу <B>«Версии»</B>.</li>
        <li>Найдите версию, где всё работало. У каждой видно время и что менялось.</li>
        <li>Нажмите «Вернуть» и подтвердите.</li>
        <li>Соберите приложение заново.</li></Steps>
      <Note title="Ничего не пропадёт">Текущая версия останется в списке, к ней тоже можно вернуться. Пропадут только правки, которые вы не сохранили.</Note></>;
    default: return <dl className="card rows">{[['Репозиторий', 'Папка вашего проекта на GitHub вместе с историей изменений.'], ['Коммит (commit)', 'Одно сохранение в репозитории. К любому можно вернуться.'], ['Ветка (branch)', 'Отдельная копия кода. Главная обычно называется main, её мы и собираем.'], ['IPA', 'Файл приложения для iPhone, как APK на Android.'], ['Подпись', 'Отметка вашим Apple ID. Без неё iPhone приложение не запустит. С бесплатным Apple ID работает 7 дней.'], ['Bundle ID', 'Уникальное имя приложения для Apple, например com.ivan.shop.'], ['Actions', 'Раздел GitHub, где работают Mac и видны все сборки.'], ['Artifacts', 'Готовые файлы сборки на GitHub, среди них IPA.'], ['Swift и SwiftUI', 'Язык Apple и набор для создания экранов приложения.'], ['project.yml', 'Короткое описание проекта. Из него Mac сам делает проект Xcode.'], ['Xcode', 'Программа Apple для сборки приложений. Работает только на Mac, поэтому Mac и нужен.'], ['MCP', 'Способ подключить ИИ-агента, чтобы он сам работал с вашим проектом.']].map(([t, d]) => <div key={t} className="p-4"><dt className="font-semibold">{t}</dt><dd className="text-dim">{d}</dd></div>)}</dl>;
  }
}
const row = 'flex items-center gap-3.5 p-4 hover:bg-card2/60 transition-colors';
function One({ id }: { id: string }) {
  const at = TOPICS.findIndex(t => t.id === id), t = TOPICS[at], next = TOPICS[at + 1];
  useEffect(() => { window.scrollTo(0, 0); }, [id]);
  return <div className="enter grid gap-6 min-w-0 max-w-[720px] [&>*]:min-w-0"><header className="grid gap-2"><Link href="/guide/" className="inline-flex items-center gap-1.5 text-dim hover:text-ink font-medium min-h-11 justify-self-start"><ArrowLeft size={18} />Все инструкции</Link><h1 className="break-words">{t.title}</h1></header>
    <Body id={id} />
    {next && <Link href={`/guide/?t=${next.id}`} className="card p-4 flex items-center gap-3 hover:bg-card2 transition-colors"><span className="min-w-0"><span className="block text-dim text-[14px]">Дальше</span><span className="block font-semibold text-[17px]">{next.title}</span></span><ArrowRight size={20} aria-hidden className="ml-auto text-lime shrink-0" /></Link>}
    <div className="grid gap-3 justify-items-start"><p className="text-dim">Не получилось? Пришлите скриншот, поможем.</p><Ask /></div></div>;
}
export default function Guide() {
  const id = useSearchParams().get('t');
  if (id && TOPICS.some(t => t.id === id)) return <One key={id} id={id} />;
  return <Page title="Инструкции" text="Куда нажимать, чтобы из пустого места получить приложение на своём iPhone.">
    {GUIDE.map(([g, list], k) => <Section key={g} title={g}><ol className="card rows overflow-hidden">{list.map((t, i) => <li key={t.id}><Link href={`/guide/?t=${t.id}`} className={row}>{k === 0 && <span className="size-8 shrink-0 rounded-full border border-line2 grid place-items-center text-[14px] font-semibold text-lime">{i + 1}</span>}<span className="min-w-0 flex-1"><span className="block font-semibold text-[16.5px]">{t.title}</span><span className="block text-dim text-[14.5px]">{t.hint}</span></span><ChevronRight size={18} aria-hidden className="text-line2 shrink-0" /></Link></li>)}</ol></Section>)}
    <Section title="Не нашли ответ?"><div className="card p-4 grid gap-3 justify-items-start"><p>Напишите в Telegram, можно сразу со скриншотом.</p><Ask /></div></Section></Page>;
}
