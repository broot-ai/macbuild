import SwiftUI
import UniformTypeIdentifiers
import WebKit

// Инструменты целиком на iPhone: ничего не отправляют и работают без интернета

// MARK: общие детали
/// Поле для кода: вставить, открыть файл, очистить
struct CodeBox: View {
    let title: String, hint: String; @Binding var text: String; var types: [UTType] = [.plainText, .sourceCode, .data]; var rows = 7
    @State private var pick = false; @State private var bad: String?; @FocusState private var typing: Bool
    var body: some View {
        Section {
            TextField(hint, text: $text, axis: .vertical).font(.footnote.monospaced()).lineLimit(3...rows).autocorrectionDisabled().textInputAutocapitalization(.never).focused($typing)
            HStack(spacing: 14) {
                PasteButton(payloadType: String.self) { l in Task { @MainActor in text = String((l.first ?? "").prefix(400_000)); typing = false } }.labelStyle(.titleAndIcon).buttonBorderShape(.capsule)
                if !types.isEmpty { Button { pick = true } label: { Label("Файл", systemImage: "folder") }.buttonStyle(.bordered).buttonBorderShape(.capsule) }
                Spacer(); if !text.isEmpty { Button { text = ""; typing = false } label: { Image(systemName: "xmark.circle.fill").font(.title3).foregroundStyle(Color(.tertiaryLabel)) }.buttonStyle(.borderless).accessibilityLabel("Очистить") }
            }.fileImporter(isPresented: $pick, allowedContentTypes: types) { r in Task { do { if let u = try? r.get() { text = String(Self.decode(try await Files.load(u)).suffix(400_000)) } } catch { bad = error.localizedDescription } } }
            if let bad { Text(bad).foregroundStyle(.red) }
        } header: { Head(title) }
        #if DEBUG
        .onAppear { if Demo.on, text.isEmpty { text = Demo.text[title] ?? "" } }
        #endif
    }
    nonisolated static func decode(_ d: Data) -> String { d.starts(with: [0xFF, 0xFE]) || d.starts(with: [0xFE, 0xFF]) ? String(data: d, encoding: .utf16) ?? "" : String(decoding: d, as: UTF8.self) }
}
enum Files {
    /// Файл из «Файлов»: доступ к нему открыт, только пока читаем
    static func load(_ u: URL, max: Int = 300_000_000) async throws -> Data {
        try await Task.detached(priority: .userInitiated) { let ok = u.startAccessingSecurityScopedResource(); defer { if ok { u.stopAccessingSecurityScopedResource() } }
            let n = (try? u.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0; guard n <= max else { throw Oops(text: "Файл слишком большой: \(n.bytes).", code: 0) }; return try Data(contentsOf: u) }.value
    }
    /// Большой файл не читаем в память, а копируем к себе
    static func copy(_ u: URL) async throws -> URL {
        try await Task.detached(priority: .userInitiated) { let ok = u.startAccessingSecurityScopedResource(); defer { if ok { u.stopAccessingSecurityScopedResource() } }
            let d = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString); try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true); let to = d.appendingPathComponent(u.lastPathComponent); try FileManager.default.copyItem(at: u, to: to); return to }.value
    }
    static func put(_ name: String, _ d: Data) throws -> URL { let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString); try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true); let u = dir.appendingPathComponent(name.components(separatedBy: CharacterSet(charactersIn: "/\\:")).joined()); try d.write(to: u); return u }
}
/// Собирает файл в фоне и открывает «Поделиться»
struct SaveButton: View {
    let title: String, name: String; var icon = "square.and.arrow.up"; let make: @Sendable () throws -> Data
    @State private var url: URL?; @State private var busy = false; @State private var bad: String?
    var body: some View {
        Button { busy = true; bad = nil; let m = make, n = name; Task { do { url = try await Task.detached(priority: .userInitiated) { try Files.put(n, m()) }.value } catch { bad = error.localizedDescription; Buzz.bad() }; busy = false } } label: { HStack { Label(title, systemImage: icon); if busy { Spacer(); ProgressView() } } }.disabled(busy)
            .sheet(isPresented: Binding(get: { url != nil }, set: { if !$0 { url = nil } })) { if let url { ShareSheet(url: url).presentationDetents([.medium, .large]) } }
        if let bad { Text(bad).font(.subheadline).foregroundStyle(.red) }
    }
}
/// Готовый текст: посмотреть, скопировать, сохранить файлом
struct Output: View {
    let title: String, text: String, name: String; var note: String?
    var body: some View { Section {
        HStack { CopyButton(text: text); Spacer(); SaveButton(title: "Файл", name: name) { Data(text.utf8) }.labelStyle(.titleAndIcon) }.buttonStyle(.borderless)
        ScrollView(.horizontal, showsIndicators: false) { Text(text.count > 20_000 ? String(text.prefix(20_000)) + "\n… дальше в файле" : text).font(.footnote.monospaced()).textSelection(.enabled).padding(.vertical, 4) }
    } header: { Head(title) } footer: { if let note { Text(note) } } }
}
struct CheckRow: View { let c: Check
    var body: some View { HStack(alignment: .top, spacing: 12) {
        Image(systemName: c.level == .pass ? "checkmark.circle.fill" : c.level == .warn ? "exclamationmark.circle.fill" : "xmark.circle.fill").font(.title3).foregroundStyle(c.level == .pass ? Color.green : c.level == .warn ? .orange : .red).accessibilityLabel(c.level == .pass ? "В порядке" : c.level == .warn ? "Внимание" : "Ошибка")
        VStack(alignment: .leading, spacing: 4) { Text(c.title).fontWeight(.medium); if !c.text.isEmpty { Text(c.text).font(.subheadline).foregroundStyle(Color(.secondaryLabel)) }; if let f = c.fix { Text(f).font(.subheadline) } }
    }.padding(.vertical, 3).accessibilityElement(children: .combine) }
}
struct Verdict: View { let ok: Bool?, title: String, text: String
    var body: some View { HStack(alignment: .top, spacing: 14) { Image(systemName: ok == true ? "checkmark.seal.fill" : ok == false ? "exclamationmark.triangle.fill" : "info.circle.fill").font(.title2).foregroundStyle(ok == true ? Color.green : ok == false ? .red : .orange).accessibilityHidden(true); VStack(alignment: .leading, spacing: 4) { Text(title).font(.headline); Text(text).font(.subheadline).foregroundStyle(Color(.secondaryLabel)) } }.padding(.vertical, 6) }
}
struct FileRow: View { let title: String; var icon = "folder.fill"; let types: [UTType]; var many = false; let done: ([URL]) -> Void; @State private var on = false
    var body: some View { Button { on = true } label: { Label(title, systemImage: icon) }.fileImporter(isPresented: $on, allowedContentTypes: types, allowsMultipleSelection: many) { if case .success(let l) = $0, !l.isEmpty { done(l) } } }
}
extension UTType { static let ipa = UTType(filenameExtension: "ipa") ?? .data }
/// Одинаковый вид у всех инструментов
struct ToolForm<C: View>: View { var intro = false; @ViewBuilder let content: C; @Environment(\.tool) private var tool
    var body: some View { Form { if intro, let t = Self.about(tool) { Section { VStack(spacing: 14) { Image(systemName: t.0).font(.system(size: 30, weight: .semibold)).foregroundStyle(.white).frame(width: 72, height: 72).background(Color.tone.gradient, in: RoundedRectangle(cornerRadius: 17, style: .continuous)).accessibilityHidden(true); Text(t.1).font(.headline).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true) }.frame(maxWidth: .infinity).padding(.vertical, 8).listRowBackground(Color.clear) } }; content }.scrollDismissesKeyboard(.interactively) }
    static func about(_ id: String) -> (String, String)? { switch id { case "ipa": return ("shippingbox.fill", "Узнайте до установки, что внутри и что не понравится App Store"); case "shots": return ("photo.artframe", "Рамка iPhone, фон и заголовок в точном размере App Store"); default: return toolGroups.flatMap(\.1).first { $0.id == id }.map { ($0.icon, $0.text) } } }
}
private struct ToolKey: EnvironmentKey { static let defaultValue = "" }
extension EnvironmentValues { var tool: String { get { self[ToolKey.self] } set { self[ToolKey.self] = newValue } } }
#if DEBUG
/// Примеры для снимков проверки: видно не пустой экран, а результат
enum Demo { static let on = ProcessInfo.processInfo.environment["CV_PUSH"]?.hasSuffix(":demo") == true
    static let text: [String: String] = ["Ответ сервера": "{\"id\": 1, \"user_name\": \"Аня\", \"tags\": [\"a\"]}", "JSON": "{\n  \"name\": \"Далия\",\n  \"level\": 3,\n}", "Журнал сборки": "/App/Home.swift:12:9: error: cannot find 'Lesson' in scope\n** BUILD FAILED **", "Отчёт о сбое": "Process:  Dalia [310]\nVersion:  1.0 (4)\nException Type:  EXC_BREAKPOINT (SIGTRAP)\n\nThread 0 Crashed:\n0  libswiftCore.dylib  _assertionFailure\n1  Dalia  HomeView.load() + 120\n", "Код SwiftUI": "Button { play() } label: {\n    Image(systemName: \"play\")\n}\nText(name).onTapGesture { open() }", "Код Swift": "struct Home: View {\nvar body: some View {\nText(\"Привет\")\n.font(.title)\n}\n}", "Было": "let a = 1\nlet b = 2\nprint(a)", "Стало": "let a = 1\nlet b = 3\nprint(a + b)", "Основной язык": "\"hello\" = \"Hello, %@\";\n\"bye\" = \"Good bye\";", "Перевод": "\"hello\" = \"Привет\";", "Или вставьте текст": "<plist version=\"1.0\"><dict><key>CFBundleName</key><string>Далия</string><key>UIRequiresFullScreen</key><true/></dict></plist>"] }
