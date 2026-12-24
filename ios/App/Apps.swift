import SwiftUI

/// Кнопка справа в строке: «Установить», «Собрать» или кольцо загрузки, как в TestFlight
struct Capsule_: ButtonStyle { var wide = false; func makeBody(configuration c: Configuration) -> some View { c.label.font(.subheadline.weight(.bold)).lineLimit(1).dynamicTypeSize(...DynamicTypeSize.xxLarge).foregroundStyle(.tone).padding(.horizontal, 14).padding(.vertical, 7).frame(minWidth: 74).background(Color(.tertiarySystemFill), in: .capsule).opacity(c.isPressed ? 0.5 : 1).contentShape(.capsule) } }
struct Donut: View { let part: Double?; var icon = "stop.fill"
    var body: some View { ZStack { Circle().stroke(Color(.tertiarySystemFill), lineWidth: 3); if let part { Circle().trim(from: 0, to: max(0.03, part)).stroke(.tone, style: .init(lineWidth: 3, lineCap: .round)).rotationEffect(.degrees(-90)).animation(.linear(duration: 0.3), value: part) }; Image(systemName: icon).font(.system(size: 9, weight: .bold)).foregroundStyle(.tone) }.frame(width: 28, height: 28).padding(6).contentShape(.circle) } }
