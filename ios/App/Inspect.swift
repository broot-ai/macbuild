import Foundation

/// Читает архив с диска по кускам, поэтому большой IPA не занимает память целиком
struct ZipBox {
    struct Item: Identifiable, Hashable { let name: String; let size, packed: Int; fileprivate let how, at: Int; var id: String { name } }
    let items: [Item]; let size: Int; private let d: Data
    private static let bad = Oops(text: "Архив повреждён или это не ZIP.", code: 0)
    init(_ u: URL) throws { try self.init(Data(contentsOf: u, options: .mappedIfSafe)) }
    init(_ data: Data) throws {
        d = data; size = data.count
        items = try data.withUnsafeBytes { b in
            func n(_ i: Int, _ k: Int) -> Int { guard i >= 0, i + k <= b.count else { return -1 }; return (0..<k).reduce(0) { $0 | Int(b[i + $1]) << (8 * $1) } }
            var e = b.count - 22; let stop = max(0, b.count - 66_000); while e >= stop, n(e, 4) != 0x06054b50 { e -= 1 }; guard e >= stop, b.count >= 22 else { throw Self.bad }
            var p = n(e + 16, 4), out: [Item] = []
            for _ in 0..<n(e + 10, 2) {
                guard n(p, 4) == 0x02014b50 else { throw Self.bad }; let len = n(p + 28, 2); guard len >= 0, p + 46 + len <= b.count else { throw Self.bad }
                let name = String(decoding: b[(p + 46)..<(p + 46 + len)], as: UTF8.self)
                if !name.hasSuffix("/") { out.append(Item(name: name, size: n(p + 24, 4), packed: n(p + 20, 4), how: n(p + 10, 2), at: n(p + 42, 4))) }
                p += 46 + len + n(p + 30, 2) + n(p + 32, 2)
            }
            return out
        }
    }
    func read(_ i: Item) throws -> Data {
        let from: Int = d.withUnsafeBytes { b in guard i.at >= 0, i.at + 30 <= b.count else { return -1 }; return i.at + 30 + Int(b[i.at + 26]) + Int(b[i.at + 27]) << 8 + Int(b[i.at + 28]) + Int(b[i.at + 29]) << 8 }
        guard from > 0, i.packed >= 0, from + i.packed <= d.count, i.size < 700_000_000 else { throw Self.bad }; let raw = d.subdata(in: (d.startIndex + from)..<(d.startIndex + from + i.packed))
        if i.how == 0 { return raw }; guard i.how == 8 else { throw Oops(text: "Файл сжат неизвестным способом.", code: 0) }; if i.size == 0 { return Data() }
        guard let o = try? (raw as NSData).decompressed(using: .zlib) as Data, o.count == i.size else { throw Self.bad }; return o
    }
    func find(_ n: String) -> Item? { items.first { $0.name == n } }

    private static let table: [UInt32] = (0..<256).map { (0..<8).reduce(UInt32($0)) { c, _ in c & 1 == 1 ? 0xEDB88320 ^ (c >> 1) : c >> 1 } }
    static func crc(_ d: Data) -> UInt32 { ~d.withUnsafeBytes { b in b.reduce(~UInt32(0)) { table[Int(($0 ^ UInt32($1)) & 255)] ^ ($0 >> 8) } } }
    /// Складывает файлы без сжатия: картинки PNG уже сжаты
    static func pack(_ files: [(String, Data)]) -> Data {
        var out = Data(), dir = Data(); func put(_ d: inout Data, _ v: Int, _ k: Int) { for i in 0..<k { d.append(UInt8(truncatingIfNeeded: v >> (8 * i))) } }
        for (name, data) in files { let n = Data(name.utf8), c = Int(crc(data)), at = out.count
            put(&out, 0x04034b50, 4); for (v, k) in [(20, 2), (0x800, 2), (0, 2), (0, 2), (0x5821, 2), (c, 4), (data.count, 4), (data.count, 4), (n.count, 2), (0, 2)] { put(&out, v, k) }; out.append(n); out.append(data)
            put(&dir, 0x02014b50, 4); for (v, k) in [(20, 2), (20, 2), (0x800, 2), (0, 2), (0, 2), (0x5821, 2), (c, 4), (data.count, 4), (data.count, 4), (n.count, 2), (0, 2), (0, 2), (0, 2), (0, 2), (0, 4), (at, 4)] { put(&dir, v, k) }; dir.append(n) }
        let at = out.count; out.append(dir); put(&out, 0x06054b50, 4); for (v, k) in [(0, 2), (0, 2), (files.count, 2), (files.count, 2), (dir.count, 4), (at, 4), (0, 2)] { put(&out, v, k) }; return out
    }
}