#endif
struct Tip: View { let t: String; init(_ t: String) { self.t = t }; var body: some View { Text(t).font(.subheadline).foregroundStyle(Color(.secondaryLabel)) } }

struct ToolPage: View { let id: String
    static func name(_ id: String) -> String { ["ipa": "Проверка IPA", "shots": "Снимки для App Store"][id] ?? toolGroups.flatMap(\.1).first { $0.id == id }?.name ?? "Инструмент" }
    var body: some View { page.environment(\.tool, id).navigationTitle(Self.name(id)).navigationBarTitleDisplayMode(.inline) }
    @ViewBuilder private var page: some View {
        switch id {
        case "ipa": IPACheck(); case "shots": ShotStudio(); case "prompt": PromptTool(); case "project": ProjectTool(); case "perms": PermsTool(); case "codable": CodableTool(); case "scale": ScaleTool()
        case "log": LogTool(); case "crash": CrashTool(); case "json": JSONTool(); case "store": StoreTool(); case "strings": StringsTool(); case "icon": IconTool(); case "privacy": PrivacyTool(); case "size": SizeTool(); case "assets": AssetsTool(); case "a11y": AccessTool()
        case "deep": DeepTool(); case "universal": UniversalTool(); case "diff": DiffTool(); case "color": ColorTool(); case "swift": SwiftTool(); case "device": DeviceTool(); case "plist": PlistTool()
        default: Empty_(icon: "wrench.and.screwdriver", title: "Инструмента нет", text: "Обновите приложение.") }
    }
}

