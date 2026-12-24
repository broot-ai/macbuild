import SwiftUI

// Инструкции внутри приложения: открываются без интернета. Кнопки названы так же, как на экранах

struct Topic: Identifiable {
    enum Bit { case text(String), steps([String]), way([String]), note(String, String), code(String, String), head(String), facts([(String, String)]), go(String, Route), link(String, String), access }
    let id, title, hint, icon: String; let body: [Bit]
    static let groups: [(String, [Topic])] = [
        ("Первое приложение", [
            Topic(id: "repo", title: "Создать репозиторий", hint: "Место на GitHub, где лежит код", icon: "folder.badge.plus", body: [
                .text("Репозиторий это папка вашего проекта на GitHub. Одно приложение, один репозиторий."),
                .steps(["Откройте страницу создания кнопкой ниже.", "В поле **Repository name** впишите имя латиницей без пробелов, например my-app.", "Выберите, кто видит код. **Public**: код видят все, сборка бесплатна. **Private**: код видите только вы, но сборка тратит месячный лимит GitHub.", "Остальное не трогайте и нажмите зелёную кнопку **Create repository**."]),
                .link("Создать на GitHub", "https://github.com/new"), .text("Откроется почти пустая страница. Так и должно быть: файлы добавим дальше."),
                .note("Не кладите в код пароли и ключи", "В открытом репозитории их увидит любой. Удалить их потом сложно: они остаются в истории.")]),
            Topic(id: "access", title: "Открыть доступ", hint: "Чтобы репозиторий появился в списке", icon: "key", body: [
                .text("Coder Verifure видит только те репозитории, которые вы сами ему открыли. Новый тоже нужно открыть."), .access,
                .steps(["Если GitHub спросит, где установить, выберите свой аккаунт.", "Выберите **Only select repositories**, нажмите **Select repositories** и отметьте нужный.", "Нажмите **Install** или **Save**.", "Вернитесь сюда и нажмите «Новое приложение»: репозиторий будет в списке."]),
                .note("Репозитория всё равно нет?", "Проверьте, что вошли в тот же аккаунт GitHub и что репозиторий не в архиве.")]),
            Topic(id: "project", title: "Создать приложение", hint: "Из пустого репозитория или готового кода", icon: "plus.app", body: [
                .way(["Приложения", "Новое приложение"]), .steps(["Выберите репозиторий. Мы сами посмотрим, что внутри.", "**Он пустой?** Напишите название и нажмите «Создать чистое приложение» или загрузите свой код из ZIP.", "**Код уже есть?** Проверьте, что нашли, и нажмите «Создать проект»."]),
                .head("Что можно собрать"), .facts([("Приложение на Swift", "В репозитории есть .xcodeproj или project.yml."), ("Сайт из репозитория", "Есть index.html или package.json. Сайт станет приложением."), ("Сайт по адресу", "Сайт уже работает в интернете. Приложение будет открывать его.")]), .note("Flutter пока не собираем", "Проекты с файлом pubspec.yaml не подойдут.")]),
            Topic(id: "build", title: "Собрать IPA", hint: "Какую кнопку нажать и сколько ждать", icon: "hammer", body: [
                .text("IPA это файл приложения для iPhone. Его собирает Mac из вашего кода."), .steps(["Откройте приложение и нажмите **«Собрать»**.", "Снимки экрана не нужны? Так быстрее: три точки вверху, «Собрать только IPA».", "Подождите. Сначала ищем свободный Mac, обычно 5–10 минут. Потом идёт сборка, её время зависит от проекта.", "Когда IPA готов, придёт уведомление, а на странице появится **«Установить»**."]),
                .note("В репозитории появится новый файл", "Это .github/workflows/vibemac.yml. В нём команды для Mac. Не удаляйте его и не меняйте.")]),
            Topic(id: "ipa", title: "Установить на iPhone", hint: "Прямо отсюда, без компьютера", icon: "square.and.arrow.down", body: [
                .steps(["Откройте приложение и нажмите **«Установить»**.", "В первый раз приложение само проведёт по шагам: Loopback, связка с iPhone и Apple ID.", "Дождитесь слова «Готово»."]), .go("Подробно, со всеми ошибками", .help), .text("Файл хранится 14 дней. Потом IPA можно собрать заново, код останется."),
                .note("С бесплатным Apple ID", "Приложение работает 7 дней, потом его нужно продлить в разделе «Установка». Одновременно может быть до трёх приложений.")])]),
        ("Файлы и код", [
            Topic(id: "files", title: "Какие файлы нужны", hint: "Из чего состоит приложение", icon: "doc.on.doc", body: [
                .facts([("project.yml", "Паспорт проекта: название, версия, какие папки собирать"), ("App", "Папка с кодом"), ("App/MainApp.swift", "Точка входа, с неё приложение начинается"), ("App/ContentView.swift", "Первый экран. Начните менять с него"), (".gitignore", "Список того, что на GitHub хранить не нужно")]),
                .text("Если вы начали с пустого репозитория, все эти файлы мы уже создали. Для своего проекта нужен project.yml или папка .xcodeproj, для сайта index.html или package.json."), .go("Сделать project.yml", .tool("project"))]),
            Topic(id: "new", title: "Создать файл или папку", hint: "Прямо в приложении", icon: "doc.badge.plus", body: [
                .way(["ваше приложение", "Код", "Новый файл"]), .steps(["Напишите путь, например App/SettingsView.swift.", "Впишите код.", "Нажмите «Сохранить»: файл появится на GitHub."]),
                .code("App/SettingsView.swift", "import SwiftUI\n\nstruct SettingsView: View {\n    var body: some View {\n        Text(\"Настройки\")\n    }\n}\n"), .note("Как создать папку", "Напишите её в имени файла через косую черту: App/Views/Home.swift. Папки появятся сами.")]),
            Topic(id: "upload", title: "Загрузить готовый код", hint: "Одним архивом ZIP", icon: "doc.zipper", body: [
                .way(["ваше приложение", "Код", "Загрузить ZIP"]), .steps(["Выберите архив. Покажем, сколько файлов добавится и что заменим.", "Подтвердите. Файлы сами встанут в свои папки."]),
                .head("Ограничения"), .facts([("Размер", "До 1500 файлов, каждый до 20 МБ, всего до 80 МБ."), ("Что пропустим", "Папки node_modules, Pods и DerivedData: Mac создаст их сам."), ("Что не загрузим", "Файлы с ключами вроде .env и .p12: на GitHub их хранить опасно.")])]),
            Topic(id: "edit", title: "Изменить и удалить файл", hint: "И как не потерять правки", icon: "pencil.line", body: [
                .way(["ваше приложение", "Код", "файл"]), .steps(["Меняйте текст. Есть поиск, замена и подсветка.", "Нажмите «Сохранить» или «Сохранить и собрать».", "Удалить файл можно в его меню. С GitHub он исчезнет только после сохранения."]), .note("Закрыли и не сохранили?", "Правки остаются на этом iPhone. Откройте код снова, и они будут на месте.")]),
            Topic(id: "ai", title: "Писать код с ИИ", hint: "ChatGPT, Claude и другие", icon: "sparkles", body: [
                .way(["ваше приложение", "Написать с ИИ"]), .steps(["Напишите, что нужно: «добавь экран настроек».", "Скопируйте задачу и отправьте в ChatGPT, Claude или другой ИИ.", "Скопируйте ответ целиком, вернитесь и нажмите «Вставить».", "Посмотрите, что изменится, и сохраните."]), .head("Или через агента"), .text("Агент сам меняет код, запускает сборку и смотрит на снимки экрана. Копировать ничего не нужно."), .go("Подключить ИИ-агента", .agents)]),
            Topic(id: "live", title: "Живой iPhone", hint: "Нажимать на приложение до установки", icon: "hand.tap", body: [
                .text("Mac запускает ваше приложение на виртуальном iPhone и передаёт его экран сюда. Вы нажимаете, листаете и печатаете, как на настоящем."), .steps(["Откройте приложение и нажмите «Живой iPhone».", "Подождите 5–12 минут: приложение собирается. Когда всё готово, придёт сообщение.", "Нажимайте на экран."]),
                .facts([("Время", "Один показ до 15 минут, в сутки можно 8."), ("Никто не смотрит", "Через 2 минуты Mac выключается."), ("Чего нет", "Камеры, уведомлений с сервера и покупок App Store.")])]),
            Topic(id: "name", title: "Название и иконка", hint: "Что видно на экране «Домой»", icon: "app.badge", body: [
                .head("Название"), .steps(["Откройте в коде файл project.yml.", "Найдите строку INFOPLIST_KEY_CFBundleDisplayName и поменяйте текст в кавычках.", "Сохраните и соберите заново."]),
                .head("Иконка"), .steps(["Сделайте набор из одной картинки, лучше квадрат 1024×1024.", "Соберите ZIP, где папка AppIcon.appiconset лежит внутри App/Assets.xcassets, и загрузите его в «Код».", "Добавьте в project.yml строку ниже, под settings, с таким же отступом."]), .go("Сделать иконку", .tool("icon")), .code("project.yml", "      ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon"),
                .note("Bundle ID не меняйте без причины", "Это имя приложения для Apple. С новым Bundle ID iPhone поставит второе приложение рядом, без старых данных.")]),
            Topic(id: "bot", title: "Работать через Telegram", hint: "Сборка, IPA и правка кода в чате", icon: "paperplane", body: [
                .steps(["Откройте бота и отправьте /menu.", "Выберите проект и нажмите «Собрать». IPA придёт файлом.", "После ошибки нажмите «Задача для ИИ», а ответ ИИ пришлите боту.", "Бот покажет, что изменится. Сохранит только после вашего нажатия."]), .text("Боту можно прислать и свой код: ZIP до 12 МБ или отдельный файл.")])]),
        ("Если что-то не так", [
            Topic(id: "error", title: "Сборка не удалась", hint: "Где смотреть ошибку и как исправить", icon: "exclamationmark.triangle", body: [
                .steps(["Откройте сборку: там причина простыми словами, файл и строка.", "Нажмите «Исправить с ИИ»: ошибка и нужные файлы уже внутри.", "Вставьте ответ ИИ обратно и соберите снова."]), .head("Частые причины"),
                .facts([("Проект Xcode не найден", "Нет project.yml или .xcodeproj, либо неверно указана папка проекта."), ("Код использует то, чего нет", "Опечатка в имени, или новый файл не попал в проект Xcode."), ("Код ссылается на файл, которого нет", "Файл не загрузили, или в имени другие большие и маленькие буквы."), ("Закончились бесплатные минуты", "Сделайте репозиторий открытым или подождите нового месяца.")]), .go("Разобрать свой журнал", .tool("log"))]),
            Topic(id: "wait", title: "Сборка долго ждёт", hint: "Почему нет Mac и что делать", icon: "clock", body: [
                .text("Свободных Mac на всех сразу не хватает. Пока Mac не нашёлся, сборка стоит в очереди."), .facts([("Сколько ждать", "Обычно 5–10 минут, в часы пик дольше."), ("Mac не нашёлся за 15 минут", "Поставим сборку в очередь ещё раз, до двух раз."), ("Можно ли закрыть", "Да. Когда всё готово, придёт уведомление.")]), .note("Не нажимайте «Собрать» много раз", "У проекта всё равно идёт одна сборка.")]),
            Topic(id: "back", title: "Вернуть прошлую версию", hint: "Когда после правок стало хуже", icon: "arrow.uturn.backward", body: [
                .way(["ваше приложение", "Версии кода"]), .steps(["Найдите версию, где всё работало.", "Нажмите «Вернуть» и подтвердите.", "Соберите заново."]), .note("Ничего не пропадёт", "Текущая версия останется в списке, к ней тоже можно вернуться.")]),
            Topic(id: "words", title: "Словарь", hint: "Репозиторий, коммит, IPA и другие слова", icon: "character.book.closed", body: [
                .facts([("Репозиторий", "Папка вашего проекта на GitHub вместе с историей изменений."), ("Коммит", "Одно сохранение в репозитории. К любому можно вернуться."), ("Ветка", "Отдельная копия кода. Главная обычно называется main."), ("IPA", "Файл приложения для iPhone, как APK на Android."), ("Подпись", "Отметка вашим Apple ID. Без неё iPhone приложение не запустит."), ("Bundle ID", "Уникальное имя приложения для Apple, например com.ivan.shop."), ("Loopback", "VPN, который ведёт на этот же iPhone. Нужен, чтобы ставить приложения без компьютера."), ("Swift и SwiftUI", "Язык Apple и набор для создания экранов."), ("project.yml", "Короткое описание проекта. Из него Mac сам делает проект Xcode."), ("Xcode", "Программа Apple для сборки приложений. Работает только на Mac."), ("MCP", "Способ подключить ИИ-агента, чтобы он сам работал с вашим проектом.")])])])]
    static let all = groups.flatMap(\.1)
}
struct Guides: View { @State private var find = ""
    var body: some View { let hit = Topic.all.filter { "\($0.title) \($0.hint)".localizedCaseInsensitiveContains(find) }
        List {
            if find.isEmpty { ForEach(Topic.groups, id: \.0) { g in Section { ForEach(g.1) { row($0) }; if g.0 == Topic.groups[0].0 { NavigationLink(value: Route.help) { IconRow(icon: "iphone.and.arrow.forward", title: "Установщик", text: "Loopback, связка, Apple ID и все ошибки") } } } header: { Head(g.0) } }
                Section { Link(destination: URL(string: "https://t.me/verifure")!) { Label("Спросить в Telegram", systemImage: "paperplane.fill") } } footer: { Text("Не нашли ответ? Напишите, можно сразу со снимком экрана.") } }
            else { ForEach(hit) { row($0) } }
        }.listStyle(.insetGrouped).searchable(text: $find, prompt: "Найти инструкцию").overlay { if !find.isEmpty, hit.isEmpty { Empty_(icon: "magnifyingglass", title: "Ничего не нашлось", text: "Попробуйте другое слово.") } }.navigationTitle("Инструкции").navigationBarTitleDisplayMode(.inline) }
    private func row(_ t: Topic) -> some View { NavigationLink(value: Route.topic(t.id)) { IconRow(icon: t.icon, title: t.title, text: t.hint) } }
}
struct TopicPage: View { let id: String; @EnvironmentObject private var store: Store
    var body: some View { if let n = Topic.all.firstIndex(where: { $0.id == id }) { let t = Topic.all[n]
        ScrollView { VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 14) { Image(systemName: t.icon).font(.title2.weight(.semibold)).foregroundStyle(.white).frame(width: 54, height: 54).background(Color.tone.gradient, in: RoundedRectangle(cornerRadius: 13, style: .continuous)).accessibilityHidden(true); Text(t.title).font(.title.bold()).fixedSize(horizontal: false, vertical: true) }
            ForEach(t.body.indices, id: \.self) { bit(t.body[$0]) }
            if Topic.all.indices.contains(n + 1) { let x = Topic.all[n + 1]; NavigationLink(value: Route.topic(x.id)) { HStack { VStack(alignment: .leading, spacing: 2) { Text("Дальше").font(.subheadline).foregroundStyle(Color(.secondaryLabel)); Text(x.title).font(.headline).foregroundStyle(Color.primary) }; Spacer(); Image(systemName: "chevron.right").foregroundStyle(.tone) }.panel() }.buttonStyle(.plain).padding(.top, 6) }
        }.padding(18).frame(maxWidth: 700, alignment: .leading).frame(maxWidth: .infinity) }.background(Color.ground).navigationBarTitleDisplayMode(.inline) } }
    private func md(_ s: String) -> Text { Text((try? AttributedString(markdown: s)) ?? AttributedString(s)) }
    @ViewBuilder private func bit(_ b: Topic.Bit) -> some View {
        switch b {
        case .text(let s): md(s).fixedSize(horizontal: false, vertical: true)
        case .head(let s): Text(s).font(.title3.bold()).padding(.top, 6)
        case .steps(let l): VStack(alignment: .leading, spacing: 16) { ForEach(l.indices, id: \.self) { i in HStack(alignment: .firstTextBaseline, spacing: 12) { Text("\(i + 1)").font(.subheadline.bold().monospacedDigit()).foregroundStyle(.tone).frame(width: 26, height: 26).background(Color.tone.opacity(0.13), in: .circle); md(l[i]).fixedSize(horizontal: false, vertical: true) } } }.panel()
        case .way(let l): Text(l.map { "**\($0)**" }.joined(separator: "  ›  ").asMarkdown).foregroundStyle(.tone).panel().accessibilityLabel("Путь: " + l.joined(separator: ", затем "))
        case .note(let t, let s): HStack(alignment: .top, spacing: 12) { Image(systemName: "lightbulb.fill").foregroundStyle(.orange).accessibilityHidden(true); VStack(alignment: .leading, spacing: 4) { Text(t).font(.headline); Text(s).foregroundStyle(Color(.secondaryLabel)) } }.panel()
        case .code(let n, let c): VStack(alignment: .leading, spacing: 12) { HStack { Text(n).font(.subheadline.weight(.semibold)); Spacer(); CopyButton(text: c).font(.subheadline) }; ScrollView(.horizontal, showsIndicators: false) { Text(c).font(.footnote.monospaced()).textSelection(.enabled) } }.panel()
        case .facts(let l): VStack(alignment: .leading, spacing: 0) { ForEach(l.indices, id: \.self) { i in VStack(alignment: .leading, spacing: 3) { Text(l[i].0).fontWeight(.medium); Text(l[i].1).font(.subheadline).foregroundStyle(Color(.secondaryLabel)) }.padding(.vertical, 11); if i < l.count - 1 { Divider() } } }.padding(.horizontal, 16).padding(.vertical, 4).frame(maxWidth: .infinity, alignment: .leading).background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        case .go(let t, let r): NavigationLink(value: r) { Text(t).fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton()
        case .link(let t, let u): Link(destination: URL(string: u)!) { Text(t).fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton()
        case .access: if let i = store.me?.install, let u = URL(string: i) { Link(destination: u) { Text("Открыть доступ на GitHub").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton() }
        }
    }
}
private extension String { var asMarkdown: AttributedString { (try? AttributedString(markdown: self, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(self) } }

// MARK: ИИ-агенты
struct AgentsPage: View {
    struct Agent: Decodable, Identifiable { let id, name: String; let host, mode: String?; let used: Double; let calls: Int }
    private struct App_: Identifiable { let id, name: String; let steps: [String]; var code: ((String) -> String)? }
    private static let apps: [App_] = [
        .init(id: "claude", name: "Claude", steps: ["Откройте настройки Claude, раздел с коннекторами.", "Добавьте свой коннектор и вставьте адрес сервера.", "Нажмите «Подключить» и войдите через GitHub.", "В новом чате включите коннектор Coder Verifure."]),
        .init(id: "chatgpt", name: "ChatGPT", steps: ["В настройках ChatGPT включите режим разработчика. Он есть не на всех тарифах.", "Создайте подключение, вставьте адрес сервера и выберите вход через OAuth.", "Войдите через GitHub."]),
        .init(id: "code", name: "Claude Code", steps: ["Выполните команду в терминале.", "Введите /mcp, выберите coder-verifure и войдите."], code: { "claude mcp add --transport http coder-verifure \($0)" }),
        .init(id: "cursor", name: "Cursor", steps: ["Добавьте это в файл .cursor/mcp.json проекта.", "В настройках Cursor откройте раздел MCP и войдите у coder-verifure."], code: { "{\n  \"mcpServers\": {\n    \"coder-verifure\": { \"url\": \"\($0)\" }\n  }\n}" }),
        .init(id: "codex", name: "Codex", steps: ["Выполните обе команды в терминале. Вторая откроет вход через GitHub."], code: { "codex mcp add coder-verifure --url \($0)\ncodex mcp login coder-verifure" }),
        .init(id: "other", name: "Другой", steps: ["Подойдёт любая программа с поддержкой удалённых MCP-серверов и входа OAuth.", "Укажите адрес сервера. Ключи и пароли вводить не нужно."])]
    private let ask = ["Покажи мои проекты в Coder Verifure и запусти последний. Когда соберётся, покажи снимки экрана и скажи, что улучшить.", "Создай в Coder Verifure приложение «Трекер привычек» в моём пустом репозитории. Запускай и исправляй, пока не заработает.", "Проверь в Coder Verifure, что кнопка входа работает: нажми её, введи имя и убедись, что открылся главный экран."]
    @EnvironmentObject private var store: Store; @State private var app = "claude"; @State private var l: [Agent]?; @State private var bad: String?; @State private var drop: Agent?
    private var url: String { API.site.appendingPathComponent("mcp").absoluteString }
    var body: some View { let a = Self.apps.first { $0.id == app }!; List {
        Section { VStack(alignment: .leading, spacing: 10) { Image(systemName: "sparkles").font(.system(size: 30, weight: .semibold)).foregroundStyle(Color.purple.gradient).accessibilityHidden(true); Text("ИИ сам работает над приложением").font(.title3.bold()); Text("Пишет код, запускает на iPhone, смотрит на снимки и исправляет ошибки. Копировать код не нужно.").foregroundStyle(Color(.secondaryLabel)) }.padding(.vertical, 8) }
        if let l, !l.isEmpty { Section { ForEach(l) { x in VStack(alignment: .leading, spacing: 2) { Text(x.name).fontWeight(.medium); Text("\(x.mode == "read" ? "Только смотрит" : "Меняет код и запускает"). Был \(Date(ms: x.used).ago), действий: \(x.calls)").font(.subheadline).foregroundStyle(Color(.secondaryLabel)) }.swipeActions { Button("Отключить", role: .destructive) { drop = x } }.contextMenu { Button("Отключить", role: .destructive) { drop = x } } } } header: { Head("Подключённые") } footer: { Text("Чтобы отключить, смахните влево.") } }
        Section { Text(url).font(.callout.monospaced()).textSelection(.enabled); CopyButton(text: url, title: "Скопировать адрес") } header: { Head("Адрес сервера") }
        Section { Picker("Программа", selection: $app) { ForEach(Self.apps) { Text($0.name).tag($0.id) } }; ForEach(a.steps.indices, id: \.self) { Row(n: $0 + 1, text: a.steps[$0]).padding(.vertical, 2) }; if let c = a.code?(url) { Text(c).font(.footnote.monospaced()).textSelection(.enabled); CopyButton(text: c) } } header: { Head("Как подключить") }
        Section { ForEach(ask, id: \.self) { x in VStack(alignment: .leading, spacing: 8) { Text(x); CopyButton(text: x).font(.subheadline).buttonStyle(.borderless) }.padding(.vertical, 4) } } header: { Head("Что попросить") }
        Section {} footer: { Text("Агент видит только репозитории, которые вы открыли. При подключении можно выбрать «Только смотреть». Каждая правка остаётся в версиях, её можно откатить.") }
        if let bad { Section { Text(bad).foregroundStyle(Color(.secondaryLabel)) } }
    }.listStyle(.insetGrouped).navigationTitle("ИИ-агенты").navigationBarTitleDisplayMode(.inline).task { await load() }.refreshable { await load() }
        .confirmationDialog("Отключить «\(drop?.name ?? "")»?", isPresented: Binding(get: { drop != nil }, set: { if !$0 { drop = nil } }), titleVisibility: .visible) { Button("Отключить", role: .destructive) { if let d = drop { Task { do { let _: Done = try await API.post("/agents/delete", ["id": d.id]); await load() } catch { store.fail(error) } } } } } message: { Text("Агент сразу потеряет доступ. Его правки в коде останутся.") } }
    private func load() async { do { l = try await API.get("/agents"); bad = nil } catch { bad = "Список агентов не загрузился. \(error.localizedDescription)" } }
}

// MARK: доступ и данные
struct AccessPage: View { @EnvironmentObject private var store: Store; @State private var busy = false; @State private var off = false; @State private var erase = false
    private struct Link_: Decodable { let url: String }
    private let kept: [(String, String, String)] = [("tray.full", "Храним", "Логин, ссылку на фото, названия проектов и репозиториев, настройки, время и итог сборок."), ("eye.slash", "Не храним", "Код, IPA и снимки экрана. Инструменты разбирают файлы прямо на iPhone."), ("lock", "Доступ к GitHub", "Хранится в зашифрованном виде: без него нельзя собирать проекты и править код. Удаляется, когда вы удаляете данные."), ("person.badge.key", "Apple ID", "Пароль уходит только в Apple и нигде не сохраняется. На iPhone остаётся ключ входа."), ("person.2", "Видит владелец сервиса", "Логины и итоги сборок. Названия закрытых репозиториев скрыты.")]
    var body: some View { let tg = store.me?.tg; List {
        Section { if let i = store.me?.install, let u = URL(string: i) { Link(destination: u) { Label("Изменить список репозиториев", systemImage: "folder.badge.gearshape") } }; Link(destination: URL(string: "https://github.com/settings/applications")!) { Label("Отключить доступ на GitHub", systemImage: "xmark.shield") } } header: { Head("Доступ к GitHub") } footer: { Text("Сервис видит только отмеченные вами репозитории. Сам он меняет в них один файл: .github/workflows/vibemac.yml.") }
        if let bot = tg?.bot { Section { if tg?.on == true { Link(destination: URL(string: "https://t.me/\(bot)")!) { Label("Открыть бота", systemImage: "paperplane.fill") }; Button(role: .destructive) { off = true } label: { Label("Отвязать Telegram", systemImage: "link.badge.plus") } } else { Button { go { let r: Link_ = try await API.post("/telegram/link"); if let u = URL(string: r.url) { await UIApplication.shared.open(u) } } } label: { Label("Подключить Telegram", systemImage: "paperplane.fill") } } } header: { Head("Telegram") } footer: { Text("Бот присылает IPA и снимки, собирает проекты, правит код и напоминает о подписи.") } }
        Section { Link(destination: URL(string: "https://github.com/settings/billing")!) { Label("Остаток минут на GitHub", systemImage: "gauge.with.needle") } } header: { Head("Оплата") } footer: { Text("Coder Verifure бесплатный, тарифов нет. Сборки тратят минуты вашего аккаунта GitHub: для открытых репозиториев они бесплатны, для закрытых есть месячный лимит.") }
        Section { ForEach(kept, id: \.1) { IconRow(icon: $0.0, title: $0.1, text: $0.2) } } header: { Head("Ваши данные") }
        Section { Button("Удалить мои данные", role: .destructive) { erase = true }.frame(maxWidth: .infinity) } footer: { Text("Удалим проекты и историю сборок. Код и файлы на GitHub останутся.") }
    }.listStyle(.insetGrouped).disabled(busy).navigationTitle("Доступ и данные").navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("Отвязать Telegram?", isPresented: $off, titleVisibility: .visible) { Button("Отвязать", role: .destructive) { go { let _: Done = try await API.post("/telegram/off"); await store.refresh() } } } message: { Text(tg?.must == true ? "Без бота сервис попросит подключить его снова." : "Сообщения о сборках приходить перестанут.") }
        .alert("Удалить все данные?", isPresented: $erase) { Button("Удалить навсегда", role: .destructive) { go { let _: Done = try await API.post("/account/delete"); await store.signOut() } }; Button("Отмена", role: .cancel) {} } message: { Text("Проекты и история сборок исчезнут из Coder Verifure. Вернуть их нельзя.") } }
    private func go(_ f: @escaping () async throws -> Void) { busy = true; Task { do { try await f() } catch { store.fail(error) }; busy = false } }
}

// MARK: админка
struct AdminPage: View {
    struct D: Decodable { struct U: Decodable, Identifiable { let id: Int; let login: String; let last: Double; let blocked: Int?; let builds: Int }; struct B: Decodable, Identifiable { let id: String; let repo, name, error, login: String?; let status: Status; let created: Double }; struct S: Decodable { let users, builds: Int; let ok, bad: Int? }; struct E: Decodable { let error: String?; let n: Int }
        let users: [U]; let builds: [B]; let sum: S; let errors: [E] }
    private struct Bot: Decodable { let bot: String?; let must: Bool? }
    @EnvironmentObject private var store: Store; @State private var d: D?; @State private var bad: String?; @State private var key = ""; @State private var busy = false; @State private var off = false; @State private var block: D.U?
    var body: some View { List {
        if let d {
            Section { HStack { n("Людей", d.sum.users, .primary); Divider(); n("Сборок", d.sum.builds, .primary); Divider(); n("Удачных", d.sum.ok ?? 0, .green); Divider(); n("Ошибок", d.sum.bad ?? 0, .red) }.padding(.vertical, 6) } footer: { Text("Сборки за последние 7 дней.") }
            bot
            if !d.errors.isEmpty { Section { ForEach(d.errors.indices, id: \.self) { LabeledContent(Look.title(d.errors[$0].error ?? "UNKNOWN"), value: "\(d.errors[$0].n)") } } header: { Head("Частые ошибки") } }
            Section { ForEach(d.users) { u in HStack { VStack(alignment: .leading) { Text(u.login); Text("Сборок: \(u.builds), был \(Date(ms: u.last).ago)").font(.subheadline).foregroundStyle(Color(.secondaryLabel)) }; Spacer(); if u.login == store.me?.user?.login { Text("Это вы").foregroundStyle(Color(.secondaryLabel)) } else { Menu { Button(u.blocked == 1 ? "Открыть доступ" : "Закрыть доступ", role: u.blocked == 1 ? nil : .destructive) { block = u } } label: { Image(systemName: u.blocked == 1 ? "lock.fill" : "ellipsis.circle").foregroundStyle(u.blocked == 1 ? Color.red : .tone) }.accessibilityLabel("Доступ: \(u.login)") } } } } header: { Head("Люди") }
            Section { ForEach(d.builds.prefix(40)) { b in HStack(spacing: 14) { Mark(s: b.status, size: 34); VStack(alignment: .leading) { Text((b.name ?? "").isEmpty ? b.repo ?? "" : b.name!); Text("\(b.login ?? "удалён"), \(Date(ms: b.created).ago)\(b.error.map { ", " + Look.title($0) } ?? "")").font(.subheadline).foregroundStyle(Color(.secondaryLabel)) } } } } header: { Head("Последние сборки") }
        } else if let bad { Section { Text(bad); Button("Повторить") { Task { await load() } } } }
    }.listStyle(.insetGrouped).overlay { if d == nil, bad == nil { ProgressView().controlSize(.large) } }.navigationTitle("Админка").navigationBarTitleDisplayMode(.inline).task { await load() }.refreshable { await load() }
        .confirmationDialog("Отключить бота?", isPresented: $off, titleVisibility: .visible) { Button("Отключить", role: .destructive) { send(["off": true]) } } message: { Text("Бот перестанет отвечать всем, привязки людей удалятся.") }
        .confirmationDialog(block.map { $0.blocked == 1 ? "Открыть доступ для \($0.login)?" : "Закрыть доступ для \($0.login)?" } ?? "", isPresented: Binding(get: { block != nil }, set: { if !$0 { block = nil } }), titleVisibility: .visible) { Button(block?.blocked == 1 ? "Открыть" : "Закрыть", role: block?.blocked == 1 ? nil : .destructive) { if let u = block { Task { do { let _: Done = try await API.post("/admin/block", ["id": u.id, "on": u.blocked != 1]); await load() } catch { store.fail(error) } } } } } }
    @ViewBuilder private var bot: some View { let t = store.me?.tg
        if let b = t?.bot { Section { Link(destination: URL(string: "https://t.me/\(b)")!) { Label("@\(b)", systemImage: "paperplane.fill") }; Toggle("Без бота сервис не открывается", isOn: Binding(get: { store.me?.tg?.must ?? true }, set: { send(["must": $0]) })); Button("Отключить бота", role: .destructive) { off = true } } header: { Head("Бот") } footer: { Text("Выключите, если Telegram недоступен или люди уходят на этом шаге.") }.disabled(busy) }
        else { Section { Row(n: 1, text: "Откройте @BotFather и отправьте /newbot."); Row(n: 2, text: "Напишите название, потом имя латиницей, которое кончается на bot."); Row(n: 3, text: "Скопируйте ключ из ответа и вставьте сюда."); SecureField("Ключ бота", text: $key).textContentType(.oneTimeCode).autocorrectionDisabled().textInputAutocapitalization(.never); Button("Подключить") { send(["token": key]) }.disabled(key.trimmed.isEmpty || busy) } header: { Head("Бот") } footer: { Text("Возьмите нового бота, не от другого проекта. Ключ хранится в зашифрованном виде.") } }
    }
    private func n(_ t: String, _ v: Int, _ c: Color) -> some View { VStack(spacing: 2) { Text("\(v)").font(.title3.bold().monospacedDigit()).foregroundStyle(c); Text(t).font(.caption).foregroundStyle(Color(.secondaryLabel)) }.frame(maxWidth: .infinity).accessibilityElement(children: .combine) }
    private func load() async { do { d = try await API.get("/admin"); bad = nil } catch { bad = error.localizedDescription } }
    private func send(_ b: [String: Any?]) { busy = true; Task { do { let _: Bot = try await API.post("/admin/telegram", b); key = ""; await store.refresh(); Buzz.good() } catch { store.fail(error) }; busy = false } }
}
