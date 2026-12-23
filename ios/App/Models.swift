import Foundation

struct Me: Decodable {
    struct User: Decodable { let login: String; let avatar: String?; let admin: Bool }
    struct Bot: Decodable { let bot: String?; let on: Bool; let must: Bool? }
    let user: User?; let tg: Bot?; let install: String?
    var gated: Bool { user != nil && tg?.bot != nil && tg?.must == true && tg?.on == false }
}
enum Status: String, Codable {
    case queued, running, success, failure, cancelled, unknown
    init(from d: Decoder) throws { self = Status(rawValue: try d.singleValueContainer().decode(String.self)) ?? .unknown }
    var active: Bool { self == .queued || self == .running }
    var name: String { switch self { case .queued: "Ждёт Mac"; case .running: "Собирается"; case .success: "Готово"; case .failure: "Ошибка"; case .cancelled: "Остановлено"; case .unknown: "Неизвестно" } }
    var icon: String { switch self { case .queued: "clock"; case .running: "hammer.fill"; case .success: "checkmark"; case .failure: "exclamationmark"; case .cancelled: "stop.fill"; case .unknown: "questionmark" } }
}
struct Sim: Codable, Hashable { var device: String?; var time: String?; var battery: String?; var net: String?; var place: String?; var dark: Bool?; var bigText: Bool?; var fast: Bool?; var live: Bool? }
struct FlowStep: Codable, Hashable { var tap: String?; var type: String?; var see: String?; var gone: String?; var swipe: String?; var wait: Double?; var back: Bool?; var shot: Bool? }
struct Project: Decodable, Identifiable, Hashable {
    struct Last: Decodable, Hashable { let id: String; let status: Status; let created: Double }
    let id: String; let repo: String; let name: String; let mode: String; let archived: Bool; let updated: Double
    let url: String?; let root: String?; let bundle: String?; let scheme: String?; let configuration: String?; let sim: Sim?; let flow: [FlowStep]?; let last: Last?
    static func == (a: Project, b: Project) -> Bool { a.id == b.id && a.updated == b.updated && a.last == b.last && a.archived == b.archived }
    func hash(into h: inout Hasher) { h.combine(id) }
}
struct Build: Decodable, Identifiable, Hashable {
    struct Step: Decodable, Hashable { let name: String; let status: String; let result: String?; let from: Double?; let to: Double? }
    struct Why: Decodable, Hashable { let title: String; let text: String }
    struct Issue: Decodable, Hashable { let path: String; let line: Int; let col: Int; let level: String; let text: String }
    let id: String; let num: Int?; let project: String?; let repo: String; let name: String; let status: Status; let created: Double; let finished: Double?
    let sim: Sim?; let agent: String?; let steps: [Step]?; let started: String?; let attempt: Int?; let link: String?; let files: [String: Double]?; let why: Why?; let log: String?; let issues: [Issue]?
    static func == (a: Build, b: Build) -> Bool { a.id == b.id && a.status == b.status && a.steps == b.steps && a.files == b.files && a.why == b.why }
    func hash(into h: inout Hasher) { h.combine(id) }
    var phase: Phase {
        switch status {
        case .success: return .ready
        case .failure: return .failed
        case .cancelled, .unknown: return .stopped
        case .queued: return .queued
        case .running: let on = steps?.contains { $0.name == "Живой iPhone" && $0.status == "in_progress" } ?? false; return sim?.live == true && on ? .live : .running
        }
    }
    var begun: Date { started.flatMap { ISO8601DateFormatter().date(from: $0) } ?? Date(ms: created) }
}
struct Repo: Decodable, Identifiable, Hashable { let full: String; let `private`: Bool; var id: String { full }; var name: String { String(full.split(separator: "/").last ?? "") } }
struct Detected: Decodable { let mode: String?; let root: String?; let empty: Bool?; let note: String? }
struct CodeFile: Codable, Identifiable, Hashable { let path: String; let sha: String; let size: Int; let text: Bool; var id: String { path }; var name: String { String(path.split(separator: "/").last ?? "") } }
struct CodeList: Decodable { let branch: String; let head: String?; let cut: Bool; let files: [CodeFile] }
struct Version: Decodable, Identifiable { let sha: String; let message: String; let at: Double; let who: String; var id: String { sha } }
struct Sign: Decodable, Identifiable { let id: String; let name: String; let until: Double }
struct Device: Decodable, Identifiable { let id: String; let name: String; let seen: Double; let here: Bool }
struct Plan: Decodable { struct Warn: Decodable, Hashable { let path: String; let text: String }; let warn: [Warn]; let files: [Edit] }
struct Edit: Codable, Hashable { let path: String; var text: String?; let was: String?
    // Сервер различает «удалить» (null) и «поля нет», поэтому null пишем явно
    func encode(to e: Encoder) throws { var c = e.container(keyedBy: CodingKeys.self); try c.encode(path, forKey: .path); try c.encode(text, forKey: .text); try c.encode(was, forKey: .was) }
}
struct Imported: Decodable { let count: Int; let skipped: Int; let secrets: [String] }
struct Release: Decodable { let version: String; let build: Int; let size: Int; let notes: String? }
struct ID: Decodable { let id: String; let live: Bool? }
struct Done: Decodable {}
struct Text_: Decodable { let text: String }

extension Date {
    init(ms: Double) { self.init(timeIntervalSince1970: ms / 1000) }
    var ago: String { let f = RelativeDateTimeFormatter(); f.locale = Locale(identifier: "ru_RU"); f.unitsStyle = .short; return timeIntervalSinceNow > -60 ? "только что" : f.localizedString(for: self, relativeTo: .now) }
}
extension Int { var bytes: String { ByteCountFormatter.string(fromByteCount: Int64(self), countStyle: .file) } }
