import Foundation

// Вся логика инструментов: только Foundation, без сети. Её же отдельно проверяет test/kit.swift

/// Короткие регулярные выражения
extension String {
    func has(_ rx: String) -> Bool { range(of: rx, options: .regularExpression) != nil }
    /// Все совпадения вместе со скобками: [0] совпадение целиком, дальше группы
    func all(_ rx: String, _ o: NSRegularExpression.Options = []) -> [[String]] {
        guard let r = try? NSRegularExpression(pattern: rx, options: o) else { return [] }; let s = self as NSString
        return r.matches(in: self, range: NSRange(location: 0, length: s.length)).map { m in (0..<m.numberOfRanges).map { m.range(at: $0).location == NSNotFound ? "" : s.substring(with: m.range(at: $0)) } }
    }
    func first(_ rx: String, _ o: NSRegularExpression.Options = []) -> [String]? { all(rx, o).first }
    func swap(_ rx: String, _ to: String) -> String { replacingOccurrences(of: rx, with: to, options: .regularExpression) }
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
    var lines: [String] { replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n") }
}
struct Check: Identifiable, Hashable {
    enum Level: Int { case fail, warn, pass }
    enum Group: String, CaseIterable { case tech = "Техническая часть", sign = "Подпись", store = "Требования App Store" }
    var id = UUID(); var group = Group.tech; let level: Level; let title: String; var text = ""; var fix: String?
}

// MARK: JSON. Свой разбор: помнит порядок полей и точно знает, где ошибка
indirect enum JSON: Equatable {
    case null, bool(Bool), num(String), str(String), arr([JSON]), obj([Field])
    struct Field: Equatable { let k: String; let v: JSON }
    struct Bad: LocalizedError { let line, col: Int; let what, near: String; var errorDescription: String? { "Ошибка в строке \(line), символ \(col). \(what)\(near.isEmpty ? "" : " Рядом: \(near)")" } }
    static func parse(_ s: String) throws -> JSON { var p = Reader(b: Array(s.utf8)); p.space(); let v = try p.value(0); p.space(); if p.i < p.b.count { throw p.bad("После конца есть лишний текст.") }; return v }
    static func quote(_ s: String) -> String {
        var o = "\""; for u in s.unicodeScalars { switch u { case "\"": o += "\\\""; case "\\": o += "\\\\"; case "\n": o += "\\n"; case "\r": o += "\\r"; case "\t": o += "\\t"; default: if u.value < 32 { o += String(format: "\\u%04x", u.value) } else { o.unicodeScalars.append(u) } } }; return o + "\""
    }
    func pretty(_ n: Int = 0) -> String {
        let a = String(repeating: "  ", count: n + 1), z = String(repeating: "  ", count: n)
        switch self {
        case .null: return "null"; case .bool(let b): return b ? "true" : "false"; case .num(let s): return s; case .str(let s): return Self.quote(s)
        case .arr(let l): return l.isEmpty ? "[]" : "[\n" + l.map { a + $0.pretty(n + 1) }.joined(separator: ",\n") + "\n\(z)]"
        case .obj(let l): return l.isEmpty ? "{}" : "{\n" + l.map { "\(a)\(Self.quote($0.k)): \($0.v.pretty(n + 1))" }.joined(separator: ",\n") + "\n\(z)}"
        }
    }
    private struct Reader {
        let b: [UInt8]; var i = 0
        func bad(_ w: String) -> Bad { let p = b.prefix(min(i, b.count)), line = p.reduce(1) { $0 + ($1 == 10 ? 1 : 0) }, start = (p.lastIndex(of: 10) ?? -1) + 1
            let near = String(decoding: b[max(0, i - 14)..<min(b.count, i + 14)], as: UTF8.self).replacingOccurrences(of: "\u{FFFD}", with: "").trimmed
            return Bad(line: line, col: String(decoding: b[min(start, p.count)..<p.count], as: UTF8.self).count + 1, what: w, near: near) }
        mutating func space() { while i < b.count, [32, 9, 10, 13].contains(b[i]) { i += 1 } }
        mutating func word(_ w: String, _ v: JSON) throws -> JSON { if b[i...].starts(with: w.utf8) { i += w.utf8.count; return v }; throw bad("Такого значения в JSON нет.") }
        mutating func value(_ d: Int) throws -> JSON {
            if d > 200 { throw bad("Слишком много вложений.") }; guard i < b.count else { throw bad("Текст закончился раньше времени: не хватает скобки или значения.") }
            switch b[i] {
            case 123: i += 1; space(); var l: [Field] = []; if i < b.count, b[i] == 125 { i += 1; return .obj(l) }
                while true { space(); guard i < b.count else { throw bad("Не закрыта скобка }.") }; if b[i] == 125 { throw bad("Лишняя запятая перед скобкой }.") }; guard b[i] == 34 else { throw bad("Имя поля должно быть в двойных кавычках.") }
                    let k = try string(); space(); guard i < b.count, b[i] == 58 else { throw bad("После имени поля нужно двоеточие.") }; i += 1; space(); let v = try value(d + 1); l.removeAll { $0.k == k }; l.append(.init(k: k, v: v)); space()
                    guard i < b.count else { throw bad("Не закрыта скобка }.") }; if b[i] == 44 { i += 1; continue }; if b[i] == 125 { i += 1; return .obj(l) }; throw bad("Между полями не хватает запятой.") }
            case 91: i += 1; space(); var l: [JSON] = []; if i < b.count, b[i] == 93 { i += 1; return .arr(l) }
                while true { space(); if i < b.count, b[i] == 93 { throw bad("Лишняя запятая перед скобкой ].") }; l.append(try value(d + 1)); space(); guard i < b.count else { throw bad("Не закрыта скобка ].") }
                    if b[i] == 44 { i += 1; continue }; if b[i] == 93 { i += 1; return .arr(l) }; throw bad("В списке не хватает запятой.") }
            case 34: return .str(try string()); case 116: return try word("true", .bool(true)); case 102: return try word("false", .bool(false)); case 110: return try word("null", .null)
            case 39: throw bad("Нужны двойные кавычки, а не одинарные.")
            default: let s = i; while i < b.count, b[i] == 45 || b[i] == 43 || b[i] == 46 || b[i] == 101 || b[i] == 69 || (48...57).contains(b[i]) { i += 1 }
                let t = String(decoding: b[s..<i], as: UTF8.self); guard t.has(#"^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$"#) else { i = s; throw bad("Такого значения в JSON нет. Проверьте кавычки.") }; return .num(t)
            }
        }
        mutating func string() throws -> String {
            i += 1; var o: [UInt8] = []; func hex(_ at: Int) -> UInt32? { at + 4 <= b.count ? UInt32(String(decoding: b[at..<(at + 4)], as: UTF8.self), radix: 16) : nil }
            while i < b.count { let c = b[i]
                if c == 34 { i += 1; return String(decoding: o, as: UTF8.self) }; if c == 10 { throw bad("Не закрыта кавычка.") }
                if c != 92 { o.append(c); i += 1; continue }; i += 1; guard i < b.count else { break }
                switch b[i] { case 110: o.append(10); case 116: o.append(9); case 114: o.append(13); case 98: o.append(8); case 102: o.append(12); case 34, 92, 47: o.append(b[i])
                case 117: guard var u = hex(i + 1) else { throw bad("После \\u нужны четыре знака.") }; i += 4
                    if (0xD800..<0xDC00).contains(u), i + 2 < b.count, b[i + 1] == 92, b[i + 2] == 117, let l = hex(i + 3), (0xDC00..<0xE000).contains(l) { u = 0x10000 + (u - 0xD800) << 10 + (l - 0xDC00); i += 6 }
                    o += Array(String(Character(Unicode.Scalar(u) ?? "\u{FFFD}")).utf8)
                default: throw bad("После обратной черты стоит неизвестный знак.") }; i += 1 }
            throw bad("Не закрыта кавычка.")
        }
    }
}

// MARK: заготовки
enum Make {
    struct Perm: Identifiable { let id, name, key, hint: String }
    static let perms: [Perm] = [
        .init(id: "camera", name: "Камера", key: "NSCameraUsageDescription", hint: "Камера нужна, чтобы сделать фото."),
        .init(id: "mic", name: "Микрофон", key: "NSMicrophoneUsageDescription", hint: "Микрофон нужен, чтобы записать звук."),
        .init(id: "photos", name: "Фото: смотреть", key: "NSPhotoLibraryUsageDescription", hint: "Доступ к фото нужен, чтобы выбрать снимок."),
        .init(id: "photosAdd", name: "Фото: сохранять", key: "NSPhotoLibraryAddUsageDescription", hint: "Доступ нужен, чтобы сохранить снимок в Фото."),
        .init(id: "location", name: "Местоположение", key: "NSLocationWhenInUseUsageDescription", hint: "Местоположение нужно, чтобы показать вас на карте."),
        .init(id: "contacts", name: "Контакты", key: "NSContactsUsageDescription", hint: "Контакты нужны, чтобы найти друзей."),
        .init(id: "calendar", name: "Календарь", key: "NSCalendarsFullAccessUsageDescription", hint: "Календарь нужен, чтобы добавить событие."),
        .init(id: "reminders", name: "Напоминания", key: "NSRemindersFullAccessUsageDescription", hint: "Доступ нужен, чтобы создать напоминание."),
        .init(id: "face", name: "Face ID", key: "NSFaceIDUsageDescription", hint: "Face ID нужен, чтобы открыть приложение."),
        .init(id: "bluetooth", name: "Bluetooth", key: "NSBluetoothAlwaysUsageDescription", hint: "Bluetooth нужен, чтобы найти устройство рядом."),
        .init(id: "network", name: "Локальная сеть", key: "NSLocalNetworkUsageDescription", hint: "Локальная сеть нужна, чтобы найти устройства дома."),
        .init(id: "motion", name: "Движение и шаги", key: "NSMotionUsageDescription", hint: "Данные о движении нужны, чтобы считать шаги."),
        .init(id: "speech", name: "Распознавание речи", key: "NSSpeechRecognitionUsageDescription", hint: "Распознавание нужно, чтобы превратить речь в текст."),
        .init(id: "track", name: "Слежение для рекламы", key: "NSUserTrackingUsageDescription", hint: "Нужно, чтобы показывать подходящую рекламу."),
    ]
    static func chosen(_ p: [String: String]) -> [(String, String)] { perms.compactMap { x in p[x.id].map { (x.key, $0.trimmed.isEmpty ? x.hint : $0.trimmed) } } }
    static func xml(_ s: String) -> String { s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;") }
    static func plist(_ l: [(String, String)]) -> String { l.map { "<key>\($0.0)</key>\n<string>\(xml($0.1))</string>" }.joined(separator: "\n") + "\n" }
    static func yml(_ l: [(String, String)]) -> String { l.map { "      INFOPLIST_KEY_\($0.0): \(JSON.quote($0.1))" }.joined(separator: "\n") + "\n" }
    struct Setup { var name = "Моё приложение", bundle = "com.example.app", ios = "17.0", version = "1.0", ipad = false, icon = false }
    static func badBundle(_ s: String) -> Bool { !s.has(#"^[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z0-9-]+)+$"#) }
    static func badVersion(_ s: String) -> Bool { !s.has(#"^\d+(\.\d+){0,2}$"#) }
    static func project(_ o: Setup, _ p: [(String, String)]) -> String {
        """
        name: App
        options:
          createIntermediateGroups: true
        targets:
          App:
            type: application
            platform: iOS
            deploymentTarget: \(JSON.quote(o.ios))
            sources: [App]
            settings:
              PRODUCT_BUNDLE_IDENTIFIER: \(o.bundle)
              INFOPLIST_KEY_CFBundleDisplayName: \(JSON.quote(o.name))
              GENERATE_INFOPLIST_FILE: YES
              INFOPLIST_KEY_UILaunchScreen_Generation: YES
              INFOPLIST_KEY_UIApplicationSceneManifest_Generation: YES
              INFOPLIST_KEY_ITSAppUsesNonExemptEncryption: NO

        """ + (o.icon ? "      ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon\n" : "") + "      MARKETING_VERSION: \(JSON.quote(o.version))\n      CURRENT_PROJECT_VERSION: \"1\"\n      SWIFT_VERSION: \"5.0\"\n      TARGETED_DEVICE_FAMILY: \"\(o.ipad ? "1,2" : "1")\"\n" + (p.isEmpty ? "" : yml(p))
    }

    // MARK: модели Swift из JSON
    private static let reserved = Set("associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as any catch false is nil super self throw throws true try".split(separator: " ").map(String.init))
    private static func words(_ s: String) -> [String] { s.swap("([a-z0-9])([A-Z])", "$1 $2").all("[A-Za-z0-9]+").map { $0[0] } }
    private static func camel(_ s: String) -> String { let n = words(s).enumerated().map { $0 == 0 ? $1.lowercased() : $1.prefix(1).uppercased() + $1.dropFirst().lowercased() }.joined(); return n.isEmpty ? "field" : n.first!.isNumber ? "_" + n : n }
    private static func type(_ s: String) -> String { let n = words(s).map { $0.prefix(1).uppercased() + $0.dropFirst() }.joined(); return n.isEmpty ? "Item" : n.first!.isNumber ? "T" + n : n }
    private static func one(_ s: String) -> String { s.has("(?i)ies$") ? s.dropLast(3) + "y" : s.has("(?i)(ss|us|is|news)$") ? s : s.has("(?i)s$") ? String(s.dropLast()) : s }
    static func models(_ json: JSON, root: String = "Response") throws -> String {
        var done: [String] = [], used: [String: String] = [:]
        func obj(_ list: [[JSON.Field]], _ want: String) throws -> String {
            var keys: [String] = []; for o in list { for f in o where !keys.contains(f.k) { keys.append(f.k) } }
            let sign = keys.sorted().joined(separator: "\u{1}"); var name = want, i = 2; while let u = used[name], u != sign { name = want + "\(i)"; i += 1 }
            if used[name] != nil { return name }; used[name] = sign; let slot = done.count; done.append(""); var seen = Set<String>(), rows: [(k: String, n: String, t: String)] = []
            for k in keys { var n = camel(k); while seen.contains(n) { n += "2" }; seen.insert(n); let v = list.map { o in o.first { $0.k == k }?.v ?? .null }; rows.append((k, n, try kind(v.filter { $0 != .null }, k) + (v.contains(.null) ? "?" : ""))) }
            func esc(_ n: String) -> String { reserved.contains(n) ? "`\(n)`" : n }
            let id = rows.contains { $0.n == "id" && !$0.t.hasSuffix("?") }, map = rows.contains { $0.n != $0.k }
            done[slot] = "struct \(name): Codable\(id ? ", Identifiable" : "") {\n" + rows.map { "    let \(esc($0.n)): \($0.t)" }.joined(separator: "\n") + (map ? "\n\n    enum CodingKeys: String, CodingKey {\n" + rows.map { "        case \(esc($0.n))\($0.n != $0.k ? " = \(JSON.quote($0.k))" : "")" }.joined(separator: "\n") + "\n    }" : "") + "\n}"
            return name
        }
        func kind(_ v: [JSON], _ key: String) throws -> String {
            var str = 0, bool = 0, num: [String] = [], arr: [[JSON]] = [], ob: [[JSON.Field]] = []
            for x in v { switch x { case .str: str += 1; case .bool: bool += 1; case .num(let n): num.append(n); case .arr(let a): arr.append(a); case .obj(let o): ob.append(o); case .null: break } }
            if v.isEmpty || str == v.count { return "String" }; if bool == v.count { return "Bool" }
            if num.count == v.count { return num.allSatisfy { $0.has(#"^-?\d+$"#) } ? "Int" : "Double" }
            if arr.count == v.count { let f = arr.flatMap { $0 }; return "[\(try kind(f.filter { $0 != .null }, one(key)))\(f.contains(.null) ? "?" : "")]" }
            if ob.count == v.count { return try obj(ob, type(key)) }
            throw Oops(text: "В поле «\(key)» лежат значения разных видов. Swift такое сам не разберёт: приведите их к одному виду.", code: 0)
        }
        var top: [[JSON.Field]] = [], list = false
        switch json { case .obj(let o): top = [o]; case .arr(let a): list = true; for x in a { guard case .obj(let o) = x else { top = []; break }; top.append(o) }; default: break }
        guard !top.isEmpty else { throw Oops(text: "Нужен JSON с объектом { } или списком объектов [ { } ].", code: 0) }
        let name = try obj(top, type(root))
        return "import Foundation\n\n\(done.joined(separator: "\n\n"))\n\n// Как прочитать:\n// let value = try JSONDecoder().decode(\(list ? "[\(name)]" : name).self, from: data)\n"
    }

    // MARK: задание для ИИ
    struct Idea { var name = "", idea = "", screens = "", look = Make.looks[0], ios = "17.0", data = 1 }
    static let looks = ["Как стандартные приложения Apple: системные цвета и шрифты", "Спокойно и просторно: много воздуха, один акцентный цвет", "Ярко и весело: крупные кнопки, живые цвета", "Строго и по делу: таблицы, мелкие отступы"]
    static func prompt(_ o: Idea) -> String {
        let ios = o.ios.replacingOccurrences(of: ".0", with: ""), data = ["Данные хранить не нужно.", "Данные хранить на iPhone через SwiftData, чтобы они не пропадали после закрытия.", "Данные загружать из интернета через URLSession. Покажи загрузку, ошибку и пустой список."][o.data], store = o.data == 1 && ios == "16" ? "Данные хранить на iPhone в файле JSON через Codable, чтобы они не пропадали после закрытия." : data
        return "Напиши приложение для iPhone на Swift и SwiftUI.\n\nНАЗВАНИЕ\n\(o.name.trimmed.isEmpty ? "Придумай короткое" : o.name.trimmed)\n\nЧТО ОНО ДЕЛАЕТ\n\(o.idea.trimmed)\n\(o.screens.trimmed.isEmpty ? "" : "\nЭКРАНЫ\n\(o.screens.trimmed)\n")\nВИД\n\(o.look)\n\nПРАВИЛА\n- iOS \(ios) и новее, только SwiftUI, без сторонних библиотек.\n- \(store)\n- Все надписи на русском. Поддержи тёмную тему, крупный шрифт и VoiceOver.\n- Каждый экран в отдельном файле внутри папки App. Точка входа App/MainApp.swift с @main.\n- Код должен собраться с первого раза: не используй функции, которых нет в iOS \(ios).\n- Не добавляй ключи и пароли в код.\n\nКАК ОТВЕТИТЬ\nДай каждый файл ЦЕЛИКОМ строго в таком виде, без сокращений:\n=== FILE: App/ContentView.swift ===\n```swift\nполный код файла\n```\nОтвет вставляется в проект автоматически.\n"
    }

    // MARK: тексты магазина
    static func store(name: String, sub: String, keys: String, promo: String, desc: String) -> [Check] {
        var out: [Check] = []; func add(_ l: Check.Level, _ t: String, _ x: String) { out.append(Check(group: .store, level: l, title: t, text: x)) }
        for (t, v, max) in [("Название", name, 30), ("Подзаголовок", sub, 30), ("Ключевые слова", keys, 100), ("Рекламный текст", promo, 170), ("Описание", desc, 4000)] where v.count > max { add(.fail, "\(t): лишних символов \(v.count - max)", "Можно до \(max).") }
        if !name.isEmpty, name.count < 2 { add(.fail, "Название слишком короткое", "Нужно хотя бы 2 символа.") }
        let k = keys.lowercased().components(separatedBy: CharacterSet(charactersIn: ",，")).map(\.trimmed).filter { !$0.isEmpty }, head = Set("\(name) \(sub)".lowercased().all(#"[\p{L}\p{N}]+"#).map { $0[0] })
        if keys.has(#",\s"#) { add(.warn, "Пробелы после запятых", "Они занимают место. Пишите слова через запятую без пробелов.") }
        var seen = Set<String>(), twice: [String] = []; for x in k where !seen.insert(x).inserted && !twice.contains(x) { twice.append(x) }
        if !twice.isEmpty { add(.warn, "Слова повторяются", twice.joined(separator: ", ")) }
        let inHead = k.filter { head.contains($0) }; if !inHead.isEmpty { add(.warn, "Эти слова уже есть в названии", "\(inHead.joined(separator: ", ")). Повторять их в ключевых словах не нужно.") }
        if [name, sub, keys, promo, desc].joined(separator: " ").has("(?i)android|google play|андроид|гугл плей") { add(.fail, "Упомянута другая платформа", "Apple отклоняет тексты про Android и Google Play.") }
        if "\(name) \(sub)".has(#"(?i)\b(beta|test|demo)\b|\bбета\b|\bдемо\b"#) { add(.warn, "Похоже на пробную версию", "Слова «бета» и «демо» в названии часто приводят к отказу.") }
        if desc.has("(?i)</?[a-z][^>]*>") { add(.warn, "В описании есть теги HTML", "App Store покажет их как обычный текст.") }
        if desc.has("(?i)lorem ipsum") { add(.fail, "В описании текст-заглушка", "Замените lorem ipsum настоящим описанием.") }
        if out.isEmpty, ![name, sub, keys, promo, desc].joined().isEmpty { add(.pass, "Всё помещается", "Явных ошибок не нашли.") }
        return out
    }

    // MARK: переводы
    static func strings(_ text: String) -> (keys: [String], map: [String: String], twice: [String], bad: [String]) {
        let s = NSMutableString(string: text); func blank(_ rx: String) -> [[String]] {
            let r = try! NSRegularExpression(pattern: rx), m = r.matches(in: s as String, range: NSRange(location: 0, length: s.length)); let got = m.map { x in (0..<x.numberOfRanges).map { s.substring(with: x.range(at: $0)) } }
            for x in m.reversed() { let old = s.substring(with: x.range); s.replaceCharacters(in: x.range, with: String(repeating: "\n", count: old.filter { $0 == "\n" }.count)) }; return got }
        _ = blank(#"/\*[\s\S]*?\*/"#); var keys: [String] = [], map: [String: String] = [:], twice: [String] = []
        for m in blank(#""((?:[^"\\]|\\[\s\S])*)"\s*=\s*"((?:[^"\\]|\\[\s\S])*)"\s*;"#) { if map[m[1]] != nil { twice.append(m[1]) } else { keys.append(m[1]) }; map[m[1]] = m[2] }
        let bad = (s as String).lines.enumerated().compactMap { i, l -> String? in let t = l.swap(#"^\s*//.*$"#, "").trimmed; return t.isEmpty ? nil : "Строка \(i + 1): \(t.prefix(80))" }
        return (keys, map, twice, bad)
    }
    static func compare(_ a: String, _ b: String) -> [Check] {
        let x = strings(a), y = strings(b); var out: [Check] = []
        func add(_ l: Check.Level, _ t: String, _ v: [String]) { if !v.isEmpty { out.append(Check(level: l, title: "\(t): \(v.count)", text: v.prefix(12).joined(separator: "\n") + (v.count > 12 ? "\nи ещё \(v.count - 12)" : ""))) } }
        func marks(_ s: String) -> [String] { s.all(#"%(\d+\$)?[-+0-9.]*(@|l{0,2}[dufxi]|s)"#).map { $0[0].swap(#"\d+\$"#, "") }.sorted() }
        for (n, z) in [("первом", x), ("втором", y)] { add(.fail, "Не читаются строки в \(n) файле", z.bad); add(.warn, "Повторяются ключи в \(n) файле", z.twice) }
        add(.fail, "Нет перевода во втором файле", x.keys.filter { y.map[$0] == nil }); add(.warn, "Лишние ключи во втором файле", y.keys.filter { x.map[$0] == nil })
        add(.fail, "Не совпадают подстановки вроде %@", x.keys.filter { k in y.map[k].map { marks($0) != marks(x.map[k]!) } ?? false })
        add(.warn, "Пустой перевод", y.keys.filter { y.map[$0]!.trimmed.isEmpty && !(x.map[$0] ?? "").trimmed.isEmpty })
        add(.warn, "Текст не переведён", x.keys.filter { x.map[$0]!.count > 3 && x.map[$0]!.has(#"\p{L}"#) && y.map[$0] == x.map[$0] })
        if out.isEmpty { out.append(Check(level: .pass, title: "Всё совпадает, строк: \(x.keys.count)")) }
        return out
    }

    // MARK: сравнение текстов
    struct Line: Identifiable { let id: Int; let kind: Character; let text: String }
    static func diff(_ a: String, _ b: String) -> (rows: [Line], plus: Int, minus: Int) {
        let x = a.lines, y = b.lines, d = y.difference(from: x); var gone = Set<Int>(), new = Set<Int>()
        for c in d { switch c { case .remove(let i, _, _): gone.insert(i); case .insert(let i, _, _): new.insert(i) } }
        var i = 0, j = 0, l: [(Character, String)] = []
        while i < x.count || j < y.count { if i < x.count, gone.contains(i) { l.append(("-", x[i])); i += 1 } else if j < y.count, new.contains(j) { l.append(("+", y[j])); j += 1 } else if i < x.count { l.append((" ", x[i])); i += 1; j += 1 } else { break } }
        var out: [(Character, String)] = [], same: [(Character, String)] = []
        func flush() { if same.count > 8 { out += same.prefix(3); out.append(("…", "ещё \(same.count - 6) без изменений")); out += same.suffix(3) } else { out += same }; same = [] }
        for r in l { if r.0 == " " { same.append(r) } else { flush(); out.append(r) } }; flush()
        return (out.enumerated().map { Line(id: $0, kind: $1.0, text: $1.1) }, new.count, gone.count)
    }
}

// MARK: разбор кода, журналов и отчётов
enum Look {
    static func swift(_ src: String, step: Int = 4) -> String {
        var depth = 0, block = false, str = false; let open: Set<Character> = ["{", "(", "["], close: Set<Character> = ["}", ")", "]"]
        let rows = src.replacingOccurrences(of: "\r", with: "").components(separatedBy: "\n").map { raw -> String in
            if str { if raw.contains("\"\"\"") { str = false }; return raw }
            let line = raw.trimmed, c = Array(line); var bare: [Character] = [], q = false, i = 0; func at(_ k: Int, _ s: String) -> Bool { let p = Array(s); return k + p.count <= c.count && Array(c[k..<(k + p.count)]) == p }
            while i < c.count {
                if block { if at(i, "*/") { block = false; i += 1 }; i += 1; continue }
                if !q, at(i, "\"\"\"") { var e = i + 3; while e < c.count, !at(e, "\"\"\"") { e += 1 }; if e >= c.count { str = true; break }; i = e + 3; continue }
                if !q, at(i, "//") { break }; if !q, at(i, "/*") { block = true; i += 2; continue }
                if q, c[i] == "\\" { i += 2; continue }; if c[i] == "\"" { q.toggle(); i += 1; continue }
                if !q { bare.append(c[i]) }; i += 1
            }
            let lead = bare.prefix { close.contains($0) || $0 == " " }.filter { $0 != " " }.count, isCase = line.has(#"^(case\b.*:|default\s*:|@unknown default)"#) && line.has(#":\s*$|:\s"#)
            let level = max(0, depth - lead - (isCase ? 1 : 0)) + (line.has(#"^\.[a-zA-Z]"#) ? 1 : 0)
            for x in bare { if open.contains(x) { depth += 1 } else if close.contains(x) { depth = max(0, depth - 1) } }
            return line.isEmpty ? "" : String(repeating: " ", count: level * step) + line
        }
        return rows.joined(separator: "\n").swap("\n{3,}", "\n\n").trimmingCharacters(in: .newlines) + "\n"
    }
    static let rules: [(String, String, String, String)] = [
        ("MB_NO_XCODE", #"##\[error\]\[MB_NO_XCODE\]"#, "Проект Xcode не найден", "В репозитории нет файла .xcodeproj или project.yml. Проверьте папку проекта или выберите сборку из сайта."),
        ("MB_TOOL", #"##\[error\]\[MB_TOOL\]"#, "Mac не смог подготовить инструменты", "С вашим кодом всё в порядке: на Mac не установилась программа XcodeGen. Запустите сборку ещё раз."),
        ("MB_SCHEME", #"##\[error\]\[MB_SCHEME\]"#, "Нет такой схемы", "Схема (это набор настроек сборки в Xcode) не найдена. Список доступных есть в журнале, строка «Схемы»."),
        ("MB_NO_APP", #"##\[error\]\[MB_NO_APP\]"#, "Схема собирает не приложение", "Похоже, выбрана схема библиотеки или расширения. Укажите схему самого приложения."),
        ("SWIFT_MODULE", "(?i)error: (no such module|unable to find module dependency)", "Не хватает библиотеки Swift", "Код подключает модуль, которого нет в проекте. Добавьте пакет через Swift Package Manager или уберите строку import."),
        ("SWIFT_PKG", "(?i)Could not resolve package dependencies|xcodebuild: error: .*package", "Не загрузились пакеты Swift", "Проверьте адреса и версии в Package Dependencies. Закрытые пакеты без доступа не скачаются."),
        ("SWIFT_SCOPE", "error: cannot find ('|type).* in scope", "Код использует то, чего нет", "Частая причина: новый файл не добавлен в проект Xcode или в имени опечатка. Имя видно в журнале."),
        ("SWIFT", #"\.swift:\d+:\d+: error:"#, "Ошибка в коде Swift", "Скопируйте строки со словом error из журнала в свой ИИ и попросите исправить."),
        ("SIGN", "requires a (development team|provisioning profile)|No signing certificate", "Проект требует подпись", "Мы собираем без подписи, но один из модулей настаивает на ней. Поставьте в проекте Automatic signing."),
        ("MB_ROOT", #"##\[error\]\[MB_ROOT\]"#, "Папка проекта не найдена", "Проверьте поле «Папка проекта». Если сайт лежит в корне репозитория, оставьте его пустым."),
        ("MB_NO_INDEX", #"##\[error\]\[MB_NO_INDEX\]"#, "Не нашли готовый сайт", "Мы искали index.html в папках dist, build, out, docs, public и в корне. Если проект лежит глубже, укажите папку. Если сайту нужен сервер, выберите «По адресу сайта»."),
        ("PEER", "ERESOLVE|unable to resolve dependency tree", "Библиотеки конфликтуют между собой", "Попросите ИИ: «исправь конфликт зависимостей ERESOLVE в package.json и обнови package-lock.json»."),
        ("PKG_404", "npm error 404|E404|ERR_PNPM_FETCH_404", "Одной из библиотек не существует", "В package.json указана библиотека, которой нет. ИИ иногда выдумывает названия. Имя видно в журнале."),
        ("ENGINE", #"EBADENGINE|requires Node\.js|Unsupported engine"#, "Не подходит версия Node.js", "Проекту нужна другая версия Node.js (это среда, в которой собирается сайт). Нужная версия видна в журнале."),
        ("TS", #"error TS\d+:"#, "Ошибка в коде TypeScript", "Скопируйте строки «error TS…» в свой ИИ и попросите исправить."),
        ("MODULE", "Module not found|Cannot find module|Could not resolve|Rollup failed to resolve import|ERR_MODULE_NOT_FOUND", "Код ссылается на файл или библиотеку, которых нет", "Частая причина: файл не попал в GitHub или в его имени другой регистр букв (Button и button)."),
        ("ENV", #"(?i)Missing (required )?environment variable|supabaseUrl is required|process\.env\.\w+ is (undefined|not defined)"#, "Не хватает настроек проекта", "Проект ждёт переменные окружения (секретные настройки), а их нет. Проще всего выбрать сборку «По адресу сайта»."),
        ("MEMORY", "heap out of memory", "Сборке не хватило памяти", "Проект слишком тяжёлый для сборки. Выберите «По адресу сайта»."),
        ("MB_INSTALL", #"##\[error\]\[MB_INSTALL\]"#, "Не установились библиотеки проекта", "Скопируйте журнал в свой ИИ и попросите исправить package.json."),
        ("MB_BUILD", #"##\[error\]\[MB_BUILD\]"#, "Сайт не собрался", "Ошибка в коде самого сайта. Скопируйте журнал в свой ИИ и попросите исправить."),
        ("MB_XCODE", #"##\[error\]\[MB_XCODE\]"#, "Xcode не собрал проект", "Скопируйте журнал в свой ИИ и попросите исправить."),
        ("MB_SWIFT", #"##\[error\]\[MB_SWIFT\]"#, "Ошибка на стороне Coder Verifure", "С вашим проектом всё в порядке, не собралась наша оболочка. Напишите владельцу сервиса."),
        ("BREW", "Homebrew's files could not be checked", "Mac не смог подготовить инструменты", "С вашим кодом всё в порядке: сбой был на Mac. Запустите сборку ещё раз."),
    ]
    static func title(_ code: String) -> String { rules.first { $0.0 == code }?.2 ?? ["LIMIT": "Закончились минуты", "NO_RUNNER": "Не нашлось свободного Mac", "TIMEOUT": "Дольше часа", "NO_START": "Mac не запустился", "UNKNOWN": "Причина не определена"][code] ?? code }
    static func why(_ log: String) -> (title: String, text: String) {
        if log.has("(?i)recent account payments have failed|spending limit|exceeded .*(minutes|included)") { return ("Закончились бесплатные минуты", "Подождите начала нового месяца или сделайте репозиторий открытым: для открытых сборка бесплатна.") }
        return rules.first { log.has($0.1) }.map { ($0.2, $0.3) } ?? ("Причину не удалось определить", "Скопируйте журнал в свой ИИ и попросите объяснить ошибку.")
    }
    static func errors(_ log: String) -> [String] { Array(log.lines.lazy.filter { $0.has(#"(?i)\berror\b"#) }.prefix(30)) }

    // MARK: отчёт о сбое
    struct Crash { let head: [(String, String)], frames: [String], title: String, text: String }
    private static let crashes: [(String, String, String)] = [
        (#"(?i)NS\w*UsageDescription|privacy-sensitive data without a usage description"#, "Нет объяснения доступа", "Приложение запросило камеру, фото или геолокацию, а в Info.plist нет текста объяснения. Добавьте нужный ключ …UsageDescription."),
        ("(?i)Unexpectedly found nil", "Пустое значение там, где его не ждали", "В коде стоит восклицательный знак (value!), а значения не оказалось. Замените на if let или guard let."),
        ("(?i)Index out of range", "Выход за пределы списка", "Код взял элемент массива с номером, которого нет. Проверьте длину перед обращением."),
        ("(?i)Library (not loaded|missing)|DYLD", "Не загрузилась библиотека", "Одна из библиотек не попала в приложение. В Xcode поставьте для неё Embed & Sign."),
        ("(?i)0x8badf00d", "Приложение зависло", "iOS закрыла его, потому что запуск или главный поток занял слишком много времени. Перенесите тяжёлую работу в фон."),
        ("(?i)jetsam|per-process-limit|memory limit", "Не хватило памяти", "Проверьте большие картинки и утечки памяти."),
        ("(?i)CODESIGNING|0xc51bad0|Taskgated Invalid Signature", "Проблема с подписью", "Подпишите приложение заново с правильным профилем."),
        ("(?i)unrecognized selector", "Вызван метод, которого нет", "Объект не того типа, что ожидался. Проверьте связи и приведение типов."),
        ("(?i)EXC_BAD_ACCESS|SIGSEGV", "Обращение к удалённому объекту", "Память уже освобождена. Ищите unowned, небезопасные указатели и работу с объектом из разных потоков."),
        ("(?i)EXC_BREAKPOINT|SIGTRAP|Fatal error", "Swift остановил приложение", "Сработала встроенная проверка: пустое значение, выход за пределы списка или fatalError."),
        ("(?i)SIGABRT|EXC_CRASH", "Приложение прервало само себя", "Чаще всего это необработанное исключение. Причина бывает в строке Last Exception."),
    ]
    static func crash(_ t: String) -> Crash? {
        let text = t.replacingOccurrences(of: "\r\n", with: "\n").trimmed; var head: [(String, String)] = [], frames: [String] = [], hay = text
        func dict(_ s: Substring) -> [String: Any]? { (try? JSONSerialization.jsonObject(with: Data(s.utf8))) as? [String: Any] }; func say(_ x: Any?) -> String { x.map { "\($0)" } ?? "" }
        if let cut = text.firstIndex(of: "\n"), let a = dict(text[..<cut]), let d = dict(text[cut...]) {
            let e = d["exception"] as? [String: Any], end = d["termination"] as? [String: Any], th = d["threads"] as? [[String: Any]] ?? [], n = d["faultingThread"] as? Int ?? 0, mine = th.first { $0["triggered"] as? Bool == true } ?? (th.indices.contains(n) ? th[n] : nil), im = d["usedImages"] as? [[String: Any]] ?? []
            head = [("Приложение", say(a["app_name"] ?? d["procName"])), ("Версия", [say(a["app_version"]), say(a["build_version"])].filter { !$0.isEmpty }.joined(separator: ", сборка ")), ("iOS", say((d["osVersion"] as? [String: Any])?["train"])), ("Устройство", say(d["modelCode"])), ("Когда", say(d["captureTime"])), ("Тип", [say(e?["type"]), say(e?["signal"])].filter { !$0.isEmpty }.joined(separator: ", ")), ("Причина", say(end?["indicator"]))]
            frames = (mine?["frames"] as? [[String: Any]] ?? []).prefix(25).map { f in let i = f["imageIndex"] as? Int ?? -1, off = f["imageOffset"] as? Int ?? 0
                return "\(im.indices.contains(i) ? say(im[i]["name"]) : "?")  \(f["symbol"] as? String ?? "0x" + String(off, radix: 16))\((f["sourceFile"] as? String).map { "  \($0):\(say(f["sourceLine"]))" } ?? "")" }
            hay = [d["exception"], d["termination"], d["asi"]].map(say).joined(separator: " ")
        } else {
            func g(_ k: String) -> String { text.first("(?m)^\(k):\\s*(.+)$")?[1] ?? "" }
            head = [("Приложение", g("Process")), ("Версия", g("Version")), ("iOS", g("OS Version")), ("Устройство", g("Hardware Model")), ("Тип", g("Exception Type")), ("Причина", g("Termination Reason"))]
            if let m = text.first(#"(?m)^Thread \d+.*Crashed:.*\n([\s\S]*?)(\n\s*\n|\z)"#) { frames = Array(m[1].lines.prefix(25)) }
        }
        head = head.filter { !$0.1.isEmpty }; let w = crashes.first { hay.has($0.0) }; if w == nil, head.isEmpty, frames.isEmpty { return nil }
        return Crash(head: head, frames: frames, title: w?.1 ?? "Причину не удалось определить", text: w?.2 ?? "Посмотрите верхние строки ниже: сбой произошёл в первой строке с именем вашего приложения.")
    }

    // MARK: доступность
    static func access(_ src: String) -> [Check] {
        let l = src.lines; var out: [Check] = []; func add(_ i: Int, _ v: Check.Level, _ t: String, _ f: String) { out.append(Check(level: v, title: "Строка \(i + 1): \(t)", text: l[i].trimmed, fix: f)) }
        for (i, s) in l.enumerated() {
            let near = l[i..<min(l.count, i + 8)].joined(separator: "\n"), before = l[max(0, i - 4)...i].joined(separator: "\n"), button = before.contains("Button")
            if s.has(#"\bImage\((?!decorative:)"#), !near.has(#"accessibility(Label|Hidden)|Label\("#) { add(i, button ? .fail : .warn, button ? "кнопка-картинка без названия" : "картинка без описания", button ? "Добавьте .accessibilityLabel(\"Что делает кнопка\"), иначе VoiceOver прочитает имя файла." : "Добавьте .accessibilityLabel(…) или Image(decorative:), если картинка только украшает.") }
            if s.contains(".onTapGesture"), !near.contains("accessibilityAddTraits") { add(i, .warn, "нажатие без роли кнопки", "Замените на Button или добавьте .accessibilityAddTraits(.isButton).") }
            if s.contains(".font(.system(size:"), !s.contains("relativeTo") { add(i, .warn, "размер текста не меняется", "Используйте .font(.body) и другие системные стили: они растут вместе с настройкой пользователя.") }
            if let f = s.first(#"\.frame\(width:\s*(\d+),\s*height:\s*(\d+)"#), let a = Int(f[1]), let b = Int(f[2]), min(a, b) < 44, (before + near).has("Button|onTapGesture") { add(i, .warn, "маленькая область нажатия \(a)×\(b)", "Apple советует не меньше 44×44.") }
            if s.contains(".lineLimit(1)"), !near.contains("minimumScaleFactor") { add(i, .warn, "текст может обрезаться", "При крупном шрифте одной строки не хватит. Разрешите больше строк.") }
        }
        return out
    }
    static func contrast(_ a: [Double], _ b: [Double]) -> Double {
        func l(_ c: [Double]) -> Double { let v = c.map { $0 <= 0.03928 ? $0 / 12.92 : pow(($0 + 0.055) / 1.055, 2.4) }; return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }
        let x = l(a), y = l(b); return (max(x, y) + 0.05) / (min(x, y) + 0.05)
    }
}