typealias Dict = [String: Any]
enum Plist {
    static func read(_ d: Data) throws -> Any { do { return try PropertyListSerialization.propertyList(from: d, options: [], format: nil) } catch { throw Oops(text: "Это не plist: проверьте закрывающие теги.", code: 0) } }
    /// Понятный вид: как JSON, с сортировкой по имени
    static func show(_ x: Any, _ n: Int = 0) -> String {
        let a = String(repeating: "  ", count: n + 1), z = String(repeating: "  ", count: n)
        switch x {
        case let d as Dict: return d.isEmpty ? "{}" : "{\n" + d.keys.sorted().map { "\(a)\(JSON.quote($0)): \(show(d[$0]!, n + 1))" }.joined(separator: ",\n") + "\n\(z)}"
        case let l as [Any]: return l.isEmpty ? "[]" : "[\n" + l.map { a + show($0, n + 1) }.joined(separator: ",\n") + "\n\(z)]"
        case let s as String: return JSON.quote(s); case let d as Data: return "<данные, \(d.count) байт>"; case let d as Date: return JSON.quote(ISO8601DateFormatter().string(from: d))
        case let v as NSNumber: return CFGetTypeID(v) == CFBooleanGetTypeID() ? (v.boolValue ? "true" : "false") : v.stringValue
        default: return "\(x)"
        }
    }
}
/// Исполняемый файл приложения: архитектура, SDK, подпись
struct Mach {
    var arch = "", platform = "", minOS = "", sdk = "", encrypted = false, signed = 0, team = "", entitlements: Dict?
    private static func ver(_ n: Int) -> String { "\(n >> 16).\((n >> 8) & 255)" + (n & 255 == 0 ? "" : ".\(n & 255)") }
    static func read(_ d: Data) throws -> [Mach] {
        try d.withUnsafeBytes { b in
            func le(_ i: Int) -> Int { i >= 0 && i + 4 <= b.count ? Int(b[i]) | Int(b[i + 1]) << 8 | Int(b[i + 2]) << 16 | Int(b[i + 3]) << 24 : 0 }; func be(_ i: Int) -> Int { i >= 0 && i + 4 <= b.count ? Int(b[i]) << 24 | Int(b[i + 1]) << 16 | Int(b[i + 2]) << 8 | Int(b[i + 3]) : 0 }
            guard b.count >= 32 else { throw Oops(text: "Исполняемый файл пустой.", code: 0) }
            func one(_ o: Int, _ size: Int) throws -> Mach {
                let magic = le(o); guard magic == 0xfeedfacf || magic == 0xfeedface else { throw Oops(text: "Исполняемый файл не в формате Mach-O.", code: 0) }
                var s = Mach(); let cpu = le(o + 4), sub = le(o + 8) & 0xffffff; s.arch = cpu == 0x100000c ? (sub == 2 ? "arm64e" : "arm64") : cpu == 0x1000007 ? "x86_64" : cpu == 12 ? "armv7" : "cpu \(cpu)"
                var p = o + (magic == 0xfeedfacf ? 32 : 28)
                for _ in 0..<min(le(o + 16), 4000) { let cmd = le(p), n = le(p + 4); if n < 8 || p + n > o + size { break }
                    if cmd == 0x32 { s.platform = [1: "macOS", 2: "iOS", 3: "tvOS", 4: "watchOS", 6: "Mac Catalyst", 7: "iOS Simulator", 8: "tvOS Simulator", 11: "visionOS"][le(p + 8)] ?? "неизвестно"; s.minOS = ver(le(p + 12)); s.sdk = ver(le(p + 16)) }
                    if cmd == 0x25 { s.platform = "iOS"; s.minOS = ver(le(p + 8)); s.sdk = ver(le(p + 12)) }
                    if cmd == 0x21 || cmd == 0x2c { s.encrypted = le(p + 16) != 0 }
                    if cmd == 0x1d { let at = o + le(p + 8); if be(at) == 0xfade0cc0 { var adhoc = false, cms = false
                        for i in 0..<min(be(at + 8), 32) { let type = be(at + 12 + i * 8), q = at + be(at + 16 + i * 8), m = be(q), len = be(q + 4); if q + len > b.count { continue }
                            if m == 0xfade0c02, type == 0 { adhoc = be(q + 12) & 2 != 0; let t = be(q + 8) >= 0x20200 ? be(q + 48) : 0; if t > 0 { var e = q + t; while e < q + len, b[e] != 0 { e += 1 }; s.team = String(decoding: b[(q + t)..<e], as: UTF8.self) } }
                            if m == 0xfade7171, len > 8 { s.entitlements = (try? Plist.read(Data(b[(q + 8)..<(q + len)]))) as? Dict }
                            if m == 0xfade0b01, len > 8 { cms = true } }
                        s.signed = cms && !adhoc ? 2 : 1 } }
                    p += n }
                return s
            }
            if be(0) != 0xcafebabe { return [try one(0, b.count)] }
            return try (0..<min(be(4), 8)).map { try one(be(8 + $0 * 20 + 8), be(8 + $0 * 20 + 12)) }
        }
    }
}
enum Privacy {
    struct Reason { let key, title, code: String; let raw: [String]; let codes: [String] }
    static let all: [Reason] = [
        .init(key: "NSPrivacyAccessedAPICategoryUserDefaults", title: "UserDefaults", code: #"\bUserDefaults\b|NSUserDefaults|@AppStorage"#, raw: ["NSUserDefaults"], codes: ["CA92.1", "1C8F.1", "C56D.1", "AC6B.1"]),
        .init(key: "NSPrivacyAccessedAPICategoryFileTimestamp", title: "Даты файлов", code: #"creationDate|modificationDate|contentModificationDateKey|creationDateKey|\bf?stat\("#, raw: ["NSFileCreationDate", "NSFileModificationDate", "NSURLContentModificationDateKey", "NSURLCreationDateKey"], codes: ["DDA9.1", "C617.1", "3B52.1", "0A2A.1"]),
        .init(key: "NSPrivacyAccessedAPICategorySystemBootTime", title: "Время работы системы", code: "systemUptime|mach_absolute_time", raw: ["systemUptime", "_mach_absolute_time"], codes: ["35F9.1", "8FFB.1", "3D61.1"]),
        .init(key: "NSPrivacyAccessedAPICategoryDiskSpace", title: "Свободное место", code: #"volumeAvailableCapacity|systemFreeSize|systemSize\b|statfs"#, raw: ["NSURLVolumeAvailableCapacity", "NSFileSystemFreeSize", "NSFileSystemSize", "_statfs"], codes: ["85F4.1", "E174.1", "7D9E.1", "B728.1"]),
        .init(key: "NSPrivacyAccessedAPICategoryActiveKeyboards", title: "Список клавиатур", code: "activeInputModes", raw: ["activeInputModes"], codes: ["3EC4.1", "54BD.1"]),
    ]
    static func used(code: String) -> Set<String> { Set(all.filter { code.has($0.code) }.map(\.key)) }
    static func used(binary d: Data) -> Set<String> { Set(all.filter { $0.raw.contains { d.range(of: Data($0.utf8)) != nil } }.map(\.key)) }
    static func check(_ x: Any, uses: Set<String>) -> [Check] {
        var out: [Check] = []; func add(_ l: Check.Level, _ t: String, _ s: String, _ f: String? = nil) { out.append(Check(group: .store, level: l, title: t, text: s, fix: f)) }
        guard let m = x as? Dict else { add(.fail, "Неверный формат", "В корне Privacy Manifest должен быть словарь."); return out }
        let l = m["NSPrivacyAccessedAPITypes"] as? [Dict] ?? []
        for u in l { let k = u["NSPrivacyAccessedAPIType"] as? String ?? "", r = u["NSPrivacyAccessedAPITypeReasons"] as? [String] ?? []
            guard let known = all.first(where: { $0.key == k }) else { add(.fail, "Неизвестная категория API", k.isEmpty ? "Категория не указана" : k, "Проверьте название категории в документации Apple."); continue }
            if r.isEmpty { add(.fail, "\(known.title): нет причины", "Категория указана, а код причины нет.", "Добавьте одну из причин: \(known.codes.joined(separator: ", "))") }
            else if r.contains(where: { !known.codes.contains($0) }) { add(.warn, "\(known.title): незнакомая причина", r.joined(separator: ", "), "Сверьте код с документацией Apple: возможно, он новый.") }
            else { add(.pass, "\(known.title): причина указана", r.joined(separator: ", ")) } }
        for r in all where uses.contains(r.key) && !l.contains(where: { $0["NSPrivacyAccessedAPIType"] as? String == r.key }) { add(.fail, "\(r.title): используется, но не описано", "Код обращается к этому API, а в манифесте нет \(r.key).", "Добавьте категорию и причину, например \(r.codes[0]).") }
        if m["NSPrivacyTracking"] as? Bool == true, (m["NSPrivacyTrackingDomains"] as? [Any])?.isEmpty != false { add(.warn, "Слежение без списка доменов", "NSPrivacyTracking включён, а NSPrivacyTrackingDomains пуст.", "Перечислите домены или выключите слежение.") }
        if !(m["NSPrivacyCollectedDataTypes"] is [Any]) { add(.warn, "Не описаны собираемые данные", "Нет ключа NSPrivacyCollectedDataTypes.", "Если данные не собираете, оставьте пустой список.") }
        return out
    }
}
struct Profile { let name, team, kind: String; let expires: Date?; let devices: Int; let rights: Dict
    init?(_ b: Data) {
        guard let a = b.range(of: Data("<?xml".utf8)), let z = b.range(of: Data("</plist>".utf8)), a.lowerBound < z.upperBound, let d = (try? Plist.read(b.subdata(in: a.lowerBound..<z.upperBound))) as? Dict else { return nil }
        rights = d["Entitlements"] as? Dict ?? [:]; devices = (d["ProvisionedDevices"] as? [Any])?.count ?? 0; name = d["Name"] as? String ?? ""; team = d["TeamName"] as? String ?? ""; expires = d["ExpirationDate"] as? Date
        kind = d["ProvisionsAllDevices"] as? Bool == true ? "Enterprise" : devices > 0 ? (rights["get-task-allow"] as? Bool == true ? "Development" : "Ad Hoc") : "App Store"
    }
}
struct Report {
    let file: String, size: Int, app, name, bundle, version, build, minOS: String, info: Dict, slices: [Mach], profile: Profile?, privacy: Any?, icon: Data?, box: ZipBox, checks: [Check], frameworks, extensions: [String]
    var main: Mach? { slices.first { $0.arch.hasPrefix("arm64") } ?? slices.first }
    func count(_ l: Check.Level) -> Int { checks.filter { $0.level == l }.count }
    var score: Int { checks.isEmpty ? 0 : Int(((Double(count(.pass)) + Double(count(.warn)) * 0.5) / Double(checks.count) * 100).rounded()) }
    private static let usage: [([String], String, String)] = [(["AVCaptureDevice", "UIImagePickerController"], "NSCameraUsageDescription", "камера"), (["CLLocationManager"], "NSLocationWhenInUseUsageDescription", "геолокация"), (["PHPhotoLibrary"], "NSPhotoLibraryUsageDescription", "фото"), (["CNContactStore"], "NSContactsUsageDescription", "контакты"), (["ATTrackingManager"], "NSUserTrackingUsageDescription", "слежение"), (["LAContext"], "NSFaceIDUsageDescription", "Face ID")]
    init(_ u: URL, name file: String? = nil) throws {
        let z = try ZipBox(u); guard let pe = z.items.first(where: { $0.name.has(#"^Payload/[^/]+\.app/Info\.plist$"#) }) else { throw Oops(text: "Внутри нет Payload/….app/Info.plist. Это не IPA.", code: 0) }
        let app = String(pe.name.dropLast(10)); guard let info = try Plist.read(z.read(pe)) as? Dict else { throw Oops(text: "Info.plist не читается.", code: 0) }
        var checks: [Check] = []; func add(_ g: Check.Group, _ l: Check.Level, _ t: String, _ x: String, _ f: String? = nil) { checks.append(Check(group: g, level: l, title: t, text: x, fix: f)) }
        func str(_ k: String) -> String { info[k].map { $0 is String || $0 is NSNumber ? "\($0)" : "" } ?? "" }
        let bundle = str("CFBundleIdentifier"), version = str("CFBundleShortVersionString"), build = str("CFBundleVersion"), exe = str("CFBundleExecutable"); var slices: [Mach] = [], bin = Data()
        if !exe.isEmpty, let e = z.find(app + exe) { bin = try z.read(e); do { slices = try Mach.read(bin) } catch { add(.tech, .fail, "Исполняемый файл не читается", error.localizedDescription) } }
        else { add(.tech, .fail, "Нет исполняемого файла", "В Info.plist указано «\(exe.isEmpty ? "пусто" : exe)», такого файла в IPA нет.", "Пересоберите приложение: сборка неполная.") }
        let main = slices.first { $0.arch.hasPrefix("arm64") } ?? slices.first, archs = slices.map(\.arch).joined(separator: ", ")
        if let main {
            if slices.contains(where: { $0.platform.contains("Simulator") }) { add(.tech, .fail, "Сборка для симулятора", "Такое приложение не запустится на настоящем iPhone.", "Соберите проект с назначением «Any iOS Device».") }
            else if slices.contains(where: { $0.arch.hasPrefix("arm64") }) { add(.tech, .pass, "Подходит для iPhone", "Архитектура \(archs), платформа \(main.platform.isEmpty ? "iOS" : main.platform).") }
            else { add(.tech, .fail, "Нет архитектуры arm64", archs, "Добавьте arm64 в Architectures.") }
            if slices.contains(where: { $0.arch == "x86_64" }) { add(.store, .fail, "Есть код для симулятора (x86_64)", "App Store отклоняет такие сборки при загрузке.", "Уберите лишнюю архитектуру из библиотек.") }
            if main.encrypted { add(.tech, .warn, "Код зашифрован App Store", "Это копия из App Store, часть проверок недоступна.") }
        }
        if bundle.has(#"^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$"#) { add(.tech, .pass, "Bundle ID в порядке", bundle) } else { add(.tech, .fail, "Неверный Bundle ID", bundle.isEmpty ? "Не указан" : bundle, "Нужен вид com.компания.приложение, латиницей.") }
        if !Make.badVersion(version), !Make.badVersion(build) { add(.tech, .pass, "Версии в порядке", "\(version), сборка \(build)") } else { add(.tech, .fail, "Неверный номер версии", "Версия «\(version.isEmpty ? "нет" : version)», сборка «\(build.isEmpty ? "нет" : build)»", "Используйте только числа через точку, например 1.0.2.") }
        if info["UIApplicationSceneManifest"] is Dict { add(.tech, .pass, "Есть описание сцен", "UIApplicationSceneManifest указан.") } else { add(.tech, .warn, "Нет описания сцен", "Apple переводит приложения на UIScene.", "Добавьте UIApplicationSceneManifest.") }

        let profile = try z.find(app + "embedded.mobileprovision").flatMap { Profile(try z.read($0)) }, signed = main?.signed ?? 0
        if signed == 2 { add(.sign, .pass, "Подпись есть", "\(main!.team.isEmpty ? "" : "Команда \(main!.team). ")Подлинность сертификата здесь не проверяем.") } else { add(.sign, .warn, "Приложение не подписано", signed == 1 ? "Есть только техническая подпись без сертификата." : "Подписи нет.", "Поставьте его в разделе «Установка»: подпишем вашим Apple ID.") }
        if let p = profile {
            let left = p.expires.map { Int(($0.timeIntervalSinceNow / 86400).rounded(.down)) }
            if let left, left < 0 { add(.sign, .fail, "Профиль просрочен", "Срок вышел \(p.expires!.formatted(date: .numeric, time: .omitted)).", "Подпишите приложение заново.") } else { add(.sign, (left ?? 99) < 14 ? .warn : .pass, "Профиль \(p.kind)", p.name + (left.map { ", действует ещё \($0) дн." } ?? "")) }
            let id = (p.rights["application-identifier"] as? String ?? "").split(separator: ".").dropFirst().joined(separator: ".")
            if !id.isEmpty, id != "*", !(id.hasSuffix(".*") ? bundle.hasPrefix(String(id.dropLast())) : id == bundle) { add(.sign, .fail, "Профиль от другого приложения", "Профиль для \(id), а приложение \(bundle).", "Возьмите профиль с тем же Bundle ID.") }
            if p.kind != "App Store" { add(.store, .warn, "Профиль не для App Store", "Тип: \(p.kind).", "Для загрузки нужен профиль App Store.") }
        } else if signed == 2 { add(.sign, .warn, "Нет профиля", "Файла embedded.mobileprovision нет. Для копии из App Store это нормально.") }
        if main?.entitlements?["get-task-allow"] as? Bool == true { add(.store, .fail, "Включена отладка", "В правах стоит get-task-allow.", "Экспортируйте сборку для App Store, а не для разработки.") }

        let icon = z.items.filter { $0.name.hasPrefix(app) && !$0.name.dropFirst(app.count).contains("/") && $0.name.has(#"(?i)icon.*\.png$"#) }.max { $0.size < $1.size }
        if z.find(app + "Assets.car") != nil { add(.store, .pass, "Каталог ресурсов есть", "Assets.car на месте. Иконку 1024 внутри него проверьте сами.") } else { add(.store, .fail, "Нет каталога ресурсов", "App Store берёт иконку 1024×1024 из Assets.car, а его нет.", "Добавьте AppIcon в Assets.xcassets. Набор сделает инструмент «Иконка приложения».") }
        if info["UILaunchScreen"] != nil || info["UILaunchStoryboardName"] != nil { add(.store, .pass, "Экран запуска есть", "Приложение займёт весь экран.") } else { add(.store, .fail, "Нет экрана запуска", "Без него Apple не примет сборку.", "Добавьте UILaunchScreen в Info.plist.") }
        if let sdk = main?.sdk, !sdk.isEmpty { let old = "26.0".compare(sdk, options: .numeric) == .orderedDescending; add(.store, old ? .fail : .pass, "Собрано с iOS SDK \(sdk)", old ? "С апреля 2026 года App Store принимает сборки с iOS 26 SDK и новее." : "Подходит под требование iOS 26 SDK.", old ? "Соберите в Xcode 26 или новее." : nil) }
        if info["ITSAppUsesNonExemptEncryption"] == nil { add(.store, .warn, "Не указано шифрование", "App Store Connect спросит об этом при каждой загрузке.", "Добавьте ITSAppUsesNonExemptEncryption. Для обычного HTTPS ставят NO.") }
        for (n, key, what) in Self.usage where n.contains(where: { bin.range(of: Data($0.utf8)) != nil }) { if !str(key).trimmed.isEmpty { add(.store, .pass, "Объяснён доступ: \(what)", str(key)) } else { add(.store, .fail, "Нет объяснения: \(what)", "В коде есть обращение, а ключа \(key) нет. Приложение закроется при запросе.", "Добавьте \(key) с понятным текстом.") } }
        if (info["NSAppTransportSecurity"] as? Dict)?["NSAllowsArbitraryLoads"] as? Bool == true { add(.store, .warn, "Разрешён незащищённый HTTP", "NSAllowsArbitraryLoads включён для всех адресов.", "Оставьте исключения только для нужных доменов.") }
        let uses = Privacy.used(binary: bin); var privacy: Any?
        if let e = z.find(app + "PrivacyInfo.xcprivacy") { if let m = try? Plist.read(z.read(e)) { privacy = m; add(.store, .pass, "Privacy Manifest есть", "PrivacyInfo.xcprivacy найден."); checks += Privacy.check(m, uses: uses) } else { add(.store, .fail, "Privacy Manifest не читается", "Файл повреждён.") } }
        else { let need = Privacy.all.filter { uses.contains($0.key) }.map(\.title); add(.store, need.isEmpty ? .warn : .fail, "Нет Privacy Manifest", need.isEmpty ? "Файла PrivacyInfo.xcprivacy нет." : "Файла нет, а код использует: \(need.joined(separator: ", ")).", "Добавьте файл с описанием собираемых данных и причин.") }
        func names(_ rx: String) -> [String] { Array(Set(z.items.compactMap { $0.name.hasPrefix(app) ? String($0.name.dropFirst(app.count)).first(rx)?[1] : nil })).sorted() }
        self.file = file ?? u.lastPathComponent; size = z.size; self.app = app; name = str("CFBundleDisplayName").isEmpty ? (str("CFBundleName").isEmpty ? String(app.dropFirst(8).dropLast()) : str("CFBundleName")) : str("CFBundleDisplayName"); self.bundle = bundle; self.version = version; self.build = build
        minOS = str("MinimumOSVersion").isEmpty ? main?.minOS ?? "" : str("MinimumOSVersion"); self.info = info; self.slices = slices; self.profile = profile; self.privacy = privacy; self.icon = try? icon.map { try z.read($0) }; box = z; self.checks = checks.sorted { $0.level.rawValue < $1.level.rawValue }
        frameworks = names(#"^Frameworks/([^/]+\.(?:framework|dylib))"#); extensions = names(#"^PlugIns/([^/]+\.appex)/"#)
    }
    /// Что занимает место внутри
    var weight: [(String, Int)] {
        var g: [String: Int] = [:]
        for e in box.items { let n = e.name, k = n.contains("/Frameworks/") ? "Библиотеки" : n.contains("/PlugIns/") ? "Расширения" : n.has(#"(?i)\.(car|png|jpe?g|heic|webp|svg|pdf|gif)$"#) ? "Картинки" : n.has(#"(?i)\.(mp4|mov|mp3|m4a|wav|caf|aac)$"#) ? "Видео и звук" : n.has(#"(?i)\.(ttf|otf|woff2?)$"#) ? "Шрифты" : n.has(#"(?i)/www/|\.(js|css|html|jsbundle)$"#) ? "Сайт и скрипты" : n.has(#"\.app/[^/.]+$"#) ? "Код приложения" : "Остальное"; g[k, default: 0] += e.packed }
        return g.sorted { $0.value > $1.value }.map { ($0.key, $0.value) }
    }
}
