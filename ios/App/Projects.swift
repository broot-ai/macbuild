import SwiftUI
import UniformTypeIdentifiers

struct Destinations: ViewModifier {
    func body(content: Content) -> some View {
        content.navigationDestination(for: Route.self) { r in
            switch r {
            case .project(let id): ProjectView(id: id)
            case .build(let id): BuildView(id: id)
            case .live(let id): LiveView(id: id)
            case .code(let p, let f, let line): CodeView(project: p, open: f, line: line)
            case .ai(let p, let b): AIView(project: p, build: b)
            case .versions(let p): VersionsView(project: p)
            case .web(let t, let p): WebPanel(title: t, path: p)
            }
        }
    }
}
struct Projects: View {
    @Environment(Store.self) private var store; @State private var make = false; @State private var find = ""; @State private var archive = false
    var list: [Project] { store.projects.filter { $0.archived == archive && (find.isEmpty || $0.name.localizedCaseInsensitiveContains(find) || $0.repo.localizedCaseInsensitiveContains(find)) } }
    var body: some View {
        @Bindable var store = store
        NavigationStack(path: $store.paths[0]) {
            List {
                if store.loaded, store.projects.isEmpty { Section { Empty_(icon: "shippingbox", title: "Начните с проекта", text: "Подойдёт и пустой репозиторий: добавим рабочее приложение или ваш ZIP.").listRowBackground(Color.clear); Button { make = true } label: { Text("Новый проект").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton().listRowBackground(Color.clear) } }
                Section { ForEach(list) { p in
                    NavigationLink(value: Route.project(p.id)) { HStack(spacing: 14) { Mark(s: p.last?.status); VStack(alignment: .leading, spacing: 3) { Text(p.name).font(.headline); Text(p.last.map { "\($0.status.name), \(Date(ms: $0.created).ago)" } ?? "Ещё не собирали").font(.subheadline).foregroundStyle(.secondary) } }.padding(.vertical, 6) }
                        .swipeActions(edge: .leading) { if p.last?.status.active != true { Button { Task { if let id = await store.start(p) { store.path = [.build(id)] } } } label: { Label("Собрать", systemImage: "play.fill") }.tint(.gold) } }
                        .swipeActions { Button { Task { do { var b = API.json(ProjectForm(p)) as? [String: Any] ?? [:]; b["id"] = p.id; b["archived"] = !p.archived; let _: Done = try await API.post("/projects", b); await store.refresh() } catch { store.fail(error) } } } label: { Label(p.archived ? "Вернуть" : "В архив", systemImage: "archivebox") }.tint(.gray) }
                }.listRowBackground(Color.card) }
                if store.projects.contains(where: \.archived) || archive { Button(archive ? "К проектам" : "Показать архив") { withAnimation { archive.toggle() } }.listRowBackground(Color.clear).foregroundStyle(.secondary) }
            }
            .overlay { if !store.loaded { ProgressView().controlSize(.large) } else if !store.projects.isEmpty, list.isEmpty { ContentUnavailableView.search(text: find) } }
            .ground().navigationTitle(archive ? "Архив" : "Проекты").searchable(text: $find, prompt: "Найти проект").refreshable { await store.refresh() }
            .toolbar { ToolbarItem(placement: .primaryAction) { Button { make = true } label: { Label("Новый проект", systemImage: "plus") } } }
            .onChange(of: store.testNew) { _, v in if v { make = true } }.sheet(isPresented: $make) { NewProject { id in store.path = [.project(id)] } }.modifier(Destinations())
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
    @Environment(Store.self) private var store; @Environment(\.dismiss) private var dismiss; @State private var repos: [Repo]?; @State private var find = ""; @State private var pick: Repo?; @State private var got: Detected?; @State private var name = ""; @State private var busy = false; @State private var zip = false; @State private var problem: String?
    var body: some View {
        NavigationStack {
            List {
                if let pick { chosen(pick) } else {
                    Section { ForEach((repos ?? []).filter { find.isEmpty || $0.full.localizedCaseInsensitiveContains(find) }) { r in Button { choose(r) } label: { HStack { Image(systemName: r.private ? "lock.fill" : "folder.fill").foregroundStyle(.gold).frame(width: 28); VStack(alignment: .leading) { Text(r.name).foregroundStyle(Color.primary); Text(r.full).font(.caption).foregroundStyle(.secondary) } } } } } header: { Text("Выберите репозиторий") } footer: { Text("Репозиторий это папка с кодом на GitHub. Подойдёт и пустой.") }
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
            Section("Название приложения") { TextField("До 30 символов", text: $name).onChange(of: name) { name = String(name.prefix(30)) } }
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

struct ProjectView: View {
    let id: String
    @Environment(Store.self) private var store; @Environment(\.dismiss) private var dismiss; @State private var busy = false; @State private var settings = false; @State private var remove = false; @State private var shots: [UIImage] = []; @Namespace private var ns
    var builds: [Build] { store.builds.filter { $0.project == id } }
    var body: some View {
        if let p = store.project(id) {
            let last = builds.first { $0.sim?.live != true }, live = builds.first { $0.status.active }
            ScrollView { VStack(spacing: 18) {
                Phone { screen(last) }.frame(height: 440).padding(.top, 8)
                Glasses { HStack(spacing: 12) {
                    if let live { Button { store.path.append(live.sim?.live == true ? .live(live.id) : .build(live.id)) } label: { Label(live.sim?.live == true ? "Открыть iPhone" : "Смотреть сборку", systemImage: "eye.fill").frame(maxWidth: .infinity) }.mainButton() }
                    else {
                        Button { go(p) } label: { Label("Собрать", systemImage: "play.fill").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton()
                        Menu { Button { go(p, fast: true) } label: { Label("Только IPA, быстрее", systemImage: "hare.fill") }; Button { go(p, live: true) } label: { Label("Живой iPhone", systemImage: "hand.tap.fill") } } label: { Image(systemName: "ellipsis").frame(width: 26, height: 22) }.softButton().accessibilityLabel("Другие способы")
                    }
                } }.disabled(busy)
                if live == nil { Button { go(p, live: true) } label: { HStack(spacing: 14) { Image(systemName: "hand.tap.fill").font(.title2).foregroundStyle(.gold); VStack(alignment: .leading) { Text("Живой iPhone").font(.headline); Text("Нажимайте на своё приложение сами").font(.subheadline).foregroundStyle(.secondary) }; Spacer() }.padding(18).contentShape(.rect) }.buttonStyle(.plain).glass(24, tap: true).disabled(busy) }
                if let last, last.status == .failure { Button { store.path.append(.build(last.id)) } label: { HStack(spacing: 14) { Mark(s: .failure); VStack(alignment: .leading) { Text("Последняя сборка не удалась").font(.headline); Text("Посмотреть причину").font(.subheadline).foregroundStyle(.secondary) }; Spacer() }.panel() }.buttonStyle(.plain) }
                VStack(spacing: 0) {
                    row("Код", "chevron.left.forwardslash.chevron.right", store.drafts[id].map { "Не сохранено: \($0.count)" }, .code(id, nil, nil)); Divider().padding(.leading, 56)
                    row("Написать с ИИ", "sparkles", nil, .ai(id, last?.status == .failure ? last?.id : nil)); Divider().padding(.leading, 56)
                    row("Версии", "clock.arrow.circlepath", nil, .versions(id))
                }.background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                if !builds.isEmpty { VStack(alignment: .leading, spacing: 10) { Text("Сборки").font(.title3.bold()); VStack(spacing: 0) { ForEach(builds.prefix(8)) { b in NavigationLink(value: Route.build(b.id)) { BuildRow(b: b).padding(.horizontal, 14).padding(.vertical, 10) }.buttonStyle(.plain); if b.id != builds.prefix(8).last?.id { Divider().padding(.leading, 62) } } }.background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) }.frame(maxWidth: .infinity, alignment: .leading) }
            }.padding(.horizontal, 18).padding(.bottom, 30).frame(maxWidth: 640).frame(maxWidth: .infinity) }
            .ground().navigationTitle(p.name).navigationBarTitleDisplayMode(.inline).refreshable { await store.refresh() }
            .toolbar { ToolbarItem(placement: .primaryAction) { Menu { Button { settings = true } label: { Label("Настройки", systemImage: "slider.horizontal.3") }; Link(destination: URL(string: "https://github.com/\(p.repo)")!) { Label("Открыть на GitHub", systemImage: "arrow.up.right.square") }; Button(role: .destructive) { remove = true } label: { Label("Удалить проект", systemImage: "trash") } } label: { Label("Ещё", systemImage: "ellipsis") } } }
            .sheet(isPresented: $settings) { ProjectSettings(p: p) }
            .confirmationDialog("Удалить «\(p.name)»?", isPresented: $remove, titleVisibility: .visible) { Button("Удалить проект", role: .destructive) { Task { do { let _: Done = try await API.post("/projects/delete", ["id": id]); store.path = []; await store.refresh() } catch { store.fail(error) } } } } message: { Text("Проект и история сборок исчезнут из Coder Verifure. Код на GitHub останется.") }
            .task(id: last?.id) { await loadShot(builds.first { $0.status == .success && $0.sim?.live != true && $0.sim?.fast != true }) }
        } else if store.loaded { Empty_(icon: "questionmark.folder", title: "Проекта нет", text: "Возможно, его удалили на сайте.").ground() } else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity).ground() }
    }
    @ViewBuilder private func screen(_ last: Build?) -> some View {
        if let s = shots.first { TabView { ForEach(shots.indices, id: \.self) { Image(uiImage: shots[$0]).resizable().scaledToFit().accessibilityLabel("Снимок экрана \($0 + 1)") } }.tabViewStyle(.page(indexDisplayMode: shots.count > 1 ? .always : .never)).id(s) }
        else { VStack(spacing: 10) { Mark(s: last?.status, size: 54); Text(last?.status.name ?? "Здесь появится ваше приложение").font(.subheadline.weight(.medium)).minimumScaleFactor(0.5).multilineTextAlignment(.center); if last?.status.active == true { Tick(since: Date(ms: last!.created)).font(.footnote).foregroundStyle(.secondary) } }.padding(24).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.card) }
    }
    private func row(_ t: String, _ i: String, _ s: String?, _ r: Route) -> some View { NavigationLink(value: r) { HStack(spacing: 14) { Image(systemName: i).foregroundStyle(.gold).frame(minWidth: 28); Text(t); Spacer(); if let s { Text(s).font(.subheadline).foregroundStyle(.gold) }; Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary) }.padding(.horizontal, 14).padding(.vertical, 15).contentShape(.rect) }.buttonStyle(.plain) }
    private func go(_ p: Project, fast: Bool = false, live: Bool = false) {
        busy = true; Task { do { if store.drafts[id] != nil { _ = try await store.saveDrafts(id) } } catch { store.fail(error); busy = false; return }; if let b = await store.start(p, fast: fast, live: live) { store.path.append(live ? .live(b) : .build(b)) }; busy = false }
    }
    private func loadShot(_ b: Build?) async { guard let b, let d = try? await API.data("/builds/\(b.id)/preview"), let z = try? Zip.read(d) else { return }; shots = Shots.images(z) }
}
enum Shots { static func images(_ z: [String: Data]) -> [UIImage] { z.keys.filter { $0.range(of: #"^\d+\.(png|jpg)$"#, options: .regularExpression) != nil }.sorted { (Int($0.prefix { $0.isNumber }) ?? 0) < (Int($1.prefix { $0.isNumber }) ?? 0) }.compactMap { UIImage(data: z[$0]!) } } }

struct ProjectSettings: View {
    let p: Project; @Environment(Store.self) private var store; @Environment(\.dismiss) private var dismiss; @State private var f: ProjectForm; @State private var busy = false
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
