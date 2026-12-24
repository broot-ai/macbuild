import SwiftUI
import UserNotifications

@main struct CoderVerifureApp: App {
    @UIApplicationDelegateAdaptor(Hands.self) private var hands
    @StateObject private var store = Store.shared
    @AppStorage("look") private var look = 0
    var body: some Scene {
        WindowGroup {
            Root().modifier(Splash()).environmentObject(store).environmentObject(Engine.shared).tint(.tone).preferredColorScheme(store.dark ? ColorScheme.dark : scheme(look)).onOpenURL { store.open($0) }
                .task { await store.refresh(); if let u = OwnSign.until { Notify.sign(id: "self", name: "Coder Verifure", until: u) }
                    #if DEBUG
                    if let r = ProcessInfo.processInfo.environment["CV_OPEN"], let u = URL(string: r) { store.open(u) }
                    if let t = ProcessInfo.processInfo.environment["CV_TAB"], let n = Int(t) { store.tab = n }
                    if let c = ProcessInfo.processInfo.environment["CV_PUSH"], !c.isEmpty { let a = c.split(separator: ":", maxSplits: 2).map(String.init) + ["", ""]
                        switch a[0] { case "wall": store.wall = true; case "crypto": let r: String? = try? await Engine.shared.ask("crypto"); _ = r; let t: String? = try? await Engine.shared.ask("selftest"); store.problem = t ?? Engine.shared.broken ?? "нет ответа"; case "pair": store.engine("pair"); case "help": store.path = [.help]; case "about": store.path = [.about]; case "road": store.path = [.road("all")]; case "listing": store.path = [.listing("all")]; case "recipe": store.path = [.recipes, .recipe("list")]; case "asks": store.path = [.asks]; case "patterns": store.path = [.patterns]; case "pattern": store.path = [.patterns, .pattern(a[1])]; case "tap": store.path = [.oneTap]; case "offline": store.offline = true; case "ipa": if await Engine.shared.install(URL(fileURLWithPath: a[1])) { store.work = .install(nil) }; case "code": store.path = [.code(a[1], nil, nil)]; case "edit": store.path = [.code(a[1], a[2], 3)]; case "ai": store.path = [.ai(a[1], a[2])]; case "versions": store.path = [.versions(a[1])]; case "tool": store.path = [.tool(a[1])]; case "guides": store.path = [.guides]; case "topic": store.path = [.guides, .topic(a[1])]; case "agents": store.path = [.agents]; case "access": store.path = [.access]; case "admin": store.path = [.admin]; case "loop": store.path = [.loopback]; default: store.testNew = true } }
                    #endif
                }
        }
        .backgroundTask(.appRefresh(Refresh.id)) { await Store.shared.background() }
    }
}
extension Store {
    func background() async { guard signedIn else { return }; if builds.isEmpty { await refresh() } else { await pulse() }; if let a = active { Refresh.plan(); Waiter.shared.arm(a) } }
}
final class Hands: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool { UNUserNotificationCenter.current().delegate = self; Waiter.shared.wake()
        Hand.start = { p in let s = Store.shared; if s.projects.isEmpty { await s.refresh() }; guard let x = s.projects.first(where: { p == nil ? !$0.archived : $0.id == p }) else { return }; _ = await s.start(x) }
        Hand.stop = { b in let _: Done = try await API.post("/builds/\(b)/cancel"); try? await Task.sleep(for: .seconds(2)); await Store.shared.woke(b) }
        return true }
    func application(_ a: UIApplication, handleEventsForBackgroundURLSession id: String, completionHandler: @escaping () -> Void) { if id == Waiter.id { Waiter.shared.done = completionHandler; Waiter.shared.wake() } else { completionHandler() } }
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification) async -> UNNotificationPresentationOptions { [.banner, .sound] }
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse) async { if let s = r.notification.request.content.userInfo["url"] as? String, let u = URL(string: s) { await MainActor.run { Store.shared.open(u) } } }
}

