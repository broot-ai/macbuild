import SwiftUI
import ActivityKit

/// Dynamic Island и экран блокировки: сборка, загрузка IPA, живой iPhone
@available(iOS 16.2, *) @MainActor enum Isle {
    static var on: Bool { (UserDefaults.standard.object(forKey: "island") as? Bool ?? true) && ActivityAuthorizationInfo().areActivitiesEnabled }
    private static func find(_ id: String) -> Activity<BuildActivity>? { Activity<BuildActivity>.activities.first { $0.attributes.build == id && ($0.activityState == .active || $0.activityState == .stale) } }
    static func state(_ b: Build) -> BuildActivity.ContentState {
        let p = b.phase, step = b.steps?.first { $0.status == "in_progress" }?.name, start = p == .running ? b.begun : Date(ms: b.created)
        let text: String = switch p { case .queued: (b.attempt ?? 1) > 1 ? "Снова ждём свободный Mac" : "Ждёт свободный Mac"; case .running: b.files?["ipa"] != nil ? "IPA готов, делаем снимки" : step ?? "Собирается"; case .live: "Нажмите, чтобы открыть"; case .ready: "IPA готов"; case .failed: b.why?.title ?? "Сборка не удалась"; default: p.name }
        return .init(phase: p, step: text, start: start, eta: Store.shared.eta(b), part: nil, took: b.finished.map { max(0, $0 / 1000 - b.begun.timeIntervalSince1970) })
    }
    static func sync(_ b: Build) {
        guard Loads.shared.parts[b.id] == nil else { return }; let s = state(b)
        if let a = find(b.id) { var old = a.content.state; if s.phase == old.phase, s.phase == .running { old.eta = s.eta }; if old != s { put(a, s) } } else if b.status.active { begin(b, s) }
    }
    private static func put(_ a: Activity<BuildActivity>, _ s: BuildActivity.ContentState) { let c = ActivityContent(state: s, staleDate: Date(timeIntervalSinceNow: s.phase.busy ? 3600 : 900)); Task { await a.update(c) } }
    private static func begin(_ b: Build, _ s: BuildActivity.ContentState) { guard on else { return }; _ = try? Activity.request(attributes: BuildActivity(build: b.id, project: b.project ?? b.id, name: b.name, live: b.sim?.live == true), content: .init(state: s, staleDate: Date(timeIntervalSinceNow: 3600))) }
    static func load(_ b: Build, _ part: Double) {
        let s = BuildActivity.ContentState(phase: .download, step: "Скачиваем IPA", start: .now, eta: .now, part: part)
        if let a = find(b.id) { put(a, s) } else { begin(b, s) }
    }
    static func loaded(_ b: Build, ok: Bool) {
        guard let a = find(b.id) else { return }
        if UIApplication.shared.applicationState == .active { Task { await a.end(nil, dismissalPolicy: .immediate) } } else { put(a, .init(phase: ok ? .ready : .failed, step: ok ? "IPA лежит в «Файлах»" : "Файл не скачался", start: .now, eta: .now)) }
    }
    /// Код связки: человек смотрит в «Настройки», а код нужен перед глазами
    static func code(_ c: String?) {
        for a in Activity<BuildActivity>.activities where a.attributes.build == "pair" { Task { await a.end(nil, dismissalPolicy: .immediate) } }
        guard let c else { return }; _ = try? Activity.request(attributes: BuildActivity(build: "pair", project: "pair", name: c, live: false), content: .init(state: .init(phase: .code, step: "Введите код в «Настройках»", start: .now, eta: .now), staleDate: nil))
    }
    /// Человек вернулся в приложение: то, что уже закончилось, больше не занимает место наверху
    static func tidy(all: Bool = false) { for a in Activity<BuildActivity>.activities where a.attributes.build != "pair" && (all || !a.content.state.phase.busy) { Task { await a.end(nil, dismissalPolicy: .immediate) } } }
    static var running: [String] { Activity<BuildActivity>.activities.filter { $0.content.state.phase.busy && $0.content.state.phase != .download }.map(\.attributes.build) }
}