// MARK: новое приложение
private struct IOSPicker: View { @Binding var v: String; var body: some View { Picker("Самая старая iOS", selection: $v) { ForEach(["16.0", "17.0", "18.0", "26.0"], id: \.self) { Text("iOS \($0.replacingOccurrences(of: ".0", with: ""))").tag($0) } } } }
private struct PermRows: View { @Binding var p: [String: String]
    var body: some View { ForEach(Make.perms) { x in
        Toggle(x.name, isOn: Binding(get: { p[x.id] != nil }, set: { v in withAnimation { p[x.id] = v ? x.hint : nil } }))
        if p[x.id] != nil { TextField("Зачем это нужно", text: Binding(get: { p[x.id] ?? "" }, set: { p[x.id] = $0 }), axis: .vertical).font(.subheadline).foregroundStyle(Color(.secondaryLabel)) } } }
}
private struct PromptTool: View { @State private var o = Make.Idea()
    var body: some View { ToolForm {
        Section { TextField("Записывает тренировки и показывает, сколько я занимался за месяц", text: $o.idea, axis: .vertical).lineLimit(3...8) } header: { Head("Что делает приложение") }
        Section { TextField("Список тренировок\nНовая тренировка\nСтатистика", text: $o.screens, axis: .vertical).lineLimit(3...8) } header: { Head("Какие нужны экраны") }
        Section { TextField("Название, можно не заполнять", text: $o.name); Picker("Вид", selection: $o.look) { ForEach(Make.looks, id: \.self) { Text($0.components(separatedBy: ":")[0]).tag($0) } }; Picker("Данные", selection: $o.data) { Text("Хранить на iPhone").tag(1); Text("Из интернета").tag(2); Text("Не нужны").tag(0) }; IOSPicker(v: $o.ios) } header: { Head("Подробности") }
        if o.idea.trimmed.isEmpty { Section { Tip("Опишите идею в одном-двух предложениях, и здесь появится готовое задание.") } } else { Output(title: "Задание для ИИ", text: Make.prompt(o), name: "Задание.txt", note: "Отправьте его в ChatGPT или Claude. Ответ вставьте в приложение на экране «ИИ» вашего проекта.") }
    } }
}
private struct ProjectTool: View { @State private var o = Make.Setup(); @State private var p: [String: String] = [:]
    var body: some View { let bad = Make.badBundle(o.bundle), ver = Make.badVersion(o.version); ToolForm {
        Section { TextField("Название под значком", text: $o.name).change(of: o.name) { _, v in if v.count > 30 { o.name = String(v.prefix(30)) } } } header: { Head("Название под значком") }
        Section { TextField("com.ivan.notes", text: $o.bundle).autocorrectionDisabled().textInputAutocapitalization(.never).keyboardType(.asciiCapable) } header: { Head("Идентификатор") } footer: { Text(bad ? "Нужны латинские буквы, цифры и хотя бы одна точка: com.ivan.notes" : "Уникальный адрес приложения. Потом его лучше не менять.").foregroundStyle(bad ? Color.red : Color(.secondaryLabel)) }
        Section { HStack { Text("Версия"); Spacer(); TextField("1.0", text: $o.version).multilineTextAlignment(.trailing).keyboardType(.decimalPad).foregroundStyle(ver ? Color.red : .primary) }; IOSPicker(v: $o.ios); Toggle("Работает и на iPad", isOn: $o.ipad); Toggle("Есть своя иконка AppIcon", isOn: $o.icon) }
        Section { PermRows(p: $p) } header: { Head("Что приложение попросит") }
        if bad || ver { Section { Tip("Исправьте красное поле, и файл появится здесь.") } } else { Output(title: "project.yml", text: Make.project(o, Make.chosen(p)), name: "project.yml", note: "Положите файл в корень проекта, а код в папку App.") }
    } }
}
private struct PermsTool: View { @State private var p = ["camera": Make.perms[0].hint]
    var body: some View { let l = Make.chosen(p); ToolForm {
        Section { PermRows(p: $p) } header: { Head("К чему нужен доступ") } footer: { Text("Без такого текста приложение закроется, как только попросит доступ. Пишите честно, зачем он нужен: общие слова Apple не принимает.") }
        if !l.isEmpty { Output(title: "Для Info.plist", text: Make.plist(l), name: "permissions.txt"); Output(title: "Для project.yml", text: Make.yml(l), name: "permissions.yml", note: "Вставьте в раздел settings.") }
    } }
}
private struct CodableTool: View { @State private var src = ""; @State private var root = "Response"
    var body: some View { ToolForm {
        CodeBox(title: "Ответ сервера", hint: "{\"id\": 1, \"user_name\": \"Аня\"}", text: $src, types: [.json, .plainText])
        Section { TextField("Response", text: $root).autocorrectionDisabled().textInputAutocapitalization(.never) } header: { Head("Имя главной модели") }
        if !src.trimmed.isEmpty { switch Result(catching: { try Make.models(JSON.parse(src), root: root) }) { case .success(let t): Output(title: "Модели Swift", text: t, name: "Models.swift", note: "Чем больше записей в примере, тем точнее модели. Поля, которых бывает нет, помечены знаком вопроса."); case .failure(let e): Section { Verdict(ok: false, title: "Не получилось", text: e.localizedDescription) } } }
    } }
}