/// 0: как в системе, 1: светлое, 2: тёмное
func scheme(_ n: Int) -> ColorScheme? { n == 1 ? .light : n == 2 ? .dark : nil }
struct Root: View {
    @EnvironmentObject private var store: Store; @Environment(\.scenePhase) private var phase
    @ViewBuilder private var wall: some View {
        #if DEBUG
        WidgetWall()
        #endif
    }
    var body: some View {
        Group { if store.wall { wall } else if !store.signedIn { Login() } else if store.me?.gated == true { Gate() } else { Tabs() } }
            .animation(.smooth, value: store.signedIn).animation(.smooth, value: store.me?.gated)
            .alert("Не получилось", isPresented: Binding(get: { store.problem != nil }, set: { if !$0 { store.problem = nil } })) { Button("Понятно", role: .cancel) {} } message: { Text(store.problem ?? "") }
            .overlay(alignment: .top) { if let n = store.note { Label(n, systemImage: "checkmark.circle.fill").font(.subheadline.weight(.medium)).padding(.horizontal, 18).padding(.vertical, 12).glass(22).padding(.horizontal).padding(.top, 6).transition(.move(edge: .top).combined(with: .opacity)).task(id: n) { try? await Task.sleep(for: .seconds(2.6)); withAnimation { store.note = nil } } } }
            .animation(.smooth, value: store.note)
            .onReceive(Engine.shared.$state) { if $0?.device.vpn == true, !UserDefaults.standard.bool(forKey: "loop-set") { UserDefaults.standard.set(true, forKey: "loop-set") } }.onReceive(Engine.shared.$problem) { if let p = $0 { store.problem = p; DispatchQueue.main.async { Engine.shared.problem = nil } } }
            .sheet(item: $store.work) { EngineSheet(work: $0) }.sheet(isPresented: $store.settings) { Settings() }
            .change(of: phase) { _, p in if p == .active { Island.tidy(); if store.loaded { Task { await store.refresh() } } }; if p == .background { for b in store.builds where b.status.active { Refresh.plan(); Waiter.shared.arm(b) } } }
            .task(id: store.active?.id) { while !Task.isCancelled, store.active != nil { try? await Task.sleep(for: .seconds(8)); if !Task.isCancelled { await store.pulse() } } }
    }
}
struct Tabs: View {
    @EnvironmentObject private var store: Store
    var body: some View { tabs.shrinkingTabs().modifier(NowBar(build: store.active.flatMap { b in store.path.last == .build(b.id) || store.path.last == .live(b.id) ? nil : b })) }
    @ViewBuilder private var tabs: some View {
        if #available(iOS 18, *) {
            TabView(selection: $store.tab) {
                Tab("Приложения", systemImage: "square.stack.3d.up.fill", value: 0) { Projects() }
                Tab("Установка", systemImage: "square.and.arrow.down.fill", value: 4) { Installer() }
                Tab("Сборки", systemImage: "hammer.fill", value: 1) { Builds() }
                Tab("Инструменты", systemImage: "wrench.and.screwdriver.fill", value: 2) { Tools() }
                Tab("Поиск", systemImage: "magnifyingglass", value: 3, role: .search) { Finder() }
            }
        } else {
            TabView(selection: $store.tab) {
                Projects().tabItem { Label("Приложения", systemImage: "square.stack.3d.up.fill") }.tag(0)
                Installer().tabItem { Label("Установка", systemImage: "square.and.arrow.down.fill") }.tag(4)
                Builds().tabItem { Label("Сборки", systemImage: "hammer.fill") }.tag(1)
                Tools().tabItem { Label("Инструменты", systemImage: "wrench.and.screwdriver.fill") }.tag(2)
                Finder().tabItem { Label("Поиск", systemImage: "magnifyingglass") }.tag(3)
            }
        }
    }
}
/// Идущая сборка видна над вкладками из любого раздела, как музыка в плеере
struct NowBar: ViewModifier {
    let build: Build?; @EnvironmentObject private var store: Store
    func body(content: Content) -> some View { if #available(iOS 26.1, *) { content.tabViewBottomAccessory(isEnabled: build != nil) { if let build { row(build) } } } else { content } }
    private func row(_ b: Build) -> some View {
        Button { store.open(URL(string: "coderverifure://\(b.sim?.live == true ? "live" : "build")/\(b.id)")!) } label: {
            HStack(spacing: 12) { AppIcon(id: b.project ?? b.id, name: b.name, size: 30); VStack(alignment: .leading, spacing: 0) { Text(b.name).font(.subheadline.weight(.semibold)); Text(b.steps?.first { $0.status == "in_progress" }?.name ?? b.status.name).font(.caption).foregroundStyle(.secondary) }.lineLimit(1); Spacer(); Tick(since: Date(ms: b.created)).font(.subheadline).foregroundStyle(.secondary) }.padding(.horizontal, 16).contentShape(.rect)
        }.buttonStyle(.plain).accessibilityHint("Открыть сборку")
    }
}
struct Login: View {
    @EnvironmentObject private var store: Store; @State private var busy = false; @State private var window: UIWindow?
    var body: some View {
        ZStack(alignment: .bottom) {
            Color.clear.overlay { Image("Hero").resizable().scaledToFill() }.clipped().overlay { LinearGradient(stops: [.init(color: .black.opacity(0.5), location: 0), .init(color: .clear, location: 0.25), .init(color: .clear, location: 0.42), .init(color: .night, location: 0.86)], startPoint: .top, endPoint: .bottom) }.ignoresSafeArea().accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: -20) { Text("CODER"); Text("VERIFURE") }.font(.show(104)).lineLimit(1).minimumScaleFactor(0.5).accessibilityElement(children: .ignore).accessibilityLabel("Coder Verifure").accessibilityAddTraits(.isHeader)
                Text("Соберите приложение для iPhone прямо с iPhone. Mac не нужен.").font(.title3).foregroundStyle(.white.opacity(0.85))
                Button { busy = true; Task { await store.signIn(); busy = false } } label: { Text(store.waiting ? "Открыть браузер ещё раз" : "Войти через GitHub").fontWeight(.semibold).frame(maxWidth: .infinity).padding(.vertical, 5) }.mainButton(gold: true).disabled(busy)
                if store.waiting {
                    HStack(spacing: 10) { ProgressView().tint(.gold); Text("Ждём вход в браузере. Нажмите там «Войти в приложение».").font(.subheadline) }
                    Button("Не получается? Войти прямо здесь") { Task { await store.signInHere(window) } }.font(.subheadline).frame(maxWidth: .infinity)
                }
                Link("Задать вопрос в Telegram", destination: URL(string: "https://t.me/verifure")!).font(.subheadline).frame(maxWidth: .infinity).foregroundStyle(.secondary)
            }.padding(24)
        }.environment(\.colorScheme, .dark).background(WindowReader(window: $window))
    }
}
struct WindowReader: UIViewRepresentable { @Binding var window: UIWindow?; func makeUIView(context: Context) -> UIView { UIView() }; func updateUIView(_ v: UIView, context: Context) { DispatchQueue.main.async { if window !== v.window { window = v.window } } } }

