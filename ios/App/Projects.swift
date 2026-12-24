import SwiftUI
import UniformTypeIdentifiers

struct Destinations: ViewModifier {
    func body(content: Content) -> some View {
        content.navigationDestination(for: Route.self) { r in
            switch r {
            case .project(let id): AppPage(id: id)
            case .build(let id): BuildView(id: id)
            case .live(let id): LiveView(id: id)
            case .code(let p, let f, let line): CodeView(project: p, open: f, line: line)
            case .ai(let p, let b): AIView(project: p, build: b)
            case .versions(let p): VersionsView(project: p)
            case .history(let p): History(project: p)
            case .loopback: LoopbackPage()
            case .pairing: PairingPage()
            case .appleID: AppleIDPage()
            case .certs: CertsPage()
            case .move: MovePage()
            case .help: HelpPage()
            case .about: AboutPage()
            case .oneTap: OneTapPage()
            case .recipes: Recipes()
            case .recipe(let r): RecipePage(id: r)
            case .patterns: Patterns()
            case .pattern(let i): PatternPage(id: i)
            case .asks: Asks()
            case .road(let p): Road(id: p)
            case .listing(let p): ListingPage(id: p)
            case .rules: RulesPage()
            case .tool(let i): ToolPage(id: i)
            case .guides: Guides()
            case .topic(let i): TopicPage(id: i)
            case .agents: AgentsPage()
            case .access: AccessPage()
            case .admin: AdminPage()
            }
        }
    }
}
/// Поля проекта, которые сервер принимает при сохранении
struct ProjectForm: Encodable {
    var repo, name, mode: String; var url, root, bundle, scheme, configuration: String?; var sim: Sim?; var flow: [FlowStep]?
    init(_ p: Project) { flow = p.flow; repo = p.repo; name = p.name; mode = p.mode; url = p.url; root = p.root; bundle = p.bundle; scheme = p.scheme; configuration = p.configuration; sim = p.sim }
}
struct NewProject: View {
    let done: (String) -> Void
    @EnvironmentObject private var store: Store; @Environment(\.dismiss) private var dismiss; @State private var repos: [Repo]?; @State private var find = ""; @State private var pick: Repo?; @State private var got: Detected?; @State private var name = ""; @State private var busy = false; @State private var zip = false; @State private var problem: String?
    var body: some View {
        NavigationStack {
            List {
                if let pick { chosen(pick) } else {
                    Section { ForEach((repos ?? []).filter { find.isEmpty || $0.full.localizedCaseInsensitiveContains(find) }) { r in Button { choose(r) } label: { HStack { Image(systemName: r.private ? "lock.fill" : "folder.fill").foregroundStyle(.tone).frame(width: 28); VStack(alignment: .leading) { Text(r.name).foregroundStyle(Color.primary); Text(r.full).font(.caption).foregroundStyle(.secondary) } } } } } header: { Text("Выберите репозиторий") } footer: { Text("Репозиторий это папка с кодом на GitHub. Подойдёт и пустой.") }
                    Section { Link(destination: URL(string: "https://github.com/new")!) { Label("Создать репозиторий", systemImage: "plus.square.on.square") }; if let i = store.me?.install, let u = URL(string: i) { Link(destination: u) { Label("Открыть доступ к репозиторию", systemImage: "key.fill") } }; Button { Task { await load() } } label: { Label("Обновить список", systemImage: "arrow.clockwise") } }
                }
            }
            .overlay { if repos == nil || busy { ProgressView().controlSize(.large) } }.disabled(busy).navigationTitle("Новый проект").navigationBarTitleDisplayMode(.inline).searchable(text: $find, prompt: "Найти репозиторий")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Закрыть") { dismiss() } } }
            .task { await load() }.fileImporter(isPresented: $zip, allowedContentTypes: [.zip]) { r in if case .success(let u) = r { Task { await fromZip(u) } } }
            .alert("Не получилось", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) { Button("Понятно") {} } message: { Text(problem ?? "") }
        }
    }
    @ViewBuilder private func chosen(_ r: Repo) -> some View {
        Section { LabeledContent("Репозиторий", value: r.name); if let n = got?.note { Text(n).foregroundStyle(.secondary) }; Button("Выбрать другой") { pick = nil; got = nil } }
        if let got { if got.empty == true || got.mode != nil {
            Section("Название приложения") { TextField("До 30 символов", text: $name).change(of: name) { _, _ in name = String(name.prefix(30)) } }
            Section { if got.empty == true { Button { act { let _: Done = try await API.post("/starter", ["repo": r.full, "name": name]); return try await create(r, "xcode", "") } } label: { Label("Создать чистое приложение", systemImage: "sparkles") }; Button { zip = true } label: { Label("Загрузить мой код из ZIP", systemImage: "doc.zipper") } } else { Button { act { try await create(r, got.mode!, got.root ?? "") } } label: { Text("Создать проект").fontWeight(.semibold) } } }.disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
        } }
    }
    private func load() async { do { repos = try await API.get("/repos") } catch { repos = repos ?? []; problem = error.localizedDescription } }
    private func choose(_ r: Repo) { pick = r; name = String(r.name.prefix(30)); find = ""; busy = true; Task { do { got = try await API.get("/detect?repo=\(API.query(r.full))") } catch { problem = error.localizedDescription; pick = nil }; busy = false } }
    private func create(_ r: Repo, _ mode: String, _ root: String) async throws -> String { let x: ID = try await API.post("/projects", ["repo": r.full, "name": name, "mode": mode, "root": root]); return x.id }
    private func act(_ f: @escaping () async throws -> String) { busy = true; Task { do { let id = try await f(); await store.refresh(); Buzz.good(); dismiss(); done(id) } catch { problem = error.localizedDescription }; busy = false } }
    private func fromZip(_ u: URL) async {
        guard let r = pick else { return }; act {
            let data = try ZipFile.load(u), id = try await create(r, "xcode", ""); let _: Imported = try await API.upload("/app/zip?project=\(id)&name=\(API.query(u.lastPathComponent))", data)
            let d: Detected = try await API.get("/detect?repo=\(API.query(r.full))"); if let m = d.mode { let _: ID = try await API.post("/projects", ["id": id, "repo": r.full, "name": name, "mode": m, "root": d.root ?? ""]) }; return id
        }
    }
}
enum ZipFile { static func load(_ u: URL) throws -> Data { let ok = u.startAccessingSecurityScopedResource(); defer { if ok { u.stopAccessingSecurityScopedResource() } }; let d = try Data(contentsOf: u); if d.count > 12_000_000 { throw Oops(text: "Архив больше 12 МБ. Загрузите его на сайте в студии.", code: 0) }; return d } }

