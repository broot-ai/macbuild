import SwiftUI
import AuthenticationServices
import CryptoKit
import UserNotifications
import BackgroundTasks

@MainActor final class Store: ObservableObject {
    static let shared = Store()
    @Published var signedIn = API.token != nil
    @Published var me: Me?
    @Published var projects: [Project] = []
    @Published var builds: [Build] = []
    @Published var loaded = false
    /// Сайт недоступен, показываем сохранённое
    @Published var offline = false
    @Published var problem: String?
    @Published var note: String?
    @Published var release: Release?
    @Published var testNew = false
    @Published var signs: [Sign] = []
    @Published var work: Work?
    @Published var settings = false
    @Published var icons = 0
    @Published var wall = false
    private var bare: Set<String> = []
    @Published var waiting = false
    private var pending: String?
    @Published var tab = 0
    @Published var paths: [[Route]] = [[], [], [], [], []]
    @Published var drafts: [String: [String: Edit]] = [:]
    private var seen: [String: Status] = [:]

    /// У каждой вкладки свой путь, как принято в iOS
    var path: [Route] { get { paths[tab] } set { paths[tab] = newValue } }
    /// Живой iPhone и страницы сайта всегда тёмные
    var dark: Bool { switch path.last { case .live, .web: true; default: false } }
    func last(_ p: Project) -> Build? { builds.first { $0.project == p.id && $0.sim?.live != true } }
    /// Последний IPA, который GitHub ещё хранит
    func ready(_ p: Project) -> Build? { builds.first { $0.project == p.id && $0.status == .success && $0.sim?.live != true && $0.created > Date.now.timeIntervalSince1970 * 1000 - 14 * 864e5 } }
    func sign(_ p: Project) -> Sign? { signs.first { s in builds.contains { $0.id == s.id && $0.project == p.id } } ?? signs.first { $0.name == p.name } }
    /// Когда, скорее всего, закончится: по прошлым сборкам этого же проекта
    func eta(_ b: Build) -> Date {
        let fast = b.sim?.fast == true; var l: [Double] = []
        for x in builds where x.project == b.project && x.status == .success && x.sim?.live != true && (x.sim?.fast == true) == fast { if let f = x.finished { let t = (f - x.created) / 1000; if t > 20, t < 3000 { l.append(t) } } }
        let few = l.prefix(5).sorted(), usual: Double = few.isEmpty ? (fast ? 200 : 420) : few[few.count / 2], e = b.begun.addingTimeInterval(usual)
        return e.timeIntervalSinceNow > 15 ? e : Date(timeIntervalSinceNow: 60)
    }
    /// Виджеты живут отдельно и видят только то, что мы им оставили
    func share() {
        var s = Snapshot(signedIn: signedIn)
        for p in projects.filter({ !$0.archived }).prefix(12) {
            let b = builds.first { $0.project == p.id }
            var x = Snapshot.App(id: p.id, name: p.name, ready: ready(p) != nil)
            x.until = sign(p).map { Date(ms: $0.until) }
            if let b {
                x.state = b.phase; x.build = b.id; x.num = b.num; x.at = Date(ms: b.finished ?? b.created)
                if b.status.active { x.start = b.status == .running ? b.begun : Date(ms: b.created) }
                // Округляем, чтобы виджеты не перерисовывались из-за каждой секунды
                if b.status == .running { let t: Double = (eta(b).timeIntervalSince1970 / 30).rounded() * 30; x.eta = Date(timeIntervalSince1970: t) }
            }
            s.apps.append(x)
        }
        for x in signs { let p = projects.first { sign($0)?.id == x.id }; s.signs.append(Snapshot.Sign(id: x.id, name: x.name, project: p?.id, until: Date(ms: x.until))) }
        if let u = OwnSign.until, signedIn { s.signs.append(Snapshot.Sign(id: "self", name: "Coder Verifure", project: nil, until: u)) }
        s.save()
    }
    private func loadIcons() async {
        for p in projects.prefix(40) { let f = Shared.icon(p.id), at = (try? FileManager.default.attributesOfItem(atPath: f.path)[.modificationDate]) as? Date; if bare.contains(p.id) { continue }; if let at, at.timeIntervalSinceNow > -86400 { continue }
            guard let d = try? await API.data("/projects/\(p.id)/icon"), let i = UIImage(data: d) else { bare.insert(p.id); continue }; let z = CGSize(width: 180, height: 180), fm = UIGraphicsImageRendererFormat(); fm.scale = 1
            if let o = UIGraphicsImageRenderer(size: z, format: fm).image(actions: { _ in i.draw(in: CGRect(origin: .zero, size: z)) }).pngData() { try? o.write(to: f); icons += 1 } }
    }
    /// Скачиваем IPA и сразу ставим: дальше всё показывает окно установки
    func install(_ b: Build) async {
        if Engine.shared.busy { work = Engine.shared.state?.run.running == true ? .install(nil) : .task; return }
        if Loads.shared.have(b) == nil, offline || API.loopback { offline = true; problem = "IPA ещё не скачан. Включите обычный VPN и нажмите «Установить»: файл скачается, и приложение само скажет, когда включить Loopback."; if API.loopback { return } else { problem = nil } }
        guard let u = await Loads.shared.get(b) else { return }; if await Engine.shared.install(u) { work = .install(b) } 
    }
    /// Система разбудила приложение: сборка сменила состояние
    func woke(_ id: String) async {
        guard signedIn else { return }; if projects.isEmpty { await refresh() }; if seen[id] == nil { seen[id] = .running }
        guard let b: Build = try? await API.get("/builds/\(id)") else { return }; put(b); Waiter.shared.arm(b); if !b.status.active, let l: [Build] = try? await API.get("/builds") { builds = l; share() }
        try? await Task.sleep(for: .seconds(1))
    }
    func loadSigns() async { if let l: [Sign] = try? await API.get("/signs") { signs = l; for s in l { Notify.sign(id: s.id, name: s.name, until: Date(ms: s.until)) }; share() } }
    var active: Build? { builds.first { $0.status.active } }
    var update: Release? { release.flatMap { $0.build > Self.build ? $0 : nil } }
    static var build: Int { Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") ?? 0 }
    static var version: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "" }