// MARK: что-то сломалось
private struct LogTool: View { @State private var src = ""
    var body: some View { ToolForm {
        CodeBox(title: "Журнал сборки", hint: "Вставьте журнал из Xcode или терминала", text: $src, types: [.log, .plainText, .data])
        if !src.trimmed.isEmpty { let w = Look.why(src), l = Look.errors(src)
            Section { Verdict(ok: false, title: w.title, text: w.text) }
            Section { if l.isEmpty { Tip("Слова error в журнале нет.") } else { CopyButton(text: "Исправь ошибки сборки iOS-проекта:\n" + l.joined(separator: "\n"), title: "Скопировать для ИИ"); ForEach(l.indices, id: \.self) { Text(l[$0].trimmed.prefix(400)).font(.footnote.monospaced()).textSelection(.enabled) } } } header: { Head("Строк с ошибкой: \(l.count)") } }
    } }
}
private struct CrashTool: View { @State private var src = ""
    var body: some View { ToolForm {
        CodeBox(title: "Отчёт о сбое", hint: "Вставьте текст отчёта или выберите файл .ips", text: $src, types: [.data, .plainText])
        if src.isEmpty { Section { Tip("Где взять отчёт на iPhone: Настройки, «Конфиденциальность и безопасность», «Аналитика и улучшения», «Данные аналитики». Откройте файл с именем приложения и нажмите «Поделиться».") } }
        else if let r = Look.crash(src) {
            Section { Verdict(ok: false, title: r.title, text: r.text) }
            if !r.head.isEmpty { Section { ForEach(r.head.indices, id: \.self) { LabeledContent(r.head[$0].0, value: r.head[$0].1) } } }
            if !r.frames.isEmpty { Section { CopyButton(text: "Приложение закрылось само. Найди причину и исправь код.\n\(r.title)\n\(r.frames.joined(separator: "\n"))", title: "Скопировать для ИИ"); ScrollView(.horizontal, showsIndicators: false) { Text(r.frames.joined(separator: "\n")).font(.footnote.monospaced()).textSelection(.enabled) } } header: { Head("Где произошло") } }
        } else { Section { Verdict(ok: nil, title: "Это не похоже на отчёт", text: "Нужен отчёт о сбое iOS: файл .ips или .crash.") } }
    } }
}
private struct JSONTool: View { @State private var src = ""
    var body: some View { ToolForm {
        CodeBox(title: "JSON", hint: "{\"name\": \"Coder Verifure\"}", text: $src, types: [.json, .plainText])
        if !src.trimmed.isEmpty { switch Result(catching: { try JSON.parse(src) }) {
            case .success(let v): Section { Verdict(ok: true, title: "Ошибок нет", text: "Ниже тот же JSON с отступами.") }; Output(title: "Результат", text: v.pretty(), name: "data.json")
            case .failure(let e): let b = e as? JSON.Bad; Section { Verdict(ok: false, title: b.map { "Строка \($0.line), символ \($0.col)" } ?? "Ошибка", text: b?.what ?? e.localizedDescription); if let n = b?.near, !n.isEmpty { LabeledContent("Рядом") { Text(n).font(.footnote.monospaced()) } } } } }
    } }
}

