import SwiftUI
import WebKit
import AppIntents

struct Tools: View {
    @EnvironmentObject private var store: Store; private let find = ""
    var body: some View {
        NavigationStack(path: $store.paths[2]) {
            ScrollView { LazyVStack(alignment: .leading, spacing: 26) {
                VStack(alignment: .leading, spacing: 12) { Text("Без сайта и VPN").font(.title3.bold()); VStack(spacing: 0) {
                    own("Путь в App Store", "Все шаги, тексты и причины отказа", "flag.checkered", .road("all")); Divider().padding(.leading, 60)
                    own("Готовый код", "\(Recipe.all.count) экранов и функций на Swift", "curlybraces", .recipes); Divider().padding(.leading, 60)
                    own("Приёмы интерфейса", "\(Pattern.all.count) живых примеров с кодом", "iphone.gen3", .patterns); Divider().padding(.leading, 60)
                    own("Просьбы к ИИ", "Формулировки, с которыми код собирается", "text.bubble", .asks)
                }.background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) }
                ForEach(toolGroups, id: \.0) { g in let l = g.1.filter { find.isEmpty || "\($0.name) \($0.text)".localizedCaseInsensitiveContains(find) }
                    if !l.isEmpty { VStack(alignment: .leading, spacing: 12) { Text(g.0).font(.title3.bold()); LazyVGrid(columns: [GridItem(.adaptive(minimum: 155), spacing: 12)], spacing: 12) { ForEach(l, id: \.id) { t in
                        NavigationLink(value: Route.web(t.name, "/toolkit/?tool=\(t.id)")) { VStack(alignment: .leading, spacing: 10) { Image(systemName: t.icon).font(.title2).foregroundStyle(.tone).frame(height: 28); Text(t.name).font(.headline).multilineTextAlignment(.leading); Text(t.text).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.leading); Spacer(minLength: 0) }.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) }.buttonStyle(.plain) } } } } }
                if find.isEmpty { VStack(alignment: .leading, spacing: 12) { Text("Готовые файлы").font(.title3.bold()); NavigationLink(value: Route.web("Проверка IPA", "/ipa/")) { HStack(spacing: 14) { Image(systemName: "shippingbox.and.arrow.backward").font(.title2).foregroundStyle(.tone); VStack(alignment: .leading) { Text("Проверить IPA").font(.headline); Text("Посмотрим, что внутри и всё ли в порядке").font(.footnote).foregroundStyle(.secondary) }; Spacer() }.panel() }.buttonStyle(.plain) } }
            }.padding(18).frame(maxWidth: 900).frame(maxWidth: .infinity) }.ground().navigationTitle("Инструменты").bigTitle().modifier(Avatar()).modifier(Destinations())
        }
    }
}
extension Tools { func own(_ t: String, _ s: String, _ i: String, _ r: Route) -> some View { NavigationLink(value: r) { HStack { IconRow(icon: i, title: t, text: s); Spacer(); Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color(.tertiaryLabel)) }.multilineTextAlignment(.leading).padding(.horizontal, 16).padding(.vertical, 8).contentShape(.rect) }.buttonStyle(.plain) } }
/// Инструменты и инструкции живут на сайте, поэтому обновляются без новой сборки приложения
struct WebPanel: View {
    let title: String; let path: String; @State private var busy = true; @State private var share: URL?; @State private var problem: String?
    var body: some View {
        Web(path: path, busy: $busy, share: $share, problem: $problem).background { Color.night.ignoresSafeArea() }.overlay { if let problem { Empty_(icon: "wifi.slash", title: "Не открылось", text: problem) } else if busy { ProgressView().controlSize(.large) } }.navigationTitle(title).navigationBarTitleDisplayMode(.inline).toolbar(.hidden, for: .tabBar)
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
@available(iOS 16.4, *) struct Phrases: AppShortcutsProvider { static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: BuildIntent(), phrases: ["Собери \(\.$project) в \(.applicationName)", "Собрать приложение в \(.applicationName)"], shortTitle: "Собрать", systemImageName: "hammer.fill")
    AppShortcut(intent: StateIntent(), phrases: ["Как идёт сборка в \(.applicationName)"], shortTitle: "Как идёт сборка", systemImageName: "clock.fill")
} }
