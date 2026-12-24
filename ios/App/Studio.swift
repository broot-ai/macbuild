import SwiftUI

// Всё здесь работает на самом iPhone: без сайта и без VPN

// MARK: готовые куски кода. Каждый проверяется компилятором при сборке приложения
struct Recipe: Identifiable, Hashable { let id, name, icon, text: String
    var code: String { Bundle.main.url(forResource: id, withExtension: "txt").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? "" }
    static let all: [Recipe] = [
        .init(id: "tabs", name: "Вкладки снизу", icon: "rectangle.split.3x1", text: "Три раздела с разными экранами"),
        .init(id: "list", name: "Список с поиском", icon: "list.bullet", text: "Поиск, удаление свайпом и пустой экран"),
        .init(id: "save", name: "Сохранить данные", icon: "internaldrive", text: "Данные остаются после закрытия приложения"),
        .init(id: "net", name: "Загрузить из интернета", icon: "network", text: "Запрос к серверу с загрузкой и ошибкой"),
        .init(id: "photo", name: "Выбрать фото", icon: "photo", text: "Фото из галереи. Разрешение не нужно"),
        .init(id: "notify", name: "Напоминание", icon: "bell", text: "Уведомление на iPhone в нужное время"),
        .init(id: "face", name: "Вход по Face ID", icon: "faceid", text: "Закрыть экран до проверки лица"),
        .init(id: "welcome", name: "Первый запуск", icon: "hand.wave", text: "Приветствие, которое видно один раз"),
        .init(id: "buy", name: "Покупка в приложении", icon: "cart", text: "Одна покупка через StoreKit 2"),
        .init(id: "delete", name: "Удалить аккаунт", icon: "person.crop.circle.badge.minus", text: "Apple требует это, если в приложении есть вход"),
    ]
}
struct Recipes: View {
    var body: some View { List(Recipe.all) { r in NavigationLink(value: Route.recipe(r.id)) { IconRow(icon: r.icon, title: r.name, text: r.text) } }.listStyle(.insetGrouped).navigationTitle("Готовый код").navigationBarTitleDisplayMode(.inline) }
}
struct RecipePage: View { let id: String
    var body: some View { let r = Recipe.all.first { $0.id == id }!, code = r.code
        ScrollView { VStack(alignment: .leading, spacing: 18) {
            Text(r.text).foregroundStyle(Color(.secondaryLabel))
            CopyButton(text: code, title: "Скопировать код").mainButton().frame(maxWidth: .infinity)
            ScrollView(.horizontal) { Text(code).font(.footnote.monospaced()).textSelection(.enabled).padding(16) }.background(Color.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            Text("Создайте в проекте новый файл .swift и вставьте код целиком. Или отдайте его ИИ и попросите встроить в ваш экран.").font(.footnote).foregroundStyle(Color(.secondaryLabel))
        }.padding(18).frame(maxWidth: 800, alignment: .leading).frame(maxWidth: .infinity) }.background(Color.ground).navigationTitle(r.name).navigationBarTitleDisplayMode(.inline) }
}
struct IconRow: View { let icon, title, text: String
    var body: some View { HStack(spacing: 14) { Image(systemName: icon).font(.title3).foregroundStyle(.tone).frame(width: 30).accessibilityHidden(true); VStack(alignment: .leading, spacing: 2) { Text(title).foregroundStyle(Color.primary); Text(text).font(.subheadline).foregroundStyle(Color(.secondaryLabel)) } }.padding(.vertical, 4) }
}

// MARK: просьбы к ИИ: проверенные формулировки, чтобы код сразу собирался
struct Ask_: Identifiable { let name, icon, text: String; var id: String { name } }
struct Asks: View {
    private let all: [Ask_] = [
        .init(name: "Начать приложение", icon: "sparkles", text: "Напиши приложение для iPhone на Swift и SwiftUI. Минимальная версия iOS 17. Проект описывает файл project.yml для XcodeGen, папку .xcodeproj не создавай. Используй только стандартные библиотеки Apple. Дай полный текст каждого файла и путь к нему. Идея: "),
        .init(name: "Исправить ошибку сборки", icon: "hammer", text: "Приложение на SwiftUI не собирается. Найди первую настоящую ошибку, объясни её одной фразой и дай исправленный файл целиком, без сокращений и пропусков. Другие файлы не меняй, если это не нужно. Журнал сборки: "),
        .init(name: "Сделать красиво", icon: "paintbrush", text: "Улучши вид этого экрана SwiftUI в стиле стандартных приложений Apple. Используй системные цвета, шрифты и SF Symbols, поддержи тёмную тему и крупный текст. Логику не меняй. Верни файл целиком. Код: "),
        .init(name: "Добавить функцию", icon: "plus.app", text: "Добавь в приложение новую функцию. Сначала перечисли файлы, которые изменишь, потом дай каждый из них целиком. Сохрани всё, что уже работает. Обработай загрузку, пустой список и ошибку. Функция: "),
        .init(name: "Найти слабые места", icon: "ladybug", text: "Проверь код приложения на SwiftUI как строгий разработчик. Найди места, где оно может закрыться само, потерять данные или зависнуть. Для каждого: где, при каких действиях, как исправить. Стиль не обсуждай. Код: "),
        .init(name: "Подготовить к App Store", icon: "storefront", text: "Проверь приложение перед отправкой в App Store. Сверь с правилами App Review: тексты доступов, PrivacyInfo.xcprivacy, удаление аккаунта, восстановление покупок, пустые экраны и заглушки. Дай список того, за что могут отказать, и исправления. Код: "),
        .init(name: "Перевести на другой язык", icon: "character.bubble", text: "Вынеси все тексты приложения в String Catalog (Localizable.xcstrings) и добавь английский перевод. Ключи оставь на русском. Верни каталог и изменённые файлы целиком. Код: ")]
    var body: some View { List(all) { a in DisclosureGroup { Text(a.text).font(.subheadline).textSelection(.enabled); CopyButton(text: a.text) } label: { IconRow(icon: a.icon, title: a.name, text: String(a.text.prefix(60)) + "…") } }.listStyle(.insetGrouped).navigationTitle("Просьбы к ИИ").navigationBarTitleDisplayMode(.inline) }
}

// MARK: дорога в App Store
struct Listing: Codable { var name = "", subtitle = "", promo = "", text = "", keys = "", support = "", policy = "", done: Set<String> = []
    static func load(_ p: String) -> Listing { UserDefaults.standard.data(forKey: "listing-\(p)").flatMap { try? JSONDecoder().decode(Listing.self, from: $0) } ?? Listing() }
    func save(_ p: String) { UserDefaults.standard.set(try? JSONEncoder().encode(self), forKey: "listing-\(p)") }
}
struct Road: View {
    let id: String; @EnvironmentObject private var store: Store; @State private var l = Listing()
    private struct Step: Identifiable { let id, title, text: String; var tool: String?; var link: String?; var texts = false; var rules = false }
    private let steps: [(String, [Step])] = [
        ("Приложение готово", [
            Step(id: "own", title: "Проверили на своём iPhone", text: "Пройдите все экраны без интернета, в тёмной теме и с крупным текстом. Заглушек вроде «скоро будет» остаться не должно: за них Apple отказывает."),
            Step(id: "icon", title: "Иконка 1024×1024", text: "Без прозрачности и без скруглений: углы Apple срежет сама.", tool: "icon"),
            Step(id: "privacy", title: "Манифест приватности", text: "Файл PrivacyInfo.xcprivacy: какие данные собираете и зачем.", tool: "privacy"),
            Step(id: "rules", title: "Частые причины отказа", text: "Восемь вещей, из-за которых приложение чаще всего возвращают.", rules: true)]),
        ("Страница в магазине", [
            Step(id: "texts", title: "Название и описание", text: "Пишите здесь: длину посчитаем, черновик сохраним.", texts: true),
            Step(id: "shots", title: "Снимки экрана", text: "Нужны для iPhone 6,9 дюйма. Если приложение есть и на iPad, то и для него.", tool: "shots"),
            Step(id: "policy", title: "Политика конфиденциальности", text: "Открытая страница в интернете со ссылкой. Нужна всем, даже если данных вы не собираете.")]),
        ("Аккаунт Apple", [
            Step(id: "dev", title: "Apple Developer Program", text: "99 долларов в год. Без него опубликовать приложение нельзя, это правило Apple.", link: "https://developer.apple.com/programs/enroll/"),
            Step(id: "app", title: "Карточка приложения", text: "В App Store Connect: «Приложения», плюс, «Новое приложение». Bundle ID должен совпасть с проектом.", link: "https://appstoreconnect.apple.com/apps")]),
        ("Отправка", [
            Step(id: "flight", title: "Проверка в TestFlight", text: "Дайте приложение нескольким людям. Так ошибки найдёте вы, а не проверяющий.", link: "https://developer.apple.com/testflight/"),
            Step(id: "review", title: "Отправили на проверку", text: "В заметке для проверяющего дайте вход в тестовый аккаунт и объясните, что где нажать.", link: "https://appstoreconnect.apple.com/apps")])]
    private var all: [Step] { steps.flatMap(\.1) }
    var body: some View {
        let n = all.filter { l.done.contains($0.id) }.count
        List {
            Section { VStack(alignment: .leading, spacing: 10) { Text(n == all.count ? "Всё готово к отправке" : "Сделано \(n) из \(all.count)").font(.title3.bold()); ProgressView(value: Double(n), total: Double(all.count)).tint(n == all.count ? .green : .tone) }.padding(.vertical, 6) }
            ForEach(steps, id: \.0) { g in Section { ForEach(g.1) { s in row(s) } } header: { Head(g.0) } }
            Section {} footer: { Text("Coder Verifure собирает IPA для вашего iPhone. Чтобы отправить его в App Store, сборку нужно подписать платным аккаунтом Apple.") }
        }.listStyle(.insetGrouped).navigationTitle("Путь в App Store").navigationBarTitleDisplayMode(.inline).onAppear { l = .load(id) }
    }
    private func row(_ s: Step) -> some View { let ok = l.done.contains(s.id)
        return HStack(alignment: .top, spacing: 14) {
            Button { if ok { l.done.remove(s.id) } else { l.done.insert(s.id); Buzz.tap() }; l.save(id) } label: { Image(systemName: ok ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(ok ? Color.green : Color(.tertiaryLabel)) }.buttonStyle(.borderless).accessibilityLabel(ok ? "Снять отметку" : "Отметить: \(s.title)")
            VStack(alignment: .leading, spacing: 6) { Text(s.title).fontWeight(.medium); Text(s.text).font(.subheadline).foregroundStyle(Color(.secondaryLabel))
                if s.texts { NavigationLink("Написать тексты", value: Route.listing(id)).font(.subheadline.weight(.semibold)).foregroundStyle(.tone) }
                if s.rules { NavigationLink("Посмотреть", value: Route.rules).font(.subheadline.weight(.semibold)).foregroundStyle(.tone) }
                if let w = s.tool { NavigationLink("Открыть инструмент", value: Route.tool(w)).font(.subheadline.weight(.semibold)).foregroundStyle(.tone) }
                if let u = s.link { Link("Открыть сайт Apple", destination: URL(string: u)!).font(.subheadline.weight(.semibold)) }
            }
        }.padding(.vertical, 5)
    }
}
struct ListingPage: View {
    let id: String; @State private var l = Listing(); @State private var ready = false
    var body: some View { Form {
        field("Название", $l.name, 30, "Как приложение зовут в App Store.")
        field("Подзаголовок", $l.subtitle, 30, "Что оно делает, одной фразой.")
        field("Ключевые слова", $l.keys, 100, "Через запятую и без пробелов. Слова из названия повторять не нужно.")
        field("Рекламный текст", $l.promo, 170, "Его можно менять без новой версии.")
        field("Описание", $l.text, 4000, "Первые три строки видны сразу, самое важное пишите в них.")
        field("Сайт поддержки", $l.support, 0, "Подойдёт и страница в Telegram.")
        field("Ссылка на политику", $l.policy, 0, "Должна открываться без входа.")
    }.navigationTitle("Тексты для App Store").navigationBarTitleDisplayMode(.inline).scrollDismissesKeyboard(.interactively)
        .onAppear { let s = Listing.load(id); l = s; ready = true }.onDisappear { if ready { l.save(id) } }
        .toolbar { ToolbarItem(placement: .primaryAction) { ShareLink(item: "Название: \(l.name)\nПодзаголовок: \(l.subtitle)\nКлючевые слова: \(l.keys)\n\nРекламный текст:\n\(l.promo)\n\nОписание:\n\(l.text)\n\nПоддержка: \(l.support)\nПолитика: \(l.policy)") } } }
    private func field(_ t: String, _ v: Binding<String>, _ max: Int, _ hint: String) -> some View { let n = v.wrappedValue.count, bad = max > 0 && n > max
        return Section { TextField(t, text: v, axis: .vertical).lineLimit(max >= 170 ? 4...14 : 1...4).autocorrectionDisabled(max == 0).textInputAutocapitalization(max == 0 || t == "Ключевые слова" ? TextInputAutocapitalization.never : TextInputAutocapitalization.sentences)
            if n > 0 { HStack { CopyButton(text: v.wrappedValue); Spacer(); if max > 0 { Text(bad ? "Лишних \(n - max)" : "Осталось \(max - n)").monospacedDigit().foregroundStyle(bad ? Color.red : Color(.secondaryLabel)) } }.font(.subheadline) }
        } header: { Text(t) } footer: { Text(hint) } }
}
struct RulesPage: View {
    private let all: [(String, String)] = [
        ("Приложение падает или не доделано", "Пустые экраны, кнопки без действия, тексты-заглушки. Проверяющий пройдёт всё."),
        ("Нет входа для проверяющего", "Есть вход по логину? Дайте тестовый аккаунт в заметке к проверке."),
        ("Нельзя удалить аккаунт", "Если в приложении создают аккаунт, там же должно быть его удаление. Код есть в разделе «Готовый код»."),
        ("Оплата в обход Apple", "Цифровые покупки внутри приложения обычно должны идти через покупки Apple. Для разных стран есть исключения, проверьте правила."),
        ("Нет кнопки «Восстановить покупки»", "Нужна, если есть подписка или покупка навсегда."),
        ("Непонятно, зачем доступ", "«Нужна камера» не подойдёт. Пишите пользу: «Чтобы сфотографировать чек и сохранить его»."),
        ("Просто сайт в рамке", "Приложение должно давать больше, чем страница в браузере: уведомления, работа без сети, виджеты."),
        ("Снимки не из приложения", "На снимках должны быть настоящие экраны, а не только реклама.")]
    var body: some View { List { ForEach(all.indices, id: \.self) { i in VStack(alignment: .leading, spacing: 4) { Text(all[i].0).fontWeight(.medium); Text(all[i].1).font(.subheadline).foregroundStyle(Color(.secondaryLabel)) }.padding(.vertical, 4) }
        Section { Link("Правила Apple целиком", destination: URL(string: "https://developer.apple.com/app-store/review/guidelines/")!) } footer: { Text("Правила меняются. Перед отправкой сверьтесь с оригиналом.") } }.listStyle(.insetGrouped).navigationTitle("Причины отказа").navigationBarTitleDisplayMode(.inline) }
}

// MARK: Loopback одним нажатием. iOS не даёт включать чужой VPN из приложения, но это умеют «Команды». Для желающих
enum OneTap {
    static func run(_ name: String) {
        let back = { (r: String) in API.query("coderverifure://tap/\(name == "Loopback" ? "loop" : "vpn")/\(r)") }
        UIApplication.shared.open(URL(string: "shortcuts://x-callback-url/run-shortcut?name=\(API.query(name))&x-success=\(back("ok"))&x-cancel=\(back("no"))&x-error=\(back("no"))")!)
    }
    /// «Команды» сами говорят, получилось ли: переключатель вручную не нужен
    @MainActor static func back(_ u: URL) {
        let vpn = u.pathComponents.contains("vpn"), ok = u.lastPathComponent == "ok", key = vpn ? "tap-vpn" : "tap-on", had = UserDefaults.standard.bool(forKey: key)
        if ok { UserDefaults.standard.set(true, forKey: key); Buzz.good(); if !had { withAnimation { Store.shared.note = "Готово, кнопка появилась" } } }
        else { Store.shared.problem = "Команда «\(vpn ? "Мой VPN" : "Loopback")» не сработала. Проверьте, что она называется точно так и в ней выбран нужный VPN." }
    }
}
struct OneTapPage: View {
    @AppStorage("tap-on") private var on = false; @AppStorage("tap-vpn") private var vpn = false; @State private var more = false
    var body: some View { ScrollView { VStack(alignment: .leading, spacing: 18) {
        Text("Одна команда, минута на настройку. Потом Loopback включается кнопкой прямо в окне установки.").foregroundStyle(Color(.secondaryLabel))
        card("Loopback", "Loopback", $on)
        if on { DisclosureGroup(isExpanded: $more) { card("Мой VPN", "свой обычный VPN", $vpn).padding(.top, 14) } label: { Text("Ещё: кнопка, которая вернёт обычный VPN").fontWeight(.medium) }.panel() }
        Text("Это необязательно. Без команды Loopback включается в приложении WireGuard.").font(.footnote).foregroundStyle(Color(.secondaryLabel))
    }.padding(18).frame(maxWidth: 560).frame(maxWidth: .infinity) }.background(Color.ground).navigationTitle("Одним нажатием").navigationBarTitleDisplayMode(.inline) }
    @ViewBuilder private func card(_ name: String, _ target: String, _ ready: Binding<Bool>) -> some View {
        if ready.wrappedValue { VStack(alignment: .leading, spacing: 14) { Label("Команда «\(name)» работает", systemImage: "checkmark.circle.fill").font(.headline).foregroundStyle(.green); Button("Убрать кнопку", role: .destructive) { withAnimation { ready.wrappedValue = false } } }.panel() }
        else { VStack(alignment: .leading, spacing: 16) {
            Row(n: 1, text: "Нажмите кнопку. Имя «\(name)» уже скопируется.")
            Button { UIPasteboard.general.string = name; UIApplication.shared.open(URL(string: "shortcuts://create-shortcut")!) } label: { Label("Создать команду", systemImage: "plus.square.on.square").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton()
            Row(n: 2, text: "Найдите действие «VPN», выберите в нём \(target). Вставьте имя команды и нажмите «Готово».")
            Row(n: 3, text: "Вернитесь сюда и проверьте. Дальше всё включится само.")
            Button { OneTap.run(name) } label: { Text("Проверить").fontWeight(.semibold).frame(maxWidth: .infinity) }.softButton()
        }.panel() }
    }
}
