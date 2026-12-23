import SwiftUI
import WebKit
import AppIntents

struct Tools: View {
    @Environment(Store.self) private var store; @State private var find = ""
    var body: some View {
        @Bindable var store = store
        NavigationStack(path: $store.paths[2]) {
            ScrollView { LazyVStack(alignment: .leading, spacing: 26) {
                ForEach(toolGroups, id: \.0) { g in let l = g.1.filter { find.isEmpty || "\($0.name) \($0.text)".localizedCaseInsensitiveContains(find) }
                    if !l.isEmpty { VStack(alignment: .leading, spacing: 12) { Text(g.0).font(.title3.bold()); LazyVGrid(columns: [GridItem(.adaptive(minimum: 155), spacing: 12)], spacing: 12) { ForEach(l, id: \.id) { t in
                        NavigationLink(value: Route.web(t.name, "/toolkit/?tool=\(t.id)")) { VStack(alignment: .leading, spacing: 10) { Image(systemName: t.icon).font(.title2).foregroundStyle(.gold).frame(height: 28); Text(t.name).font(.headline).multilineTextAlignment(.leading); Text(t.text).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.leading); Spacer(minLength: 0) }.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) }.buttonStyle(.plain) } } } } }
                if find.isEmpty { VStack(alignment: .leading, spacing: 12) { Text("Готовые файлы").font(.title3.bold()); NavigationLink(value: Route.web("Проверка IPA", "/ipa/")) { HStack(spacing: 14) { Image(systemName: "shippingbox.and.arrow.backward").font(.title2).foregroundStyle(.gold); VStack(alignment: .leading) { Text("Проверить IPA").font(.headline); Text("Посмотрим, что внутри и всё ли в порядке").font(.footnote).foregroundStyle(.secondary) }; Spacer() }.panel() }.buttonStyle(.plain) } }
            }.padding(18).frame(maxWidth: 900).frame(maxWidth: .infinity) }.ground().navigationTitle("Инструменты").searchable(text: $find, prompt: "Найти инструмент").modifier(Destinations())
        }
    }
}
/// Инструменты и инструкции живут на сайте, поэтому обновляются без новой сборки приложения
struct WebPanel: View {
    let title: String; let path: String; @State private var busy = true; @State private var share: URL?; @State private var problem: String?
    var body: some View {
        Web(path: path, busy: $busy, share: $share, problem: $problem).ignoresSafeArea(.container, edges: .bottom).background { Backdrop() }.overlay { if let problem { ContentUnavailableView("Не открылось", systemImage: "wifi.slash", description: Text(problem)) } else if busy { ProgressView().controlSize(.large) } }.navigationTitle(title).navigationBarTitleDisplayMode(.inline).toolbar(.hidden, for: .tabBar)
            .sheet(isPresented: Binding(get: { share != nil }, set: { if !$0 { share = nil } })) { if let share { ShareSheet(url: share).presentationDetents([.medium, .large]) } }
    }
}
struct ShareSheet: UIViewControllerRepresentable { let url: URL; func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: [url], applicationActivities: nil) }; func updateUIViewController(_ v: UIActivityViewController, context: Context) {} }
struct Web: UIViewRepresentable {
    let path: String; @Binding var busy: Bool; @Binding var share: URL?; @Binding var problem: String?
    func makeCoordinator() -> Hand { Hand(self) }
    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration(); c.applicationNameForUserAgent = "CoderVerifureApp/\(Store.version)"; c.websiteDataStore = .nonPersistent(); c.allowsInlineMediaPlayback = true
        let v = WKWebView(frame: .zero, configuration: c); v.navigationDelegate = context.coordinator; v.uiDelegate = context.coordinator; v.isOpaque = false; v.backgroundColor = .clear; v.scrollView.backgroundColor = .clear; v.allowsBackForwardNavigationGestures = true
        Task { struct S: Decodable { let name, value: String }
            if API.token != nil, let s: S = try? await API.post("/app/web"), let k = HTTPCookie(properties: [.name: s.name, .value: s.value, .domain: API.site.host()!, .path: "/", .secure: "TRUE", HTTPCookiePropertyKey("HttpOnly"): "TRUE"]) { await c.websiteDataStore.httpCookieStore.setCookie(k) }
            v.load(URLRequest(url: URL(string: path, relativeTo: API.site)!.absoluteURL)) }
        return v
    }
    func updateUIView(_ v: WKWebView, context: Context) {}
    @MainActor final class Hand: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
        let box: Web; private var files: [ObjectIdentifier: URL] = [:]
        init(_ b: Web) { box = b }
        func webView(_ v: WKWebView, didFinish n: WKNavigation!) { box.busy = false }
        func webView(_ v: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { if (e as NSError).code != NSURLErrorCancelled, (e as NSError).code != 102 { box.problem = "Проверьте интернет. В России может понадобиться VPN." } }
        func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
            if a.shouldPerformDownload { return .download }; guard let u = a.request.url else { return .cancel }
            // Со своего сайта не уходим: чужие адреса открывает Safari или нужное приложение
            if a.targetFrame?.isMainFrame ?? true, u.host() != API.site.host(), u.scheme != "about", u.scheme != "blob" { await UIApplication.shared.open(u); return .cancel }; return .allow
        }
        func webView(_ v: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures w: WKWindowFeatures) -> WKWebView? { if let u = a.request.url { UIApplication.shared.open(u) }; return nil }
        func webView(_ v: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
        func webView(_ v: WKWebView, navigationResponse r: WKNavigationResponse, didBecome d: WKDownload) { d.delegate = self }
        func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename n: String) async -> URL? { let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString); try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true); let u = dir.appendingPathComponent(n); files[ObjectIdentifier(d)] = u; return u }
        func downloadDidFinish(_ d: WKDownload) { box.share = files.removeValue(forKey: ObjectIdentifier(d)); Buzz.good() }
    }
}
struct Profile: View {
    @Environment(Store.self) private var store; @State private var signs: [Sign] = []; @State private var devices: [Device] = []; @State private var out = false; @State private var part: Double?; @State private var ipa: URL?; @State private var export = false; @State private var guide = false
    var body: some View {
        @Bindable var store = store
        NavigationStack(path: $store.paths[3]) { List {
            if let u = store.me?.user { HStack(spacing: 16) { AsyncImage(url: u.avatar.flatMap(URL.init)) { $0.resizable() } placeholder: { Color.card }.frame(width: 62, height: 62).clipShape(Circle()).accessibilityHidden(true); VStack(alignment: .leading) { Text(u.login).font(.title2.bold()); Text("Вход через GitHub").foregroundStyle(.secondary) } }.listRowBackground(Color.clear) }
            if let r = store.update { Section { VStack(alignment: .leading, spacing: 12) { Label("Вышла новая версия \(r.version)", systemImage: "arrow.down.app.fill").font(.headline); if let n = r.notes, !n.isEmpty { Text(n).foregroundStyle(.secondary) }; if let part { ProgressView(value: part).tint(.gold) } else { Button("Скачать, \(r.size.bytes)") { part = 0; Task { do { ipa = try await API.file("/app/CoderVerifure.ipa", name: "Coder Verifure.ipa") { part = $0 }; export = true } catch { store.fail(error) }; part = nil } }.mainButton(); Text("Поставьте её поверх этой через siboot. Вход и черновики останутся.").font(.footnote).foregroundStyle(.secondary) } }.padding(.vertical, 6) }.listRowBackground(Color.card) }
            Section("Подписи на этом iPhone") {
                if let u = OwnSign.until { SignRow(name: "Coder Verifure", until: u) }
                ForEach(signs) { s in SignRow(name: s.name, until: Date(ms: s.until)).swipeActions { Button("Убрать", role: .destructive) { mark(s, drop: true) } }.swipeActions(edge: .leading) { Button("Обновил") { mark(s) }.tint(.gold) }.accessibilityAction(named: "Обновил подпись") { mark(s) } }
                if signs.isEmpty { Text("Когда поставите приложение, нажмите «Уже поставил» на странице сборки. Напомним за день до конца подписи.").font(.subheadline).foregroundStyle(.secondary) }
            }.listRowBackground(Color.card)
            Section("Сервис") {
                if let b = store.me?.tg?.bot { Link(destination: URL(string: "https://t.me/\(b)")!) { Label("Бот в Telegram", systemImage: "paperplane.fill") } }
                NavigationLink(value: Route.web("ИИ-агенты", "/agents/")) { Label("Подключить ИИ-агента", systemImage: "cpu.fill") }
                NavigationLink(value: Route.web("Инструкции", "/guide/")) { Label("Инструкции", systemImage: "book.fill") }
                NavigationLink(value: Route.web("Настройки", "/settings/")) { Label("Доступ и данные", systemImage: "lock.shield.fill") }
                if store.me?.user?.admin == true { NavigationLink(value: Route.web("Админка", "/admin/")) { Label("Админка", systemImage: "person.badge.key.fill") } }
                Link(destination: URL(string: "https://t.me/verifure")!) { Label("Задать вопрос", systemImage: "questionmark.bubble.fill") }
            }.listRowBackground(Color.card)
            if devices.count > 1 { Section("Где открыт вход") { ForEach(devices) { d in HStack { Label(d.name, systemImage: "iphone"); Spacer(); Text(d.here ? "Этот" : Date(ms: d.seen).ago).foregroundStyle(.secondary) }.swipeActions { if !d.here { Button("Отключить", role: .destructive) { Task { do { let _: Done = try await API.post("/apps/delete", ["id": d.id]); await load() } catch { store.fail(error) } } } } } } }.listRowBackground(Color.card) }
            Section { Button("Выйти", role: .destructive) { out = true } } footer: { Text("Coder Verifure \(Store.version) (\(Store.build)). Независимый сервис, не связан с Apple и GitHub.") }.listRowBackground(Color.card)
        }.ground().navigationTitle("Профиль").refreshable { await store.refresh(); await load() }.task { await load() }.modifier(Destinations())
            .confirmationDialog("Выйти из приложения?", isPresented: $out, titleVisibility: .visible) { Button("Выйти", role: .destructive) { Task { await store.signOut() } } } message: { Text(store.drafts.isEmpty ? "Проекты останутся на месте." : "Несохранённые правки кода останутся на этом iPhone.") }
            .fileExporter(isPresented: $export, document: ipa.map(IPAFile.init), contentType: IPAFile.readableContentTypes[0], defaultFilename: "Coder Verifure") { if case .success = $0 { guide = true } }.sheet(isPresented: $guide) { InstallGuide(build: nil) } }
    }
    private func load() async { signs = (try? await API.get("/signs")) ?? signs; devices = (try? await API.get("/apps")) ?? devices; for s in signs { Notify.sign(id: s.id, name: s.name, until: Date(ms: s.until)) } }
    private func mark(_ s: Sign, drop: Bool = false) { Task { do { let _: Done = try await API.post("/signs", ["id": s.id, "drop": drop]); if drop { Notify.drop(s.id) }; await load(); Buzz.good() } catch { store.fail(error) } } }
}
struct SignRow: View { let name: String; let until: Date
    var body: some View { let left = until.timeIntervalSinceNow, h = Int((left / 3600).rounded(.up)); HStack(spacing: 14) { ZStack { Circle().stroke(.white.opacity(0.1), lineWidth: 5); Circle().trim(from: 0, to: min(1, max(0, left / (7 * 86400)))).stroke(left < 86400 ? Color.bad : .gold, style: .init(lineWidth: 5, lineCap: .round)).rotationEffect(.degrees(-90)) }.frame(width: 34, height: 34).accessibilityHidden(true); VStack(alignment: .leading) { Text(name); Text(left <= 0 ? "Подпись закончилась" : h < 24 ? "Осталось \(h) ч" : "Осталось \(Int((left / 86400).rounded(.up))) дн.").font(.subheadline).foregroundStyle(left < 86400 ? Color.bad : .secondary) } }.padding(.vertical, 4) } }

