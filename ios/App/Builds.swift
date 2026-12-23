import SwiftUI
import UniformTypeIdentifiers

struct BuildRow: View {
    let b: Build
    var body: some View { HStack(spacing: 14) { Mark(s: b.status, size: 34); VStack(alignment: .leading, spacing: 2) { Text(b.name).font(.body.weight(.medium)).lineLimit(1); Text("\(b.status.name), \(Date(ms: b.created).ago)\(b.sim?.live == true ? ", живой iPhone" : b.sim?.fast == true ? ", только IPA" : "")").font(.subheadline).foregroundStyle(.secondary) }; Spacer(minLength: 0); if let n = b.num { Text("№\(n)").font(.footnote).foregroundStyle(.tertiary) } }.contentShape(.rect) }
}
struct Builds: View {
    @Environment(Store.self) private var store
    var body: some View {
        @Bindable var store = store
        NavigationStack(path: $store.paths[1]) {
            List { ForEach(store.builds) { b in NavigationLink(value: Route.build(b.id)) { BuildRow(b: b).padding(.vertical, 4) } }.listRowBackground(Color.card) }
                .overlay { if store.loaded, store.builds.isEmpty { Empty_(icon: "hammer", title: "Сборок пока нет", text: "Откройте проект и нажмите «Собрать».") } else if !store.loaded { ProgressView() } }
                .ground().navigationTitle("Сборки").refreshable { await store.refresh() }.modifier(Destinations())
        }
    }
}
struct IPAFile: FileDocument {
    static let readableContentTypes = [UTType(filenameExtension: "ipa") ?? .data]; var url: URL
    init(url: URL) { self.url = url }
    init(configuration c: ReadConfiguration) throws { throw CocoaError(.featureUnsupported) }
    func fileWrapper(configuration c: WriteConfiguration) throws -> FileWrapper { try FileWrapper(url: url) }
}
struct BuildView: View {
    let id: String
    @Environment(Store.self) private var store; @State private var b: Build?; @State private var gone = false; @State private var ipa: URL?; @State private var part: Double?; @State private var export = false; @State private var guide = false; @State private var shots: [UIImage] = []; @State private var stop = false; @State private var log = false
    var body: some View {
        ScrollView { if let b { VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 16) { Mark(s: b.status, size: 58); VStack(alignment: .leading, spacing: 3) { Text(b.status.name).font(.title2.bold()); if b.status.active { HStack(spacing: 4) { Text("Прошло"); Tick(since: Date(ms: b.created)) }.foregroundStyle(.secondary) } else if let f = b.finished { Text("Заняла \(Duration.milliseconds(max(0, f - b.begun.timeIntervalSince1970 * 1000)).formatted(.units(allowed: [.hours, .minutes, .seconds], width: .abbreviated)))").foregroundStyle(.secondary) } } }.padding(.top, 8)
            if b.status == .queued { Text((b.attempt ?? 1) > 1 ? "Свободного Mac не нашлось, снова стоим в очереди. Приложение можно закрыть: бот напишет." : "Ждём свободный Mac у GitHub. Приложение можно закрыть: бот напишет, когда всё будет готово.").foregroundStyle(.secondary) }
            if b.sim?.live == true, b.status.active { Button { store.path.append(.live(id)) } label: { Label("Открыть живой iPhone", systemImage: "hand.tap.fill").frame(maxWidth: .infinity) }.mainButton() }
            if b.files?["ipa"] != nil { ipaCard(b) }
            if let w = b.why, b.status == .failure { VStack(alignment: .leading, spacing: 12) { Text(w.title).font(.headline).foregroundStyle(.bad); Text(w.text); if let p = b.project { Button { store.path.append(.ai(p, id)) } label: { Label("Исправить с ИИ", systemImage: "sparkles").frame(maxWidth: .infinity) }.mainButton() } }.panel() }
            if let l = b.issues, !l.isEmpty { VStack(alignment: .leading, spacing: 10) { Text("Где ошибки").font(.title3.bold()); ForEach(l.prefix(30), id: \.self) { i in Button { if let p = b.project { store.path.append(.code(p, i.path, i.line)) } } label: { VStack(alignment: .leading, spacing: 4) { Text("\(i.path.split(separator: "/").last ?? ""), строка \(i.line)").font(.subheadline.weight(.semibold)).foregroundStyle(i.level == "error" ? Color.bad : Color.gold); Text(i.text).font(.callout.monospaced()).multilineTextAlignment(.leading) }.panel() }.buttonStyle(.plain).accessibilityHint("Открыть в коде") } } }
            if !shots.isEmpty { Gallery(shots: shots) }
            if let s = b.steps?.filter({ $0.result != "skipped" }), !s.isEmpty { Steps(steps: s) }
            if let t = b.log, !t.isEmpty { DisclosureGroup("Журнал", isExpanded: $log) { ScrollView(.horizontal) { Text(t).font(.caption.monospaced()).textSelection(.enabled).padding(.vertical, 8) }; CopyButton(text: t) }.panel() }
        }.padding(.horizontal, 18).padding(.bottom, 30).frame(maxWidth: 700).frame(maxWidth: .infinity) } else if gone { Empty_(icon: "hammer", title: "Сборки нет", text: "Возможно, её удалили вместе с проектом.").padding(.top, 80) } else { ProgressView().controlSize(.large).padding(.top, 160).frame(maxWidth: .infinity) } }
        .ground().navigationTitle(b.map { "\($0.name)\($0.num.map { " №\($0)" } ?? "")" } ?? "Сборка").navigationBarTitleDisplayMode(.inline).refreshable { await load() }
        .toolbar { ToolbarItem(placement: .primaryAction) { if let b { if b.status.active { Button("Остановить", role: .destructive) { stop = true } } else if let p = store.project(b.project) { Button { Task { if let n = await store.start(p) { store.path.append(.build(n)) } } } label: { Label("Собрать снова", systemImage: "arrow.clockwise") } } } } }
        .confirmationDialog("Остановить сборку?", isPresented: $stop, titleVisibility: .visible) { Button("Остановить", role: .destructive) { Task { do { let _: Done = try await API.post("/builds/\(id)/cancel"); try? await Task.sleep(for: .seconds(2)); await load() } catch { store.fail(error) } } } }
        .fileExporter(isPresented: $export, document: ipa.map(IPAFile.init), contentType: UTType(filenameExtension: "ipa") ?? .data, defaultFilename: b?.name ?? "app") { if case .success = $0 { store.note = "IPA сохранён в «Файлы»"; guide = true } }
        .sheet(isPresented: $guide) { InstallGuide(build: b) }
        .task { await load(); while !Task.isCancelled, b?.status.active == true { try? await Task.sleep(for: .seconds(6)); if !Task.isCancelled { await load() } } }
    }
    private func load() async {
        do { let n: Build = try await API.get("/builds/\(id)"); withAnimation(.smooth) { b = n }; store.put(n); if n.status == .success, n.files?["preview"] != nil, shots.isEmpty, let d = try? await API.data("/builds/\(id)/preview"), let z = try? Zip.read(d) { shots = Shots.images(z) } }
        catch { if (error as? Oops)?.code == 404 { gone = true } else if b == nil { store.fail(error) } }
    }
    private func ipaCard(_ b: Build) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) { Image(systemName: "shippingbox.fill").font(.title).foregroundStyle(.gold); VStack(alignment: .leading) { Text("IPA готов").font(.headline); Text(Int(b.files?["ipa"] ?? 0).bytes).font(.subheadline).foregroundStyle(.secondary) } }
            if let part { ProgressView(value: part).tint(.gold); Text("Скачиваем: \(Int(part * 100)) %").font(.footnote).foregroundStyle(.secondary).monospacedDigit() }
            else { Glasses { HStack(spacing: 10) { Button { get(b) { export = true } } label: { Label("Сохранить", systemImage: "square.and.arrow.down").frame(maxWidth: .infinity) }.mainButton(); if let ipa { ShareLink(item: ipa) { Image(systemName: "square.and.arrow.up") }.softButton() } else { Button { get(b) {} } label: { Image(systemName: "square.and.arrow.up") }.softButton().accessibilityLabel("Поделиться") } } }; Button("Как поставить на iPhone") { guide = true }.font(.subheadline) }
        }.panel()
    }
    private func get(_ b: Build, _ then: @escaping () -> Void) {
        if ipa != nil { then(); return }; part = 0
        Task { do { ipa = try await API.file("/api/builds/\(id)/app.ipa", name: "\(b.name).ipa") { part = $0 }; part = nil; Buzz.good(); then() } catch { part = nil; store.fail(error) } }
    }
}
struct Steps: View {
    let steps: [Build.Step]
    var body: some View { VStack(alignment: .leading, spacing: 0) { ForEach(steps.indices, id: \.self) { i in let s = steps[i], on = s.status == "in_progress", ok = s.result == "success", bad = s.result != nil && !ok
        HStack(spacing: 12) { Group { if on { ProgressView().controlSize(.small).tint(.gold) } else { Image(systemName: ok ? "checkmark" : bad ? "xmark" : "circle.dotted").font(.footnote.bold()).foregroundStyle(ok ? Color.good : bad ? .bad : .secondary) } }.frame(width: 22); Text(s.name).foregroundStyle(on || s.result != nil ? .primary : .secondary); Spacer(); if on, let f = s.from { Tick(since: Date(ms: f)).font(.footnote).foregroundStyle(.secondary) } else if let f = s.from, let t = s.to, t > f { Text(Duration.milliseconds(t - f).formatted(.time(pattern: .minuteSecond))).font(.footnote).foregroundStyle(.secondary).monospacedDigit() } }.padding(.vertical, 11)
        if i < steps.count - 1 { Divider().padding(.leading, 34) } } }.padding(.horizontal, 16).padding(.vertical, 5).background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) }
}
struct Gallery: View {
    let shots: [UIImage]; @State private var at: Int?; @Namespace private var ns
    var body: some View {
        VStack(alignment: .leading, spacing: 10) { Text("Снимки").font(.title3.bold()); ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 12) { ForEach(shots.indices, id: \.self) { i in Button { at = i } label: { Image(uiImage: shots[i]).resizable().scaledToFit().frame(height: 260).clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous)) }.buttonStyle(.plain).zoomSource("\(i)", ns).accessibilityLabel("Снимок \(i + 1)") } }.scrollTargetLayout() }.scrollTargetBehavior(.viewAligned).scrollClipDisabled() }
            .fullScreenCover(item: Binding(get: { at.map(Pick.init) }, set: { at = $0?.id })) { p in Full(shots: shots, at: p.id).zoomTo("\(p.id)", ns) }
    }
    struct Pick: Identifiable { let id: Int }
    struct Full: View { let shots: [UIImage]; @State var at: Int; @Environment(\.dismiss) private var dismiss
        var body: some View { NavigationStack { TabView(selection: $at) { ForEach(shots.indices, id: \.self) { Image(uiImage: shots[$0]).resizable().scaledToFit().tag($0) } }.tabViewStyle(.page).background(.black).toolbar { ToolbarItem(placement: .cancellationAction) { Button { dismiss() } label: { Image(systemName: "xmark") }.accessibilityLabel("Закрыть") }; ToolbarItem(placement: .primaryAction) { ShareLink(item: Image(uiImage: shots[at]), preview: SharePreview("Снимок \(at + 1)", image: Image(uiImage: shots[at]))) } } } } }
}
struct InstallGuide: View {
    let build: Build?; @Environment(Store.self) private var store; @Environment(\.dismiss) private var dismiss
    private let steps: [(String, String)] = [("Включите Loopback", "В приложении WireGuard. Другой VPN на это время выключите."), ("Откройте siboot", "В a-Shell mini напишите siboot и нажмите Return."), ("Выберите файл", "Custom .ipa, затем Choose an IPA и ваш файл из «Файлов»."), ("Нажмите Install", "И дождитесь конца, не закрывая a-Shell mini.")]
    var body: some View {
        NavigationStack { List {
            Section { ForEach(steps.indices, id: \.self) { i in HStack(alignment: .top, spacing: 14) { Text("\(i + 1)").font(.show(30)).foregroundStyle(.gold).frame(width: 26); VStack(alignment: .leading, spacing: 3) { Text(steps[i].0).font(.headline); Text(steps[i].1).foregroundStyle(.secondary) } }.padding(.vertical, 4) } } footer: { Text("Подпись с бесплатным Apple ID работает 7 дней. Обновлять её нужно в siboot на вкладке My apps.") }
            if let build { Section { Button { Task { do { let _: Done = try await API.post("/signs", ["id": build.id]); await Notify.ask(); Notify.sign(id: build.id, name: build.name, until: Date(timeIntervalSinceNow: 7 * 86400)); store.note = "Напомним за день до конца подписи"; dismiss() } catch { store.fail(error) } } } label: { Label("Уже поставил, напомнить о подписи", systemImage: "bell.badge.fill") } } }
            Section { NavigationLink { WebPanel(title: "Установка", path: "/install/") } label: { Label("Подробно, с картинками", systemImage: "book.fill") } }
        }.navigationTitle("Поставить на iPhone").navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .confirmationAction) { Button("Готово") { dismiss() } } } }.presentationDetents([.medium, .large])
    }
}
