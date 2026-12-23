import SwiftUI
import AuthenticationServices
import CryptoKit
import UserNotifications
import BackgroundTasks

@MainActor @Observable final class Store {
    static let shared = Store()
    var signedIn = API.token != nil
    var me: Me?
    var projects: [Project] = []
    var builds: [Build] = []
    var loaded = false
    var problem: String?
    var note: String?
    var release: Release?
    var testNew = false
    var waiting = false
    @ObservationIgnored private var pending: String?
    var tab = 0
    var paths: [[Route]] = [[], [], [], []]
    var drafts: [String: [String: Edit]] = [:]
    @ObservationIgnored private var seen: [String: Status] = [:]

    /// У каждой вкладки свой путь, как принято в iOS
    var path: [Route] { get { paths[tab] } set { paths[tab] = newValue } }
    var active: Build? { builds.first { $0.status.active } }
    var update: Release? { release.flatMap { $0.build > Self.build ? $0 : nil } }
    static var build: Int { Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") ?? 0 }
    static var version: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "" }

    init() { if let d = try? Data(contentsOf: Self.draftFile), let v = try? JSONDecoder().decode([String: [String: Edit]].self, from: d) { drafts = v } }

    // MARK: вход
    /// Обычный путь: вход в браузере, который выбран на iPhone. Там человек уже вошёл в GitHub
    func signIn() async {
        let link = ask()
        if await UIApplication.shared.open(link) { waiting = true } else { fail(Oops(text: "Браузер не открылся. Попробуйте войти внутри приложения.", code: 0)) }
    }
    /// Запасной путь: окно входа поверх приложения
    func signInHere(_ anchor: ASPresentationAnchor?) async {
        do { let back = try await WebLogin(anchor).run(ask()); await finish(back) }
        catch let e as ASWebAuthenticationSessionError where e.code == .canceledLogin {} catch { fail(error) }
    }
    private func ask() -> URL {
        let verifier = SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) }.url64, challenge = Data(SHA256.hash(data: Data(verifier.utf8))).url64
        // Пока открыт браузер, система может закрыть приложение, поэтому секрет входа ждёт в связке ключей
        Vault.write(verifier, "login"); pending = verifier
        return URL(string: "/app/login?challenge=\(challenge)&name=\(API.query(UIDevice.current.name))", relativeTo: API.site)!.absoluteURL
    }
    private func finish(_ back: URL) async {
        guard !signedIn else { return }
        do {
            guard let code = URLComponents(url: back, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "code" })?.value, let verifier = pending ?? Vault.read("login") else { throw Oops(text: "Вход не завершился. Нажмите «Войти» ещё раз.", code: 0) }
            struct T: Decodable { let token: String }
            let t: T = try await API.post("/app/token", ["code": code, "verifier": verifier, "name": UIDevice.current.name])
            Vault.write(nil, "login"); pending = nil; waiting = false; Vault.write(t.token); API.token = t.token; signedIn = true; await refresh(); Buzz.good()
        } catch { waiting = false; fail(error) }
    }
    func signOut(tell: Bool = true) async {
        if tell { let _: Done? = try? await API.post("/logout") }
        Vault.write(nil); API.token = nil; signedIn = false; me = nil; projects = []; builds = []; loaded = false; paths = [[], [], [], []]; tab = 0; UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
    }
    func fail(_ e: Error) { if e is CancellationError || Task.isCancelled { return }; if (e as? Oops)?.code == 401 { problem = e.localizedDescription; Task { await signOut(tell: false) }; return }; if (e as? Oops)?.code == 428 { Task { me = try? await API.get("/me") }; return }; problem = e.localizedDescription; Buzz.bad() }

    // MARK: данные
    func refresh() async {
        guard signedIn else { return }
        do {
            let m: Me = try await API.get("/me"); me = m; guard m.user != nil, !m.gated else { loaded = true; return }
            async let p: [Project] = API.get("/projects"); async let b: [Build] = API.get("/builds"); (projects, builds) = try await (p, b); loaded = true
            if seen.isEmpty { seen = Dictionary(builds.map { ($0.id, $0.status) }, uniquingKeysWith: { a, _ in a }) }
        } catch { loaded = true; fail(error) }
        await checkUpdate()
    }
    func checkUpdate() async { guard let (d, r) = try? await API.net.data(from: URL(string: "/app/version.json", relativeTo: API.site)!), (r as? HTTPURLResponse)?.statusCode == 200 else { return }; release = try? JSONDecoder().decode(Release.self, from: d) }
    /// Пока приложение открыто, следим за сборками. В фоне это делает система, когда захочет
    func pulse() async {
        for b in builds.filter({ $0.status.active }).prefix(3) { if let n: Build = try? await API.get("/builds/\(b.id)") { put(n) } }
    }
    func put(_ b: Build) {
        if let i = builds.firstIndex(where: { $0.id == b.id }) { builds[i] = b } else { builds.insert(b, at: 0) }
        if let was = seen[b.id], was.active, !b.status.active { Notify.finished(b); if b.status == .success { Buzz.good() } else { Buzz.bad() }; Task { projects = (try? await API.get("/projects")) ?? projects } }
        seen[b.id] = b.status
    }
    /// Живой iPhone берём с таким же экраном, как в руках: тогда на весь экран он ложится точка в точку
    static var mine: String? { guard UIDevice.current.userInterfaceIdiom == .phone else { return nil }; let w = UIScreen.main.nativeBounds.width; return w >= 1284 ? "iPhone 17 Pro Max" : w >= 1260 ? "iPhone Air" : "iPhone 17 Pro" }
    func start(_ p: Project, fast: Bool = false, live: Bool = false) async -> String? {
        do {
            var sim = p.sim ?? Sim(); sim.fast = fast ? true : nil; sim.live = nil; if live, let mine = Self.mine { sim.device = mine }
            let r: ID = try await API.post("/builds", ["project": p.id, "sim": API.json(sim), "live": live])
            Buzz.tap(); Task { await Notify.ask() }; Refresh.plan(); builds = (try? await API.get("/builds")) ?? builds; seen[r.id] = .queued; return r.id
        } catch { fail(error); return nil }
    }
    func project(_ id: String?) -> Project? { projects.first { $0.id == id } }

    // MARK: черновики
    private static var draftFile: URL { let d = URL.applicationSupportDirectory; try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true); return d.appendingPathComponent("drafts.json") }
    func draft(_ p: String, _ e: Edit?, path: String) { if let e { drafts[p, default: [:]][path] = e } else { drafts[p]?[path] = nil }; if drafts[p]?.isEmpty == true { drafts[p] = nil }; let v = drafts, f = Self.draftFile; Task.detached(priority: .utility) { try? JSONEncoder().encode(v).write(to: f, options: [.atomic, .completeFileProtection]) } }
    func saveDrafts(_ p: String) async throws -> CodeList {
        let l = (drafts[p] ?? [:]).values.sorted { $0.path < $1.path }, r: CodeList = try await API.post("/code/save", ["project": p, "files": API.json(l)]); for e in l { draft(p, nil, path: e.path) }; Buzz.good(); return r
    }
    // MARK: ссылки coderverifure://
    func open(_ u: URL) {
        guard u.scheme == "coderverifure" else { return }; if u.host() == "auth" { Task { await finish(u) }; return }; guard signedIn else { return }; let id = u.lastPathComponent
        switch u.host() { case "project": tab = 0; path = [.project(id)]; case "build": tab = 0; path = [.build(id)]; case "live": tab = 0; path = [.live(id)]; default: break }
    }
}
enum Route: Hashable { case project(String), build(String), live(String), code(String, String?, Int?), ai(String, String?), versions(String), web(String, String) }

