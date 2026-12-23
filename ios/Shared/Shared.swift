import SwiftUI
import ActivityKit
import AppIntents
import WidgetKit

/// Общая папка программы и виджетов. Имя группы придумывает тот, кто подписывает IPA, поэтому берём его из профиля подписи
enum Shared {
    static let app: Bundle = { var u = Bundle.main.bundleURL; if u.pathExtension == "appex" { u = u.deletingLastPathComponent().deletingLastPathComponent() }; return Bundle(url: u) ?? .main }()
    static let profile: [String: Any]? = {
        guard let d = try? Data(contentsOf: app.bundleURL.appendingPathComponent("embedded.mobileprovision")), let a = d.range(of: Data("<plist".utf8)), let z = d.range(of: Data("</plist>".utf8)) else { return nil }
        return (try? PropertyListSerialization.propertyList(from: d[a.lowerBound..<z.upperBound], format: nil)) as? [String: Any]
    }()
    static let dir: URL? = {
        let mine = "group.\(app.bundleIdentifier ?? "app.verifure.coder")", given = (profile?["Entitlements"] as? [String: Any])?["com.apple.security.application-groups"] as? [String] ?? []
        for g in [mine] + given { if profile != nil, !given.isEmpty, !given.contains(g) { continue }; if let u = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: g) { return u } }
        return nil
    }()
    /// Без общей группы картинки остаются внутри самой программы
    static let icons: URL = { let u = (dir ?? URL.cachesDirectory).appendingPathComponent("icons"); try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true); return u }()
    static func icon(_ project: String) -> URL { icons.appendingPathComponent(project.filter { $0.isLetter || $0.isNumber } + ".png") }
}

/// То, что видят виджеты: список приложений, текущая сборка и сроки подписей
struct Snapshot: Codable, Equatable {
    struct App: Codable, Equatable, Identifiable { var id, name: String; var state: Phase?; var at: Date?; var build: String?; var num: Int?; var ready: Bool; var until: Date?; var start: Date?; var eta: Date? }
    struct Sign: Codable, Equatable, Identifiable { var id, name: String; var project: String?; var until: Date }
    var signedIn = false; var apps: [App] = []; var signs: [Sign] = []
    var now: App? { apps.first { $0.state?.busy == true } }
    private static var file: URL? { Shared.dir?.appendingPathComponent("snapshot.json") }
    static func load() -> Snapshot? { file.flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode(Snapshot.self, from: $0) } }
    func save() { guard let f = Self.file, Self.load() != self, let d = try? JSONEncoder().encode(self) else { return }; try? d.write(to: f, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]); WidgetCenter.shared.reloadAllTimelines() }
}

enum Phase: String, Codable {
    case queued, running, download, ready, live, failed, stopped, code, setup
    var busy: Bool { self == .queued || self == .running || self == .download || self == .live || self == .code || self == .setup }
    var name: String { switch self { case .queued: "Ждёт Mac"; case .running: "Собирается"; case .download: "Загрузка"; case .ready: "Готово"; case .live: "Живой iPhone"; case .failed: "Ошибка"; case .stopped: "Остановлено"; case .code: "Код связки"; case .setup: "Установка" } }
    var icon: String { switch self { case .queued: "clock.fill"; case .running: "hammer.fill"; case .download: "arrow.down"; case .ready: "checkmark"; case .live: "hand.tap.fill"; case .failed: "exclamationmark"; case .stopped: "stop.fill"; case .code: "key.fill"; case .setup: "square.and.arrow.down.fill" } }
    var color: Color { switch self { case .ready: .green; case .failed: .red; case .stopped: .gray; case .queued: .orange; default: .blue } }
}

/// Живая активность: экран блокировки и Dynamic Island
@available(iOS 16.2, *) struct BuildActivity: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var phase: Phase; var step: String; var start: Date; var eta: Date; var part: Double?; var took: Double?
    }
    let build, project, name: String; let live: Bool
    var link: URL { URL(string: "coderverifure://\(live ? "live" : "build")/\(build)")! }
}

/// Кнопки в виджетах и Dynamic Island. Система выполняет их внутри самой программы, а не виджета
@MainActor enum Hand { static var stop: ((String) async throws -> Void)?; static var start: ((String?) async throws -> Void)?; static var load: ((String) async throws -> Void)? }
@available(iOS 17, *) struct StopIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Остановить сборку"; static let isDiscoverable = false
    @Parameter(title: "Сборка") var build: String
    init() {}
    init(_ b: String) { build = b }
    @MainActor func perform() async throws -> some IntentResult { try await Hand.stop?(build); return .result() }
}
@available(iOS 17, *) struct StartIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Собрать последний проект"; static let isDiscoverable = false
    @Parameter(title: "Проект") var project: String?
    init() {}
    init(_ p: String) { project = p }
    @MainActor func perform() async throws -> some IntentResult { try await Hand.start?(project); return .result() }
}

/// Значок приложения. Пока картинки нет, рисуем плитку с первой буквой
struct AppIcon: View {
    let id: String, name: String; var size: CGFloat = 62; var stamp = 0
    private static let hues: [(Color, Color)] = [(.blue, .cyan), (.indigo, .purple), (.orange, .yellow), (.green, .mint), (.pink, .orange), (.teal, .blue)]
    var body: some View {
        let s = RoundedRectangle(cornerRadius: size * 0.225, style: .continuous), h = Self.hues[Int(id.unicodeScalars.reduce(UInt32(7)) { ($0 &* 31) &+ $1.value } % UInt32(Self.hues.count))]
        Group {
            if let u = UIImage(contentsOfFile: Shared.icon(id).path) { Image(uiImage: u).resizable().scaledToFill() }
            else { LinearGradient(colors: [h.1, h.0], startPoint: .top, endPoint: .bottom).overlay { Text(name.first.map { String($0).uppercased() } ?? "").font(.system(size: size * 0.5, weight: .bold, design: .rounded)).foregroundStyle(.white) } }
        }.frame(width: size, height: size).clipShape(s).overlay(s.strokeBorder(.primary.opacity(0.12), lineWidth: 0.5)).accessibilityHidden(true)
    }
}
extension Date {
    /// «6 дней», «5 часов»: сколько осталось работать подписи
    var left: String {
        let s = timeIntervalSinceNow; if s <= 0 { return "истекла" }; let d = Int((s / 86400).rounded(.up)), h = max(1, Int((s / 3600).rounded(.up)))
        return s < 86400 ? "\(h) \(plural(h, "час", "часа", "часов"))" : "\(d) \(plural(d, "день", "дня", "дней"))"
    }
}
func plural(_ n: Int, _ a: String, _ b: String, _ c: String) -> String { let x = n % 100, y = n % 10; return x > 10 && x < 20 ? c : y == 1 ? a : (2...4).contains(y) ? b : c }