// MARK: перед App Store
private struct StoreTool: View { @State private var v = ["", "", "", "", ""]
    private let f: [(String, Int, String)] = [("Название", 30, ""), ("Подзаголовок", 30, ""), ("Ключевые слова", 100, "Через запятую и без пробелов."), ("Рекламный текст", 170, "Его можно менять без новой версии."), ("Описание", 4000, "")]
    var body: some View { let l = Make.store(name: v[0], sub: v[1], keys: v[2], promo: v[3], desc: v[4]); ToolForm {
        if !l.isEmpty { Section { ForEach(l) { CheckRow(c: $0) } } }
        ForEach(f.indices, id: \.self) { i in let n = v[i].count, over = n > f[i].1; Section { TextField(f[i].0, text: $v[i], axis: .vertical).lineLimit(i > 2 ? 3...12 : 1...4) } header: { HStack { Head(f[i].0); Spacer(); Text("\(n) из \(String(f[i].1))").monospacedDigit().foregroundStyle(over ? Color.red : Color(.secondaryLabel)).textCase(nil) } } footer: { if !f[i].2.isEmpty { Text(f[i].2) } } }
    } }
}
private struct StringsTool: View { @State private var a = ""; @State private var b = ""
    var body: some View { ToolForm { CodeBox(title: "Основной язык", hint: "\"hello\" = \"Hello, %@\";", text: $a, types: [.data, .plainText], rows: 5); CodeBox(title: "Перевод", hint: "\"hello\" = \"Привет, %@\";", text: $b, types: [.data, .plainText], rows: 5)
        if !a.trimmed.isEmpty, !b.trimmed.isEmpty { Section { ForEach(Make.compare(a, b)) { CheckRow(c: $0) } } header: { Head("Результат") } } } }
}
private struct PrivacyTool: View { @State private var m: Any?; @State private var name = ""; @State private var uses: Set<String>?; @State private var n = 0; @State private var bad: String?
    var body: some View { ToolForm(intro: true) {
        Section { FileRow(title: name.isEmpty ? "Выбрать PrivacyInfo.xcprivacy" : name, icon: "hand.raised.fill", types: [.data, .propertyList]) { l in go { let d = try await Files.load(l[0], max: 2_000_000); m = try Plist.read(d); name = l[0].lastPathComponent } }
            FileRow(title: n > 0 ? "Файлов кода: \(n)" : "Добавить код для сверки", icon: "curlybraces", types: [.swiftSource, .objectiveCSource, .zip], many: true) { l in go { let r = try await Self.scan(l); uses = r.0; n = r.1 } } } footer: { Text("Подойдут файлы Swift или ZIP всего проекта. Они остаются на iPhone.") }
        if let bad { Section { Verdict(ok: false, title: "Не получилось", text: bad) } }
        if m != nil || uses != nil { let l = Privacy.check(m ?? Dict(), uses: uses ?? []); Section { ForEach(l) { CheckRow(c: $0) }; if l.isEmpty { Verdict(ok: true, title: "Всё в порядке", text: "Код и манифест совпадают.") } } header: { Head("Результат") } footer: { if m == nil { Text("Манифест не выбран: сверяем код с пустым.") } } }
        if let u = uses, m == nil, !u.isEmpty { Output(title: "Готовый манифест", text: Self.draft(u), name: "PrivacyInfo.xcprivacy", note: "Положите файл в папку App. Проверьте коды причин: мы ставим самый частый.") }
    } }
    private func go(_ f: @escaping () async throws -> Void) { bad = nil; Task { do { try await f() } catch { bad = error.localizedDescription } } }
    private nonisolated static func scan(_ l: [URL]) async throws -> (Set<String>, Int) { var u = Set<String>(), n = 0
        for f in l { let d = try await Files.load(f, max: 200_000_000); if f.pathExtension.lowercased() == "zip" { let r = try await Task.detached { let z = try ZipBox(d); var u = Set<String>(), n = 0; for e in z.items where e.name.has(#"\.(swift|m|mm)$"#) && !e.name.hasPrefix("__MACOSX") && e.size < 2_000_000 && n < 3000 { u.formUnion(Privacy.used(code: String(decoding: try z.read(e), as: UTF8.self))); n += 1 }; return (u, n) }.value; u.formUnion(r.0); n += r.1 } else { u.formUnion(Privacy.used(code: String(decoding: d, as: UTF8.self))); n += 1 } }
        return (u, n) }
    private static func draft(_ u: Set<String>) -> String { "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\">\n<dict>\n  <key>NSPrivacyTracking</key>\n  <false/>\n  <key>NSPrivacyCollectedDataTypes</key>\n  <array/>\n  <key>NSPrivacyAccessedAPITypes</key>\n  <array>\n" + Privacy.all.filter { u.contains($0.key) }.map { "    <dict>\n      <key>NSPrivacyAccessedAPIType</key>\n      <string>\($0.key)</string>\n      <key>NSPrivacyAccessedAPITypeReasons</key>\n      <array><string>\($0.codes[0])</string></array>\n    </dict>\n" }.joined() + "  </array>\n</dict>\n</plist>\n" }
}
private struct AccessTool: View { @State private var src = ""
    var body: some View { ToolForm { CodeBox(title: "Код SwiftUI", hint: "Вставьте код экрана", text: $src, types: [.swiftSource, .plainText])
        if src.isEmpty { Section { Tip("Ищет частые проблемы для людей с VoiceOver и крупным шрифтом. Проверку на самом iPhone не заменяет.") } } else { let l = Look.access(src); Section { if l.isEmpty { Verdict(ok: true, title: "Частых проблем нет", text: "Включите VoiceOver и пройдите экран сами: это лучшая проверка.") }; ForEach(l) { CheckRow(c: $0) } } header: { Head("Нашли: \(l.count)") } } } }
}

// MARK: ссылки
private struct DeepTool: View { @State private var u = ""; @State private var said: String?
    var body: some View { let s = u.trimmed, m = s.first(#"^([a-zA-Z][a-zA-Z0-9+.-]*)://([^/?#]*)([^?#]*)(\?[^#]*)?"#), bad = !s.isEmpty && (m == nil || m![1].has("(?i)^(https?|javascript|data|file|blob|about)$")); ToolForm(intro: true) {
        Section { TextField("myapp://profile/42?tab=photos", text: $u).autocorrectionDisabled().textInputAutocapitalization(.never).keyboardType(.URL) } header: { Head("Ссылка") } footer: { if bad { Text("Нужна ссылка со своей схемой, например myapp://page. Для https есть отдельный инструмент.").foregroundStyle(.red) } else { Text("Приложение должно стоять на этом iPhone.") } }
        if let m, !bad { Section { LabeledContent("Схема", value: m[1]); LabeledContent("Адрес", value: (m[2] + m[3]).isEmpty ? "Пусто" : m[2] + m[3]); ForEach(URLComponents(string: s)?.queryItems ?? [], id: \.self) { LabeledContent($0.name, value: $0.value ?? "") } } header: { Head("Из чего состоит") }
            Section { Button { if let x = URL(string: s) { UIApplication.shared.open(x) { said = $0 ? "Приложение открылось." : "Не открылось. Схема \(m[1]) не указана в Info.plist (CFBundleURLTypes), или приложение не установлено." } } else { said = "В ссылке есть недопустимые знаки." } } label: { Label("Открыть в приложении", systemImage: "arrow.up.forward.app") }; CopyButton(text: "xcrun simctl openurl booted \"\(s)\"", title: "Команда для симулятора") } footer: { if let said { Text(said) } } }
    } }
}
private struct UniversalTool: View { @State private var host = ""; @State private var app = ""; @State private var list: [Check] = []; @State private var raw = ""; @State private var busy = false; @State private var bad: String?
    var body: some View { ToolForm(intro: true) {
        Section { TextField("example.com", text: $host).keyboardType(.URL); TextField("Bundle ID, если есть", text: $app) } header: { Head("Сайт") } footer: { Text("Спросим у сайта файл apple-app-site-association. Нужен интернет.") }.autocorrectionDisabled().textInputAutocapitalization(.never)
        Section { Button { Task { await go() } } label: { HStack { Label("Проверить", systemImage: "checkmark.shield"); if busy { Spacer(); ProgressView() } } }.disabled(busy || clean.isEmpty) }
        if let bad { Section { Verdict(ok: false, title: "Не получилось", text: bad) } }
        if !list.isEmpty { Section { ForEach(list) { CheckRow(c: $0) } } header: { Head("Результат") } }; if !raw.isEmpty { Output(title: "Файл", text: raw, name: "apple-app-site-association.json") }
    } }
    private var clean: String { host.trimmed.swap("(?i)^https?://", "").components(separatedBy: "/")[0].lowercased() }
    /// Перенаправление Apple не принимает, поэтому за ним не идём
    private final class Stay: NSObject, URLSessionTaskDelegate { func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest q: URLRequest) async -> URLRequest? { nil } }
    @MainActor private func go() async {
        guard clean.has(#"^[a-z0-9-]+(\.[a-z0-9-]+)+$"#) else { bad = "Напишите адрес сайта, например example.com."; return }
        busy = true; bad = nil; list = []; raw = ""; defer { busy = false }; var out: [Check] = [], text: String?; func add(_ l: Check.Level, _ t: String, _ x: String, _ f: String? = nil) { out.append(Check(level: l, title: t, text: x, fix: f)) }
        let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 15; let net = URLSession(configuration: c, delegate: Stay(), delegateQueue: nil); defer { net.finishTasksAndInvalidate() }
        for p in ["/.well-known/apple-app-site-association", "/apple-app-site-association"] {
            guard let u = URL(string: "https://\(clean)\(p)") else { continue }; let r = try? await net.data(from: u), code = (r?.1 as? HTTPURLResponse)?.statusCode ?? 0
            if code == 200, let d = r?.0 { let type = (r?.1 as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Type") ?? ""; out = []; add(.pass, "Файл найден", p); add(type.contains("json") ? .pass : .warn, "Тип файла", type.isEmpty ? "Не указан" : type, type.contains("json") ? nil : "Отдавайте файл как application/json."); text = String(decoding: d.prefix(128_000), as: UTF8.self); break }
            add(.fail, p, (300..<400).contains(code) ? "Сайт перенаправляет на другой адрес, Apple такое не принимает." : code > 0 ? "Сайт ответил ошибкой \(code)." : "Сайт не ответил по https.", "Положите файл по этому адресу без перенаправлений.") }
        if let text { raw = text
            if let j = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? Dict { let det = (j["applinks"] as? Dict)?["details"], ids: [String] = (det as? [Dict])?.flatMap { ($0["appIDs"] as? [String]) ?? [($0["appID"] as? String)].compactMap { $0 } } ?? (det as? Dict).map { Array($0.keys) } ?? []
                if ids.isEmpty { add(.fail, "Нет приложений", "В applinks.details не указано ни одного приложения.", "Добавьте appIDs вида TEAMID.com.ivan.shop.") } else { add(.pass, "Приложения указаны", ids.joined(separator: ", ")) }
                for x in ids where !x.has(#"^[A-Z0-9]{10}\.."#) { add(.fail, "Неверный App ID", x, "Впереди должен быть код команды из 10 символов.") }
                let a = app.trimmed; if !a.isEmpty, !ids.isEmpty { let ok = ids.contains { $0 == a || $0.dropFirst(11) == a }; add(ok ? .pass : .fail, "Ваше приложение", a, ok ? nil : "Его нет в списке, ссылки открываться не будут.") }
            } else { add(.fail, "Файл повреждён", "Это не JSON.") } }
        list = out
    }
}

// MARK: код и дизайн
private struct DiffTool: View { @State private var a = ""; @State private var b = ""
    var body: some View { ToolForm { CodeBox(title: "Было", hint: "Вставьте старый текст", text: $a, rows: 5); CodeBox(title: "Стало", hint: "Вставьте новый текст", text: $b, rows: 5)
        if !a.isEmpty, !b.isEmpty { if a.count + b.count > 300_000 { Section { Tip("Текст слишком большой, сравните по частям.") } } else { let d = Make.diff(a, b)
            Section { ForEach(d.rows.prefix(1500)) { r in Text("\(String(r.kind)) \(r.text)").font(.footnote.monospaced()).foregroundStyle(r.kind == "…" ? Color(.secondaryLabel) : .primary).listRowBackground(r.kind == "+" ? Color.green.opacity(0.16) : r.kind == "-" ? Color.red.opacity(0.14) : Color.card).listRowSeparator(.hidden).listRowInsets(EdgeInsets(top: 2, leading: 14, bottom: 2, trailing: 10)) } } header: { Head(d.plus + d.minus == 0 ? "Тексты одинаковые" : "Добавлено: \(d.plus), убрано: \(d.minus)") }.environment(\.defaultMinListRowHeight, 10) } } } }
}
private struct ColorTool: View { @State private var bg = Color(red: 0.04, green: 0.48, blue: 1); @State private var ink = Color.white
    static func rgb(_ c: Color) -> [Double] { var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0; UIColor(c).getRed(&r, green: &g, blue: &b, alpha: &a); return [r, g, b].map { min(1, max(0, Double($0))) } }
    static func hex(_ c: Color) -> String { "#" + rgb(c).map { String(format: "%02X", Int(($0 * 255).rounded())) }.joined() }
    private func field(_ t: String, _ c: Binding<Color>) -> some View { HexField(title: t, color: c) }
    private struct HexField: View { let title: String; @Binding var color: Color; @State private var s = ""; @FocusState private var on: Bool
        var body: some View { HStack { ColorPicker(title, selection: $color, supportsOpacity: false); TextField("#0A7AFF", text: $s).font(.body.monospaced()).frame(width: 96).multilineTextAlignment(.trailing).textInputAutocapitalization(.characters).autocorrectionDisabled().focused($on) }.onAppear { s = ColorTool.hex(color) }.change(of: color) { _, v in if !on { s = ColorTool.hex(v) } }
            .change(of: s) { _, v in let h = v.replacingOccurrences(of: "#", with: ""); if on, h.count == 6, let n = Int(h, radix: 16) { color = Color(red: Double(n >> 16 & 255) / 255, green: Double(n >> 8 & 255) / 255, blue: Double(n & 255) / 255) } } }
    }
    var body: some View { let r = Self.rgb(bg), k = Look.contrast(r, Self.rgb(ink)), f = r.map { String(format: "%.3f", $0) }; ToolForm {
        Section { VStack(alignment: .leading, spacing: 6) { Text("Пример текста").font(.title2.bold()); Text("Так выглядит обычный текст на этом фоне.") }.foregroundStyle(ink).frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 22).listRowBackground(bg) }
        Section { field("Фон", $bg); field("Текст", $ink) }
        Section { Verdict(ok: k >= 4.5 ? true : k >= 3 ? nil : false, title: "Контраст \(String(format: "%.1f", k)) : 1", text: k >= 4.5 ? "Читается хорошо." : k >= 3 ? "Годится только для крупного текста." : "Плохо читается.") }
        Section { ForEach([("SwiftUI", "Color(red: \(f[0]), green: \(f[1]), blue: \(f[2]))"), ("UIKit", "UIColor(red: \(f[0]), green: \(f[1]), blue: \(f[2]), alpha: 1)"), ("HEX", Self.hex(bg))], id: \.0) { x in VStack(alignment: .leading, spacing: 8) { Text(x.0).font(.subheadline).foregroundStyle(Color(.secondaryLabel)); Text(x.1).font(.footnote.monospaced()).textSelection(.enabled); CopyButton(text: x.1).buttonStyle(.borderless) }.padding(.vertical, 4) } } header: { Head("Код цвета фона") }
    } }
}
private struct SwiftTool: View { @State private var src = ""
    var body: some View { ToolForm { CodeBox(title: "Код Swift", hint: "Вставьте код из чата", text: $src, types: [.swiftSource, .plainText]); if src.trimmed.isEmpty { Section { Tip("Выравнивает отступы и убирает лишние пустые строки. Сам код не меняет.") } } else { Output(title: "Ровный код", text: Look.swift(src), name: "Code.swift") } } }
}
private struct PlistTool: View { @State private var src = ""; @State private var out: String?; @State private var bad: String?
    var body: some View { ToolForm(intro: true) { Section { FileRow(title: "Выбрать plist", icon: "list.bullet.rectangle", types: [.data, .propertyList]) { l in Task { do { show(try await Files.load(l[0], max: 20_000_000)) } catch { bad = error.localizedDescription } } } } footer: { Text("Обычный или двоичный. Подойдут и .entitlements, и .xcprivacy.") }
        CodeBox(title: "Или вставьте текст", hint: "<?xml version=\"1.0\"…", text: $src, types: [], rows: 5).change(of: src) { _, v in if v.trimmed.isEmpty { out = nil; bad = nil } else { show(Data(v.trimmed.utf8)) } }
        if let bad { Section { Verdict(ok: false, title: "Не читается", text: bad) } }; if let out { Output(title: "Содержимое", text: out, name: "plist.json") } } }
    private func show(_ d: Data) { do { out = Plist.show(try Plist.read(d)); bad = nil } catch { out = nil; bad = error.localizedDescription } }
}
/// Чужой сайт внутри рамки нужного размера: здесь браузер и есть сам инструмент
private struct DeviceTool: View { @State private var url = ""; @State private var go: URL?; @State private var i = 0; @State private var side = false; @State private var bad = false
    private let all: [(String, CGFloat, CGFloat)] = [("iPhone 17 Pro", 402, 874), ("iPhone 17 Pro Max", 440, 956), ("iPhone Air", 420, 912), ("iPhone 16e", 390, 844), ("iPhone SE", 375, 667), ("iPad 11″", 834, 1194)]
    var body: some View { let w = side ? all[i].2 : all[i].1, h = side ? all[i].1 : all[i].2; VStack(spacing: 14) {
        VStack(spacing: 12) { HStack { TextField("https://", text: $url).keyboardType(.URL).autocorrectionDisabled().textInputAutocapitalization(.never).submitLabel(.go).onSubmit(open); Button("Открыть", action: open).buttonStyle(.borderedProminent).buttonBorderShape(.capsule) }; HStack { Picker("Устройство", selection: $i) { ForEach(all.indices, id: \.self) { Text(all[$0].0).tag($0) } }.labelsHidden().fixedSize(); Spacer(); Text("\(Int(w))×\(Int(h))").monospacedDigit().foregroundStyle(Color(.secondaryLabel)); Button { withAnimation { side.toggle() } } label: { Image(systemName: "rotate.right") }.accessibilityLabel("Повернуть") }; if bad { Text("Адрес должен начинаться с https://").font(.subheadline).foregroundStyle(.red) } }.panel()
        GeometryReader { g in let k = min(1, (g.size.width - 16) / w, (g.size.height - 16) / h)
            Group { if let go { Site(url: go) } else { Empty_(icon: "iphone", title: "Введите адрес сайта", text: "Покажем его в размере выбранного экрана.") } }.frame(width: w, height: h).background(Color(.systemBackground)).clipShape(RoundedRectangle(cornerRadius: 34, style: .continuous)).overlay(RoundedRectangle(cornerRadius: 34, style: .continuous).strokeBorder(Color(.systemGray3), lineWidth: 5)).scaleEffect(k).position(x: g.size.width / 2, y: g.size.height / 2) }
    }.padding(16).background(Color.ground) }
    private func open() { let s = url.trimmed, f = s.has("(?i)^https?://") ? s : "https://" + s; if let u = URL(string: f), u.scheme?.lowercased() == "https", u.host() != nil { go = u; url = f; bad = false } else { bad = true } }
    private struct Site: UIViewRepresentable { let url: URL
        func makeUIView(context: Context) -> WKWebView { let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); return WKWebView(frame: .zero, configuration: c) }
        func updateUIView(_ v: WKWebView, context: Context) { if context.coordinator.last != url { context.coordinator.last = url; v.load(URLRequest(url: url)) } }
        final class Box { var last: URL? }; func makeCoordinator() -> Box { Box() } }
}