/// То же самое для старых систем: до iOS 16.2 эфира активности нет, и там ничего не происходит
@MainActor enum Island {
    static var allowed: Bool { if #available(iOS 16.2, *) { ActivityAuthorizationInfo().areActivitiesEnabled } else { false } }
    static func sync(_ b: Build) { if #available(iOS 16.2, *) { Isle.sync(b) } }
    static func load(_ b: Build, _ part: Double) { if #available(iOS 16.2, *) { Isle.load(b, part) } }
    static func loaded(_ b: Build, ok: Bool) { if #available(iOS 16.2, *) { Isle.loaded(b, ok: ok) } }
    static func tidy(all: Bool = false) { if #available(iOS 16.2, *) { Isle.tidy(all: all) } }
    static var running: [String] { if #available(iOS 16.2, *) { Isle.running } else { [] } }
    nonisolated static func code(_ c: String?) { Task { @MainActor in if #available(iOS 16.2, *) { Isle.code(c) } } }
}

/// Загрузки IPA. Файлы лежат в «Файлах», в папке приложения, поэтому siboot берёт их прямо оттуда
@MainActor final class Loads: ObservableObject {
    static let shared = Loads()
    // Все экраны следят за Store, поэтому о загрузках сообщаем через него
    var parts: [String: Double] = [:] { willSet { Store.shared.objectWillChange.send() } }
    var changed = 0 { willSet { Store.shared.objectWillChange.send() } }
    private var jobs: [String: Task<URL?, Never>] = [:]
    private var shown = Date.distantPast
    nonisolated static func title(_ b: Build) -> String { b.name.components(separatedBy: CharacterSet(charactersIn: "\\/:*?\"<>|")).joined() + (b.num.map { " \($0)" } ?? "") + ".ipa" }
    static func file(_ b: Build) -> URL { URL.documentsDirectory.appendingPathComponent(title(b)) }
    func have(_ b: Build) -> URL? { _ = changed; let u = Self.file(b); return FileManager.default.fileExists(atPath: u.path) ? u : nil }
    func get(_ b: Build) async -> URL? {
        if let u = have(b) { return u }; if let j = jobs[b.id] { return await j.value }
        parts[b.id] = 0; let id = b.id, bg = UIApplication.shared.beginBackgroundTask(expirationHandler: nil)
        let j = Task { () -> URL? in
            defer { parts[id] = nil; jobs[id] = nil; changed += 1; UIApplication.shared.endBackgroundTask(bg) }
            do {
                Island.load(b, 0)
                let got = try await API.file("/api/builds/\(id)/app.ipa", name: "app.ipa") { [self] p in guard parts[id] != nil else { return }; parts[id] = p; if Date.now.timeIntervalSince(shown) > 0.7 { shown = .now; Island.load(b, p) } }
                // Прошлые версии этого же приложения больше не нужны
                let old = (try? FileManager.default.contentsOfDirectory(at: .documentsDirectory, includingPropertiesForKeys: nil)) ?? [], base = String(Self.title(b).dropLast(".ipa".count + (b.num.map { " \($0)".count } ?? 0)))
                for f in old where f.lastPathComponent.range(of: "^\(NSRegularExpression.escapedPattern(for: base))( \\d+)?\\.ipa$", options: .regularExpression) != nil { try? FileManager.default.removeItem(at: f) }
                try FileManager.default.moveItem(at: got, to: Self.file(b)); Island.loaded(b, ok: true); Buzz.good(); return Self.file(b)
            } catch { let quit = error is CancellationError; Island.loaded(b, ok: false); if quit { Store.shared.put(b) } else { Store.shared.fail(error) }; return nil }
        }
        jobs[id] = j; return await j.value
    }
    func stop(_ id: String) { jobs[id]?.cancel() }
}

/// Приложение закрыто, а сборка идёт. Запрос держит сама система и будит нас, когда что-то изменилось
final class Waiter: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
    static let shared = Waiter(); static let id = "app.verifure.coder.wait"
    @MainActor var done: (() -> Void)?
    // Создание такого сеанса ждёт системную службу, поэтому делаем это не на главном потоке
    private static let net: URLSession = { let c = URLSessionConfiguration.background(withIdentifier: Waiter.id); c.sessionSendsLaunchEvents = true; c.isDiscretionary = false; c.timeoutIntervalForResource = 3600; c.httpCookieStorage = nil; return URLSession(configuration: c, delegate: Waiter.shared, delegateQueue: nil) }()
    @MainActor private var works: [Task<Void, Never>] = []
    func wake() { DispatchQueue.global(qos: .utility).async { _ = Self.net } }
    @MainActor func arm(_ b: Build) {
        guard b.status.active, API.token != nil else { return }; let was = b.status == .running && b.files?["ipa"] != nil ? "ipa" : b.status.rawValue, id = b.id
        DispatchQueue.global(qos: .utility).async { let net = Self.net; net.getAllTasks { l in
            if l.contains(where: { $0.taskDescription == "\(id) \(was)" && $0.state == .running }) { return }; l.filter { $0.taskDescription?.hasPrefix(id) == true }.forEach { $0.cancel() }
            let t = net.downloadTask(with: API.request("/api/builds/\(id)/wait?was=\(was)")); t.taskDescription = "\(id) \(was)"; t.resume()
        } }
    }
    @MainActor func disarm() { DispatchQueue.global(qos: .utility).async { Self.net.getAllTasks { $0.forEach { $0.cancel() } } } }
    func urlSession(_ s: URLSession, downloadTask t: URLSessionDownloadTask, didFinishDownloadingTo u: URL) {
        guard (t.response as? HTTPURLResponse)?.statusCode == 200, let id = t.taskDescription?.split(separator: " ").first.map(String.init) else { return }
        Task { @MainActor in self.works.append(Task { await Store.shared.woke(id) }) }
    }
    func urlSessionDidFinishEvents(forBackgroundURLSession s: URLSession) { Task { @MainActor in for w in self.works { await w.value }; self.works = []; self.done?(); self.done = nil } }
}