extension Data { var url64: String { base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "") } }

@MainActor final class WebLogin: NSObject, ASWebAuthenticationPresentationContextProviding {
    let anchor: ASPresentationAnchor?; var session: ASWebAuthenticationSession?
    init(_ a: ASPresentationAnchor?) { anchor = a }
    func run(_ u: URL) async throws -> URL {
        try await withCheckedThrowingContinuation { c in
            let s = ASWebAuthenticationSession(url: u, callbackURLScheme: "coderverifure") { url, e in if let url { c.resume(returning: url) } else { c.resume(throwing: e ?? CancellationError()) } }
            s.presentationContextProvider = self; session = s; if !s.start() { c.resume(throwing: Oops(text: "Не открылось окно входа. Попробуйте ещё раз.", code: 0)) }
        }
    }
    func presentationAnchor(for s: ASWebAuthenticationSession) -> ASPresentationAnchor { anchor ?? ASPresentationAnchor() }
}
@MainActor enum Buzz { static func good() { UINotificationFeedbackGenerator().notificationOccurred(.success) }; static func bad() { UINotificationFeedbackGenerator().notificationOccurred(.error) }; static func tap() { UIImpactFeedbackGenerator(style: .medium).impactOccurred() } }

enum Notify {
    static func ask() async { _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) }
    static func finished(_ b: Build) {
        if b.sim?.live == true { return }; let c = UNMutableNotificationContent(); c.title = b.name; c.body = b.status == .success ? "IPA готов. Можно ставить на iPhone." : b.status == .failure ? (b.why?.title ?? "Сборка не удалась. Откройте, чтобы увидеть причину.") : "Сборка остановлена."
        c.sound = .default; c.userInfo = ["url": "coderverifure://build/\(b.id)"]; UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "b-\(b.id)", content: c, trigger: nil))
    }
    static func sign(id: String, name: String, until: Date) {
        let at = until.addingTimeInterval(-86400); let n = UNUserNotificationCenter.current(); n.removePendingNotificationRequests(withIdentifiers: ["s-\(id)"]); guard at > .now else { return }
        let c = UNMutableNotificationContent(); c.title = "\(name): завтра закончится подпись"; c.body = "Включите Loopback, откройте siboot и нажмите Refresh. Не удаляйте приложение, иначе пропадут данные."; c.sound = .default
        n.add(UNNotificationRequest(identifier: "s-\(id)", content: c, trigger: UNTimeIntervalNotificationTrigger(timeInterval: at.timeIntervalSinceNow, repeats: false)))
    }
    static func drop(_ id: String) { UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["s-\(id)"]) }
}
enum Refresh {
    static let id = "app.verifure.coder.refresh"
    static func plan() { let r = BGAppRefreshTaskRequest(identifier: id); r.earliestBeginDate = Date(timeIntervalSinceNow: 300); try? BGTaskScheduler.shared.submit(r) }
}
/// До какого дня работает подпись самого приложения: Apple пишет это внутрь установленной программы
enum OwnSign {
    static let until: Date? = {
        guard let u = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"), let d = try? Data(contentsOf: u), let a = d.range(of: Data("<plist".utf8)), let z = d.range(of: Data("</plist>".utf8)) else { return nil }
        return ((try? PropertyListSerialization.propertyList(from: d[a.lowerBound..<z.upperBound], format: nil)) as? [String: Any])?["ExpirationDate"] as? Date
    }()
}