// Siri и «Команды»: «Собери Далию в Coder Verifure»
struct ProjectEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Проект"; static let defaultQuery = Ask()
    let id: String
    let name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    struct Ask: EntityQuery { @MainActor func entities(for ids: [String]) async throws -> [ProjectEntity] { try await all().filter { ids.contains($0.id) } }; @MainActor func suggestedEntities() async throws -> [ProjectEntity] { try await all() }
        @MainActor private func all() async throws -> [ProjectEntity] { let l: [Project] = try await API.get("/projects"); return l.filter { !$0.archived }.map { ProjectEntity(id: $0.id, name: $0.name) } } }
}
struct BuildIntent: AppIntent {
    static let title: LocalizedStringResource = "Собрать приложение"; static let description = IntentDescription("Запускает сборку проекта на Mac. Когда IPA будет готов, напишет бот.")
    @Parameter(title: "Проект") var project: ProjectEntity
    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog { let _: ID = try await API.post("/builds", ["project": project.id]); await Store.shared.refresh(); return .result(dialog: "Собираю «\(project.name)». Напишу, когда IPA будет готов.") }
}
struct StateIntent: AppIntent {
    static let title: LocalizedStringResource = "Как идёт сборка"
    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog { let l: [Build] = try await API.get("/builds"); guard let f = l.first else { return .result(dialog: "Сборок пока нет.") }; let b: Build = try await API.get("/builds/\(f.id)"); return .result(dialog: "\(b.name): \(b.status.name.lowercased()).") }
}
struct Phrases: AppShortcutsProvider { static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: BuildIntent(), phrases: ["Собери \(\.$project) в \(.applicationName)", "Собрать приложение в \(.applicationName)"], shortTitle: "Собрать", systemImageName: "hammer.fill")
    AppShortcut(intent: StateIntent(), phrases: ["Как идёт сборка в \(.applicationName)"], shortTitle: "Как идёт сборка", systemImageName: "clock.fill")
} }