enum Shots { static func images(_ z: [String: Data]) -> [UIImage] { z.keys.filter { $0.range(of: #"^\d+\.(png|jpg)$"#, options: .regularExpression) != nil }.sorted { (Int($0.prefix { $0.isNumber }) ?? 0) < (Int($1.prefix { $0.isNumber }) ?? 0) }.compactMap { UIImage(data: z[$0]!) } } }

struct ProjectSettings: View {
    let p: Project; @EnvironmentObject private var store: Store; @Environment(\.dismiss) private var dismiss; @State private var f: ProjectForm; @State private var busy = false
    init(p: Project) { self.p = p; _f = State(initialValue: ProjectForm(p)) }
    private func on(_ k: WritableKeyPath<Sim, Bool?>) -> Binding<Bool> { Binding(get: { f.sim?[keyPath: k] ?? false }, set: { var s = f.sim ?? Sim(); s[keyPath: k] = $0 ? true : nil; f.sim = s }) }
    private func text(_ k: WritableKeyPath<ProjectForm, String?>) -> Binding<String> { Binding(get: { f[keyPath: k] ?? "" }, set: { f[keyPath: k] = $0 }) }
    var body: some View {
        NavigationStack { SwiftUI.Form {
            Section("Название") { TextField("Название", text: $f.name) }
            Section { TextField("Корень репозитория", text: text(\.root)).textInputAutocapitalization(.never).autocorrectionDisabled(); if p.mode == "xcode" { TextField("Схема: найдём сами", text: text(\.scheme)).textInputAutocapitalization(.never).autocorrectionDisabled(); Picker("Сборка", selection: text(\.configuration)) { Text("Release").tag("Release"); Text("Debug").tag("Debug") } } } header: { Text("Где лежит код") } footer: { Text("Меняйте, только если проект лежит в папке внутри репозитория.") }
            Section("iPhone для снимков") { Toggle("Тёмная тема", isOn: on(\.dark)); Toggle("Крупный текст", isOn: on(\.bigText)) }
        }.navigationTitle("Настройки").navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .cancellationAction) { Button("Отмена") { dismiss() } }; ToolbarItem(placement: .confirmationAction) { Button("Сохранить") { busy = true; Task { do { var b = API.json(f) as? [String: Any] ?? [:]; b["id"] = p.id; b["archived"] = p.archived; let _: ID = try await API.post("/projects", b); await store.refresh(); dismiss() } catch { store.fail(error) }; busy = false } }.disabled(busy || f.name.isEmpty) } } }
    }
}
