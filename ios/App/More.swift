import SwiftUI
import AppIntents

struct Tools: View {
    @EnvironmentObject private var store: Store; private let find = ""
    var body: some View {
        NavigationStack(path: $store.paths[2]) {
            ScrollView { LazyVStack(alignment: .leading, spacing: 26) {
                VStack(alignment: .leading, spacing: 12) { Text("Для приложения").font(.title3.bold()); VStack(spacing: 0) {
                    own("Путь в App Store", "Все шаги, тексты и причины отказа", "flag.checkered", .road("all")); Divider().padding(.leading, 60)
                    own("Готовый код", "\(Recipe.all.count) экранов и функций на Swift", "curlybraces", .recipes); Divider().padding(.leading, 60)
                    own("Приёмы интерфейса", "\(Pattern.all.count) живых примеров с кодом", "iphone.gen3", .patterns); Divider().padding(.leading, 60)
                    own("Снимки для App Store", "Рамка iPhone, фон и заголовок", "photo.artframe", .tool("shots")); Divider().padding(.leading, 60)
                    own("Просьбы к ИИ", "Формулировки, с которыми код собирается", "text.bubble", .asks); Divider().padding(.leading, 60)
                    own("Инструкции", "Что нажимать на каждом шаге", "book", .guides)
                }.background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) }
                ForEach(toolGroups, id: \.0) { g in let l = g.1.filter { find.isEmpty || "\($0.name) \($0.text)".localizedCaseInsensitiveContains(find) }
                    if !l.isEmpty { VStack(alignment: .leading, spacing: 12) { Text(g.0).font(.title3.bold()); LazyVGrid(columns: [GridItem(.adaptive(minimum: 155), spacing: 12)], spacing: 12) { ForEach(l, id: \.id) { t in
                        NavigationLink(value: Route.tool(t.id)) { VStack(alignment: .leading, spacing: 10) { Image(systemName: t.icon).font(.title2).foregroundStyle(.tone).frame(height: 28); Text(t.name).font(.headline).multilineTextAlignment(.leading); Text(t.text).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.leading); Spacer(minLength: 0) }.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) }.buttonStyle(.plain) } } } } }
                if find.isEmpty { VStack(alignment: .leading, spacing: 12) { Text("Готовые файлы").font(.title3.bold()); NavigationLink(value: Route.tool("ipa")) { HStack(spacing: 14) { Image(systemName: "shippingbox.and.arrow.backward").font(.title2).foregroundStyle(.tone); VStack(alignment: .leading) { Text("Проверить IPA").font(.headline); Text("Посмотрим, что внутри и всё ли в порядке").font(.footnote).foregroundStyle(.secondary) }; Spacer() }.panel() }.buttonStyle(.plain) } }
            }.padding(18).frame(maxWidth: 900).frame(maxWidth: .infinity) }.ground().navigationTitle("Инструменты").bigTitle().modifier(Avatar()).modifier(Destinations())
        }
    }
}
extension Tools { func own(_ t: String, _ s: String, _ i: String, _ r: Route) -> some View { NavigationLink(value: r) { HStack { IconRow(icon: i, title: t, text: s); Spacer(); Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color(.tertiaryLabel)) }.multilineTextAlignment(.leading).padding(.horizontal, 16).padding(.vertical, 8).contentShape(.rect) }.buttonStyle(.plain) } }
struct ShareSheet: UIViewControllerRepresentable { let items: [URL]; init(url: URL) { items = [url] }; init(urls: [URL]) { items = urls }; func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: items, applicationActivities: nil) }; func updateUIViewController(_ v: UIActivityViewController, context: Context) {} }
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