struct GetButton: View {
    let b: Build; @EnvironmentObject private var store: Store
    var body: some View {
        if let p = Loads.shared.parts[b.id] { Button { Loads.shared.stop(b.id) } label: { Donut(part: p) }.buttonStyle(.plain).accessibilityLabel("Остановить загрузку").accessibilityValue("\(Int(p * 100)) %") }
        else { Button("Установить") { Buzz.tap(); Task { await store.install(b) } }.buttonStyle(Capsule_()) }
    }
}
struct AppAction: View {
    let p: Project; @EnvironmentObject private var store: Store; @State private var busy = false
    var body: some View {
        let on = store.builds.first { $0.project == p.id && $0.status.active }, last = store.last(p)
        if let on { Button { store.path.append(on.sim?.live == true ? .live(on.id) : .build(on.id)) } label: { TimelineView(.periodic(from: .now, by: 2)) { t in let e = store.eta(on), s = on.begun; Donut(part: on.status == .running ? min(0.97, max(0, t.date.timeIntervalSince(s) / max(1, e.timeIntervalSince(s)))) : nil, icon: on.status == .queued ? "clock" : on.sim?.live == true ? "hand.tap.fill" : "hammer.fill") } }.buttonStyle(.plain).accessibilityLabel(on.status.name) }
        else if last?.status == .failure { Button("Причина") { store.path.append(.build(last!.id)) }.buttonStyle(Capsule_()) }
        else if let r = store.ready(p) { GetButton(b: r) }
        else { Button("Собрать") { busy = true; Task { if let id = await store.start(p) { store.path.append(.build(id)) }; busy = false } }.buttonStyle(Capsule_()).disabled(busy) }
    }
}
struct AppRow: View {
    let p: Project; @EnvironmentObject private var store: Store
    private var line: String {
        let on = store.builds.first { $0.project == p.id && $0.status.active }; if let on { return on.sim?.live == true ? "Живой iPhone" : on.status.name }
        let l = store.last(p), r = store.ready(p); if l?.status == .failure { return "Сборка \(l?.num ?? 0) не удалась" }
        if let r { return "Сборка \(r.num ?? 0) · \(store.sign(p).map { Date(ms: $0.until).left } ?? Date(ms: r.created).ago)" }; return l == nil ? "Ещё не собирали" : "\(l!.status.name) · \(Date(ms: l!.created).ago)"
    }
    var body: some View {
        HStack(spacing: 14) {
            AppIcon(id: p.id, name: p.name, size: 52, stamp: store.icons).id(store.icons)
            VStack(alignment: .leading, spacing: 2) { Text(p.name).font(.body.weight(.medium)).lineLimit(2); Text(line).font(.subheadline).foregroundStyle(.secondary).lineLimit(1) }
            Spacer(minLength: 6); AppAction(p: p)
        }.padding(.vertical, 7).contentShape(.rect).onTapGesture { store.path.append(.project(p.id)) }.accessibilityElement(children: .contain).accessibilityAction(named: "Открыть") { store.path.append(.project(p.id)) }
        .listRowInsets(.init(top: 6, leading: 16, bottom: 6, trailing: 14)).alignmentGuide(.listRowSeparatorLeading) { _ in 66 }
        .swipeActions { Button { Task { do { var b = API.json(ProjectForm(p)) as? [String: Any] ?? [:]; b["id"] = p.id; b["archived"] = !p.archived; let _: ID = try await API.post("/projects", b); await store.refresh() } catch { store.fail(error) } } } label: { Label(p.archived ? "Вернуть" : "В архив", systemImage: "archivebox") }.tint(.gray) }
        .contextMenu { Button { Task { if let id = await store.start(p) { store.path.append(.build(id)) } } } label: { Label("Собрать", systemImage: "hammer") }; Button { Task { if let id = await store.start(p, live: true) { store.path.append(.live(id)) } } } label: { Label("Живой iPhone", systemImage: "hand.tap") }; Button { store.path.append(.code(p.id, nil, nil)) } label: { Label("Код", systemImage: "chevron.left.forwardslash.chevron.right") } }
    }
}
/// Кружок с вашей фотографией открывает настройки, как в App Store и TestFlight
struct Avatar: ViewModifier {
    @EnvironmentObject private var store: Store
    func body(content: Content) -> some View { content.toolbar { item } }
    private var pic: some View { Button { store.settings = true } label: { Face(size: 34) }.buttonStyle(.plain).accessibilityLabel("Настройки") }
    @ToolbarContentBuilder private var item: some ToolbarContent { if #available(iOS 26, *) { ToolbarItem(placement: .topBarTrailing) { pic }.sharedBackgroundVisibility(.hidden) } else { ToolbarItem(placement: .topBarTrailing) { pic } } }
}
struct Face: View { var size: CGFloat; @EnvironmentObject private var store: Store
    var body: some View { let u = store.me?.user; AsyncImage(url: u?.avatar.flatMap(URL.init)) { $0.resizable().scaledToFill() } placeholder: { LinearGradient(colors: [Color(red: 0.66, green: 0.73, blue: 0.86), Color(red: 0.45, green: 0.47, blue: 0.7)], startPoint: .top, endPoint: .bottom).overlay { Text(String((u?.login ?? " ").prefix(2)).uppercased()).font(.system(size: size * 0.4, weight: .semibold, design: .rounded)).foregroundStyle(.white) } }.frame(width: size, height: size).clipShape(.circle) } }

struct Projects: View {
    @EnvironmentObject private var store: Store; @State private var make = false; @State private var archive = false
    var body: some View {
        let all = store.projects.filter { $0.archived == archive }, busy = Set(store.builds.filter { $0.status.active }.compactMap(\.project))
        let now: [Project] = all.filter { busy.contains($0.id) }
        let good: [Project] = all.filter { p in !busy.contains(p.id) && store.ready(p) != nil && store.last(p)?.status != .failure }
        let rest: [Project] = all.filter { p in !now.contains(p) && !good.contains(p) }
        NavigationStack(path: $store.paths[0]) {
            List {
                if store.offline { Section { OfflineRow() } }
                if !now.isEmpty { Section { ForEach(now) { AppRow(p: $0) } } header: { Head("Собираются") } }
                if !good.isEmpty { Section { ForEach(good) { AppRow(p: $0) } } header: { Head(archive ? "В архиве" : "Готовы к установке") } }
                if !rest.isEmpty { Section { ForEach(rest) { AppRow(p: $0) } } header: { Head("Ждут сборки") } }
                if store.loaded { Section { Button { make = true } label: { Label("Новое приложение", systemImage: "plus.circle.fill").padding(.vertical, 4) }; if store.projects.contains(where: \.archived) || archive { Button { withAnimation { archive.toggle() } } label: { Label(archive ? "Ко всем приложениям" : "Архив", systemImage: archive ? "chevron.left" : "archivebox.fill") } } } footer: { if store.projects.isEmpty { Text("Подойдёт и пустой репозиторий: добавим рабочее приложение или ваш ZIP.") } } }
            }
            .listStyle(.insetGrouped).overlay { if !store.loaded { ProgressView().controlSize(.large) } }.animation(.smooth, value: busy)
            .navigationTitle(archive ? "Архив" : "Приложения").bigTitle().refreshable { await store.refresh() }.modifier(Avatar())
            .change(of: store.testNew) { _, v in if v { make = true } }.sheet(isPresented: $make) { NewProject { id in store.path = [.project(id)] } }.modifier(Destinations())
        }
    }
}
struct Finder: View {
    @EnvironmentObject private var store: Store; @State private var find = ""
    var body: some View {
        let apps = store.projects.filter { find.isEmpty || $0.name.localizedCaseInsensitiveContains(find) || $0.repo.localizedCaseInsensitiveContains(find) }, tools = toolGroups.flatMap(\.1).filter { !find.isEmpty && "\($0.name) \($0.text)".localizedCaseInsensitiveContains(find) }
        NavigationStack(path: $store.paths[3]) {
            List {
                if !apps.isEmpty { Section { ForEach(apps) { AppRow(p: $0) } } header: { Head("Приложения") } }
                if !tools.isEmpty { Section { ForEach(tools, id: \.id) { t in NavigationLink(value: Route.web(t.name, "/toolkit/?tool=\(t.id)")) { Label { VStack(alignment: .leading) { Text(t.name); Text(t.text).font(.footnote).foregroundStyle(.secondary) } } icon: { Image(systemName: t.icon).foregroundStyle(.tone) } } } } header: { Head("Инструменты") } }
            }.listStyle(.insetGrouped).overlay { if !find.isEmpty, apps.isEmpty, tools.isEmpty { Empty_(icon: "magnifyingglass", title: "Ничего не нашлось", text: "По запросу «\(find)» ничего нет.") } }
            .navigationTitle("Поиск").bigTitle().searchable(text: $find, prompt: "Приложения и инструменты").modifier(Destinations())
        }
    }
}

/// Страница приложения в духе TestFlight
struct AppPage: View {
    let id: String
    @EnvironmentObject private var store: Store; @State private var busy = false; @State private var form = false; @State private var remove = false; @State private var shots: [UIImage] = []; @State private var full: Build?; @State private var news: Version?; @State private var more = false; @State private var small = false; @State private var hue = Color(red: 0.36, green: 0.38, blue: 0.45)
    var body: some View {
        if let p = store.project(id) {
            let last = store.last(p), on = store.builds.first { $0.project == id && $0.status.active }, r = store.ready(p), sign = store.sign(p)
            ScrollView { VStack(spacing: 0) {
                hero(p, on, r)
                VStack(alignment: .leading, spacing: 26) {
                    strip(p, r ?? last, sign)
                    if let last, last.status == .failure { Button { store.path.append(.build(last.id)) } label: { HStack(spacing: 14) { Image(systemName: "exclamationmark.triangle.fill").font(.title2).foregroundStyle(.red); VStack(alignment: .leading, spacing: 2) { Text("Сборка \(last.num ?? 0) не удалась").font(.headline); Text("Посмотреть причину и исправить").font(.subheadline).foregroundStyle(.secondary) }; Spacer(); chevron }.panel() }.buttonStyle(.plain) }
                    if let news { block("Что изменилось") { VStack(alignment: .leading, spacing: 6) { Text(news.message).lineLimit(more ? nil : 3).frame(maxWidth: .infinity, alignment: .leading); HStack { Text(Date(ms: news.at).ago).foregroundStyle(.secondary); Spacer(); if !more, news.message.count > 110 { Button("ещё") { withAnimation { more = true } } } }.font(.subheadline) }.padding(16) } }
                    if !shots.isEmpty { Gallery(shots: shots) }
                    block("Работа над приложением") {
                        if on == nil { tap("Живой iPhone", "hand.tap.fill", .blue, "Нажимайте на своё приложение сами") { go(p, live: true) }; line }
                        link("Код", "chevron.left.forwardslash.chevron.right", .indigo, store.drafts[id].map { "Не сохранено: \($0.count)" }, .code(id, nil, nil)); line
                        link("Написать с ИИ", "sparkles", .purple, nil, .ai(id, last?.status == .failure ? last?.id : nil)); line
                        link("Версии кода", "clock.arrow.circlepath", .orange, nil, .versions(id)); line
                        link("Путь в App Store", "flag.checkered", .green, nil, .road(id))
                    }
                    block("Сведения о приложении") {
                        fact("Репозиторий", p.repo.split(separator: "/").last.map(String.init) ?? p.repo)
                        if let b = p.bundle, !b.isEmpty { line0; fact("Bundle ID", b) }
                        if let x = r ?? last { line0; fact("Дата сборки", Date(ms: x.created).formatted(.dateTime.day().month().year().hour().minute().locale(Locale(identifier: "ru_RU")))) }
                        if let f = full, let e = f.finished { line0; fact("Собиралась", Duration.seconds(max(0, e / 1000 - f.begun.timeIntervalSince1970)).formatted(.time(pattern: .minuteSecond))) }
                        if let n = full?.files?["ipa"] { line0; fact("Размер", Int(n).bytes) }
                        if let r { line0; fact("Хранится до", Date(ms: r.created + 14 * 864e5).formatted(.dateTime.day().month().year().locale(Locale(identifier: "ru_RU")))) }
                        if let sign { line0; fact("Подпись до", Date(ms: sign.until).formatted(.dateTime.day().month().hour().minute().locale(Locale(identifier: "ru_RU")))) }
                    }
                    block(nil) {
                        if let r { Toggle("Напоминать о подписи", isOn: Binding(get: { sign != nil }, set: { v in mark(sign?.id ?? r.id, v) })).padding(.horizontal, 16).padding(.vertical, 11); line0 }
                        NavigationLink(value: Route.history(id)) { HStack { Text("Предыдущие сборки"); Spacer(); chevron }.padding(16).contentShape(.rect) }.buttonStyle(.plain)
                    }
                    Button(role: .destructive) { remove = true } label: { Text("Удалить приложение").frame(maxWidth: .infinity).padding(.vertical, 15).background(Color.card, in: .capsule) }.buttonStyle(.plain).foregroundStyle(.red)
                }.padding(.horizontal, 18).padding(.top, 18).padding(.bottom, 30).frame(maxWidth: 640).frame(maxWidth: .infinity).background(Color.ground)
            } }
            .background(Color.ground).navigationBarTitleDisplayMode(.inline).navigationTitle(small ? p.name : "").refreshable { await store.refresh(); await load(p) }
            .toolbar {
                ToolbarItem(placement: .principal) { AppIcon(id: id, name: p.name, size: 34).opacity(small ? 1 : 0).animation(.easeOut(duration: 0.15), value: small) }
                ToolbarItem(placement: .primaryAction) { Menu { if on == nil { Button { go(p) } label: { Label("Собрать", systemImage: "hammer") }; Button { go(p, fast: true) } label: { Label("Собрать только IPA", systemImage: "hare") }; Divider() }; Button { form = true } label: { Label("Настройки", systemImage: "slider.horizontal.3") }; Link(destination: URL(string: "https://github.com/\(p.repo)")!) { Label("Открыть на GitHub", systemImage: "arrow.up.right.square") } } label: { Label("Ещё", systemImage: "ellipsis") } }
            }
            .sheet(isPresented: $form) { ProjectSettings(p: p) }
            .confirmationDialog("Удалить «\(p.name)»?", isPresented: $remove, titleVisibility: .visible) { Button("Удалить приложение", role: .destructive) { Task { do { let _: Done = try await API.post("/projects/delete", ["id": id]); store.path = []; await store.refresh() } catch { store.fail(error) } } } } message: { Text("Приложение и история сборок исчезнут из Coder Verifure. Код на GitHub останется.") }
            .task(id: "\(r?.id ?? "")\(store.icons)") { await load(p) }
        } else if store.loaded { Empty_(icon: "questionmark.folder", title: "Приложения нет", text: "Возможно, его удалили на сайте.").ground() } else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity).ground() }
    }
    private var chevron: some View { Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary) }
    private var line: some View { Divider().padding(.leading, 60) }
    private var line0: some View { Divider().padding(.leading, 16) }
    private func hero(_ p: Project, _ on: Build?, _ r: Build?) -> some View {
        VStack(spacing: 18) {
            AppIcon(id: id, name: p.name, size: 132, stamp: store.icons).id(store.icons).shadow(color: .black.opacity(0.25), radius: 18, y: 8)
            Text(p.name).font(.title.bold()).multilineTextAlignment(.center)
            HStack(spacing: 10) {
                Group {
                    if let r { if let part = Loads.shared.parts[r.id] { wide("Загрузка \(Int(part * 100)) %") { Loads.shared.stop(r.id) } } else { wide("Установить") { Task { await store.install(r) } } } }
                    if let on { wide(on.sim?.live == true ? "Открыть iPhone" : "Смотреть сборку") { store.path.append(on.sim?.live == true ? .live(on.id) : .build(on.id)) } } else { wide(r == nil ? "Собрать" : "Собрать снова") { go(p) } }
                }
            }.disabled(busy)
        }.foregroundStyle(.white).padding(.horizontal, 24).padding(.top, 12).padding(.bottom, 26).frame(maxWidth: .infinity)
            .background(alignment: .bottom) { LinearGradient(colors: [hue.mix_(0.45), hue.mix_(0.2)], startPoint: .top, endPoint: .bottom).frame(height: 1400) }
            .background { GeometryReader { g in Color.clear.change(of: g.frame(in: .global).maxY < 260) { _, v in small = v } } }
    }
    private func wide(_ t: String, _ f: @escaping () -> Void) -> some View { Button { Buzz.tap(); f() } label: { Text(t).font(.headline).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: .infinity).padding(.vertical, 14).padding(.horizontal, 8).background(.black.opacity(0.22), in: .capsule).contentShape(.capsule) }.buttonStyle(.plain) }
    private func strip(_ p: Project, _ b: Build?, _ s: Sign?) -> some View {
        HStack(spacing: 0) {
            cell("Сборка", b?.num.map(String.init) ?? "–", b.map { $0.status.name } ?? "Ещё не было"); Divider().frame(height: 44)
let size = full?.files?["ipa"].map { Int($0).bytes.components(separatedBy: .whitespaces.union(.init(charactersIn: "\u{a0}\u{202f}"))) } ?? []
            cell("Размер", size.first ?? "–", size.count > 1 ? size[1] : "ещё неизвестен"); Divider().frame(height: 44)
            let u = s.map { Date(ms: $0.until) } ?? b.flatMap { $0.status == .success ? Date(ms: $0.created + 14 * 864e5) : nil }, x = u?.left.split(separator: " ").map(String.init) ?? []
            cell(s == nil ? "Хранится" : "Истекает", x.count > 1 ? x[0] : "–", x.last ?? "Нет файла")
        }.padding(.vertical, 14).background(Color.card, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }
    private func cell(_ t: String, _ v: String, _ s: String) -> some View { VStack(spacing: 5) { Text(t.uppercased()).font(.caption2.weight(.semibold)); Text(v).font(.system(.title2, design: .rounded).weight(.bold)).monospacedDigit(); Text(s).font(.footnote) }.foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: .infinity).accessibilityElement(children: .combine) }
    private func block<C: View>(_ t: String?, @ViewBuilder _ c: () -> C) -> some View { VStack(alignment: .leading, spacing: 10) { if let t { Text(t).font(.title3.bold()).padding(.leading, 4) }; VStack(spacing: 0) { c() }.background(Color.card, in: RoundedRectangle(cornerRadius: 24, style: .continuous)) } }
    private func fact(_ k: String, _ v: String) -> some View { HStack(spacing: 16) { Text(k); Spacer(minLength: 0); Text(v).foregroundStyle(.secondary).multilineTextAlignment(.trailing).lineLimit(1).truncationMode(.middle).textSelection(.enabled) }.padding(16) }
    private func tile(_ t: String, _ i: String, _ c: Color, _ s: String?) -> some View { HStack(spacing: 14) { Image(systemName: i).font(.system(size: 15, weight: .semibold)).foregroundStyle(.white).frame(width: 30, height: 30).background(c.gradient, in: RoundedRectangle(cornerRadius: 7.5, style: .continuous)); VStack(alignment: .leading, spacing: 1) { Text(t); if let s { Text(s).font(.footnote).foregroundStyle(.secondary) } }; Spacer(); chevron }.padding(.horizontal, 16).padding(.vertical, 11).contentShape(.rect) }
    private func tap(_ t: String, _ i: String, _ c: Color, _ s: String?, _ f: @escaping () -> Void) -> some View { Button(action: f) { tile(t, i, c, s) }.buttonStyle(.plain).disabled(busy) }
    private func link(_ t: String, _ i: String, _ c: Color, _ s: String?, _ r: Route) -> some View { NavigationLink(value: r) { tile(t, i, c, s) }.buttonStyle(.plain) }
    private func go(_ p: Project, fast: Bool = false, live: Bool = false) {
        busy = true; Task { do { if store.drafts[id] != nil { _ = try await store.saveDrafts(id) } } catch { store.fail(error); busy = false; return }; if let b = await store.start(p, fast: fast, live: live) { store.path.append(live ? .live(b) : .build(b)) }; busy = false }
    }
    private func mark(_ b: String, _ v: Bool) { Task { do { let _: Done = try await API.post("/signs", ["id": b, "drop": !v]); if v { await Notify.ask() } else { Notify.drop(b) }; await store.loadSigns() } catch { store.fail(error) } } }
    private func load(_ p: Project) async {
        if let i = UIImage(contentsOfFile: Shared.icon(id).path), let c = i.average { withAnimation { hue = Color(c) } }
        if let r = store.ready(p) { if let f: Build = try? await API.get("/builds/\(r.id)") { full = f }; if shots.isEmpty, r.sim?.fast != true, let d = try? await API.data("/builds/\(r.id)/preview"), let z = try? Zip.read(d) { withAnimation { shots = Shots.images(z) } } }
        let l: [Version]? = try? await API.get("/code/versions?project=\(id)"); if let l { news = l.first { !$0.message.hasPrefix("Coder Verifure:") && !$0.message.hasPrefix("VibeMac") } }
    }
}
extension Color { func mix_(_ k: Double) -> Color { var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0; UIColor(self).getRed(&r, green: &g, blue: &b, alpha: &a); let top = max(r, g, b, 0.01), s = min(1, 0.62 / top) * (1 - k); return Color(red: r * s, green: g * s, blue: b * s) } }
extension UIImage { var average: UIColor? { guard let c = cgImage else { return nil }; var p = [UInt8](repeating: 0, count: 4); guard let x = CGContext(data: &p, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }; x.interpolationQuality = .medium; x.draw(c, in: CGRect(x: 0, y: 0, width: 1, height: 1)); return UIColor(red: CGFloat(p[0]) / 255, green: CGFloat(p[1]) / 255, blue: CGFloat(p[2]) / 255, alpha: 1) } }