struct Gate: View {
    @EnvironmentObject private var store: Store; @Environment(\.openURL) private var openURL; @State private var busy = false
    var body: some View {
        VStack(spacing: 22) {
            Spacer(); Image(systemName: "paperplane.fill").font(.system(size: 46)).foregroundStyle(.gold).frame(width: 108, height: 108).glass(32)
            Text("Привяжите Telegram").font(.show(50)).multilineTextAlignment(.center)
            Text("Бот пришлёт готовое приложение и следит за сборкой, когда всё закрыто. Нажмите в боте «Старт» и вернитесь сюда.").multilineTextAlignment(.center).foregroundStyle(.secondary)
            Spacer()
            Button { busy = true; Task { struct L: Decodable { let url: String }; do { let l: L = try await API.post("/telegram/link"); if let u = URL(string: l.url) { openURL(u) } } catch { store.fail(error) }; busy = false } } label: { Text("Открыть бота").fontWeight(.semibold).frame(maxWidth: .infinity).padding(.vertical, 5) }.mainButton(gold: true).disabled(busy)
            Button("Выйти") { Task { await store.signOut() } }.foregroundStyle(.secondary)
        }.padding(24).frame(maxWidth: 520).frame(maxWidth: .infinity, maxHeight: .infinity).background { Backdrop() }
            .task { while !Task.isCancelled { try? await Task.sleep(for: .seconds(3)); if let m: Me = try? await API.get("/me") { store.me = m; if !m.gated { await store.refresh(); return } } } }
    }
}