    init() { if signedIn, let m: Me = API.saved("/me"), let p: [Project] = API.saved("/projects"), let b: [Build] = API.saved("/builds") { me = m; projects = p; builds = b; signs = API.saved("/signs") ?? []; loaded = true }
        if let d = try? Data(contentsOf: Self.draftFile), let v = try? JSONDecoder().decode([String: [String: Edit]].self, from: d) { drafts = v } }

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
        return URL(string: "/app/login?challenge=\(challenge)&name=\(API.query(Phone_.name))", relativeTo: API.site)!.absoluteURL
    }
    private func finish(_ back: URL) async {
        guard !signedIn else { return }
        do {
            guard let code = URLComponents(url: back, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "code" })?.value, let verifier = pending ?? Vault.read("login") else { throw Oops(text: "Вход не завершился. Нажмите «Войти» ещё раз.", code: 0) }
            struct T: Decodable { let token: String }
            let t: T = try await API.post("/app/token", ["code": code, "verifier": verifier, "name": Phone_.name])
            Vault.write(nil, "login"); pending = nil; waiting = false; Vault.write(t.token); API.token = t.token; signedIn = true; await refresh(); Buzz.good()
        } catch { waiting = false; fail(error) }
    }
    func signOut(tell: Bool = true) async {
        if tell { let _: Done? = try? await API.post("/logout") }
        Vault.write(nil); API.token = nil; API.forget(); UserDefaults.standard.removeObject(forKey: "signs-wait"); offline = false; signedIn = false; signs = []; settings = false; Waiter.shared.disarm(); Island.tidy(all: true); share(); me = nil; projects = []; builds = []; loaded = false; paths = [[], [], [], [], []]; tab = 0; UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
    }
    func fail(_ e: Error) { if e is CancellationError || Task.isCancelled { return }; if (e as? Oops)?.code == 401 { problem = e.localizedDescription; Task { await signOut(tell: false) }; return }; if (e as? Oops)?.code == 428 { Task { me = try? await API.get("/me") }; return }
        problem = (e as? Oops)?.code == 0 && API.loopback ? "Включён Loopback, поэтому обычный VPN выключен и сайт недоступен. Установка скачанных приложений работает. Для сборок и загрузок включите обычный VPN." : e.localizedDescription; Buzz.bad() }

    // MARK: данные
    func refresh() async {
        guard signedIn else { return }
        do {
            let m: Me = try await API.get("/me"); me = m; guard m.user != nil, !m.gated else { loaded = true; return }
            async let p: [Project] = API.get("/projects"); async let b: [Build] = API.get("/builds"); (projects, builds) = try await (p, b); loaded = true; offline = false
            for id in UserDefaults.standard.stringArray(forKey: "signs-wait") ?? [] { if let _: Done = try? await API.post("/signs", ["id": id]) { UserDefaults.standard.set((UserDefaults.standard.stringArray(forKey: "signs-wait") ?? []).filter { $0 != id }, forKey: "signs-wait") } }
            for id in Island.running where builds.first(where: { $0.id == id })?.status.active != true { if let b: Build = try? await API.get("/builds/\(id)") { Island.sync(b) } }
            if let a = active { Island.sync(a) }; share(); Task { await loadSigns(); await loadIcons() }
            if seen.isEmpty { seen = Dictionary(builds.map { ($0.id, $0.status) }, uniquingKeysWith: { a, _ in a }) }
        } catch {
            // Есть сохранённый список: не пугаем ошибкой, а говорим об этом строкой над ним
            if (error as? Oops)?.code == 0, me != nil, loaded { offline = true; return }; loaded = true; fail(error)
        }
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
        if let was = seen[b.id], was.active, b.status == .success, b.sim?.live != true, UserDefaults.standard.bool(forKey: "autoload") { Task { _ = await Loads.shared.get(b) } }
        seen[b.id] = b.status; Island.sync(b); share()
    }
    /// Живой iPhone берём с таким же экраном, как в руках: тогда на весь экран он ложится точка в точку
    static var mine: String? { guard UIDevice.current.userInterfaceIdiom == .phone else { return nil }; let w = UIScreen.main.nativeBounds.width; return w >= 1284 ? "iPhone 17 Pro Max" : w >= 1260 ? "iPhone Air" : "iPhone 17 Pro" }
    func start(_ p: Project, fast: Bool = false, live: Bool = false) async -> String? {
        do {
            var sim = p.sim ?? Sim(); sim.fast = fast ? true : nil; sim.live = nil; if live, let mine = Self.mine { sim.device = mine }
            let r: ID = try await API.post("/builds", ["project": p.id, "sim": API.json(sim), "live": live])
            Buzz.tap(); Task { await Notify.ask() }; Refresh.plan(); builds = (try? await API.get("/builds")) ?? builds; seen[r.id] = .queued; if let b = builds.first(where: { $0.id == r.id }) { Island.sync(b); Waiter.shared.arm(b) }; share(); return r.id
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
        switch u.host() { case "project": tab = 0; path = [.project(id)]; case "build": tab = 0; path = [.build(id)]; case "live": tab = 0; path = [.live(id)]; case "settings": settings = true; case "tap": OneTap.back(u); case "install": tab = 0; Task { if let b: Build = try? await API.get("/builds/\(id)") { path = b.project.map { [.project($0)] } ?? []; await install(b) } }; default: break }
    }
}
enum Route: Hashable { case project(String), build(String), live(String), code(String, String?, Int?), ai(String, String?), versions(String), history(String), loopback, pairing, appleID, certs, move, help, about, oneTap, recipes, recipe(String), patterns, pattern(String), asks, road(String), listing(String), rules, tool(String), guides, topic(String), agents, access, admin }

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
        if b.sim?.live == true || UserDefaults.standard.object(forKey: "notify") as? Bool == false { return }; let c = UNMutableNotificationContent(); c.title = b.name; c.body = b.status == .success ? "IPA готов. Можно ставить на iPhone." : b.status == .failure ? (b.why?.title ?? "Сборка не удалась. Откройте, чтобы увидеть причину.") : "Сборка остановлена."
        c.sound = .default; c.userInfo = ["url": "coderverifure://build/\(b.id)"]; UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "b-\(b.id)", content: c, trigger: nil))
    }
    static func sign(id: String, name: String, until: Date) {
        let at = until.addingTimeInterval(-86400); let n = UNUserNotificationCenter.current(); n.removePendingNotificationRequests(withIdentifiers: ["s-\(id)"]); guard at > .now else { return }
        let c = UNMutableNotificationContent(); c.title = "\(name): завтра закончится подпись"; c.body = "Включите Loopback и нажмите «Продлить» в разделе «Установка». Не удаляйте приложение, иначе пропадут данные."; c.sound = .default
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
    static let until: Date? = Shared.profile?["ExpirationDate"] as? Date
}
/// Настоящее название модели: система отдаёт только код вроде iPhone18,2
enum Phone_ {
    static let name: String = {
        var n = 0; sysctlbyname("hw.machine", nil, &n, nil, 0); var c = [CChar](repeating: 0, count: max(n, 1)); sysctlbyname("hw.machine", &c, &n, nil, 0)
        let k = ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] ?? String(cString: c)
        return ["iPhone18,1": "iPhone 17 Pro", "iPhone18,2": "iPhone 17 Pro Max", "iPhone18,3": "iPhone 17", "iPhone18,4": "iPhone Air", "iPhone17,1": "iPhone 16 Pro", "iPhone17,2": "iPhone 16 Pro Max", "iPhone17,3": "iPhone 16", "iPhone17,4": "iPhone 16 Plus", "iPhone17,5": "iPhone 16e", "iPhone16,1": "iPhone 15 Pro", "iPhone16,2": "iPhone 15 Pro Max", "iPhone15,4": "iPhone 15", "iPhone15,5": "iPhone 15 Plus", "iPhone15,2": "iPhone 14 Pro", "iPhone15,3": "iPhone 14 Pro Max", "iPhone14,7": "iPhone 14", "iPhone14,8": "iPhone 14 Plus", "iPhone14,2": "iPhone 13 Pro", "iPhone14,3": "iPhone 13 Pro Max", "iPhone14,4": "iPhone 13 mini", "iPhone14,5": "iPhone 13"][k] ?? UIDevice.current.model
    }()
}
