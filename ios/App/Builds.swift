import SwiftUI

struct BuildRow: View {
    let b: Build; var icon = true
    var body: some View { HStack(spacing: 14) { if icon { AppIcon(id: b.project ?? b.id, name: b.name, size: 46) }; VStack(alignment: .leading, spacing: 2) { Text(icon ? b.name : "Сборка \(b.num ?? 0)").font(.body.weight(.medium)).lineLimit(1); Text("\(icon ? b.num.map { "Сборка \($0) · " } ?? "" : "")\(Date(ms: b.created).ago)\(b.sim?.live == true ? " · живой iPhone" : b.sim?.fast == true ? " · только IPA" : "")").font(.subheadline).foregroundStyle(.secondary).lineLimit(1) }; Spacer(minLength: 4); if b.status == .running { ProgressView() } else { Image(systemName: "\(b.status.icon == "exclamationmark" ? "exclamationmark" : b.status == .queued ? "clock" : b.status == .success ? "checkmark" : b.status == .cancelled ? "stop" : "questionmark").circle.fill").font(.title3).symbolRenderingMode(.hierarchical).foregroundStyle(b.status.color).accessibilityLabel(b.status.name) } }.contentShape(.rect) }
}
struct Builds: View {
    @Environment(Store.self) private var store
    private var days: [(String, [Build])] {
        let c = Calendar.current, f = DateFormatter(); f.locale = Locale(identifier: "ru_RU"); f.setLocalizedDateFormatFromTemplate("d MMMM")
        let l = store.builds.filter { !$0.status.active }, k = { (b: Build) -> String in let d = Date(ms: b.created); return c.isDateInToday(d) ? "Сегодня" : c.isDateInYesterday(d) ? "Вчера" : f.string(from: d) }
        var out: [(String, [Build])] = []; for b in l { if out.last?.0 == k(b) { out[out.count - 1].1.append(b) } else { out.append((k(b), [b])) } }; return out
    }
    var body: some View {
        @Bindable var store = store; let on = store.builds.filter { $0.status.active }
        NavigationStack(path: $store.paths[1]) {
            List {
                if !on.isEmpty { Section { ForEach(on) { row($0) } } header: { Head("Идут сейчас") } }
                ForEach(days, id: \.0) { d in Section { ForEach(d.1) { row($0) } } header: { Head(d.0) } }
            }.listStyle(.insetGrouped)
                .overlay { if store.loaded, store.builds.isEmpty { Empty_(icon: "hammer", title: "Сборок пока нет", text: "Откройте приложение и нажмите «Собрать».") } else if !store.loaded { ProgressView() } }
                .navigationTitle("Сборки").toolbarTitleDisplayMode(.inlineLarge).refreshable { await store.refresh() }.modifier(Avatar()).modifier(Destinations())
        }
    }
    private func row(_ b: Build) -> some View { NavigationLink(value: Route.build(b.id)) { BuildRow(b: b).padding(.vertical, 4) } }
}
struct Head: View { let t: String; init(_ t: String) { self.t = t }; var body: some View { Text(t).font(.headline).foregroundStyle(Color(.secondaryLabel)).textCase(nil) } }
struct History: View {
    let project: String; @Environment(Store.self) private var store
    var body: some View { List { ForEach(store.builds.filter { $0.project == project }) { b in NavigationLink(value: Route.build(b.id)) { BuildRow(b: b, icon: false).padding(.vertical, 2) } } }.navigationTitle("Предыдущие сборки").navigationBarTitleDisplayMode(.inline) }
}
struct BuildView: View {
    let id: String
    @Environment(Store.self) private var store; @State private var b: Build?; @State private var gone = false; @State private var shots: [UIImage] = []; @State private var stop = false; @State private var log = false
    var body: some View {
        ScrollView { if let b { VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 16) { AppIcon(id: b.project ?? b.id, name: b.name, size: 62); VStack(alignment: .leading, spacing: 3) { Text(b.status.name).font(.title2.bold()); if b.status.active { HStack(spacing: 4) { Text("Прошло"); Tick(since: Date(ms: b.created)) }.foregroundStyle(.secondary) } else if let f = b.finished { Text("Заняла \(Duration.milliseconds(max(0, f - b.begun.timeIntervalSince1970 * 1000)).formatted(.units(allowed: [.hours, .minutes, .seconds], width: .abbreviated)))").foregroundStyle(.secondary) } } }.padding(.top, 8)
            if b.status == .queued { Text((b.attempt ?? 1) > 1 ? "Свободного Mac не нашлось, снова стоим в очереди. Приложение можно закрыть: бот напишет." : "Ждём свободный Mac у GitHub. Приложение можно закрыть: бот напишет, когда всё будет готово.").foregroundStyle(.secondary) }
            if b.sim?.live == true, b.status.active { Button { store.path.append(.live(id)) } label: { Label("Открыть живой iPhone", systemImage: "hand.tap.fill").frame(maxWidth: .infinity) }.mainButton() }
            if b.files?["ipa"] != nil { ipaCard(b) }
            if let w = b.why, b.status == .failure { VStack(alignment: .leading, spacing: 12) { Text(w.title).font(.headline).foregroundStyle(.bad); Text(w.text); if let p = b.project { Button { store.path.append(.ai(p, id)) } label: { Label("Исправить с ИИ", systemImage: "sparkles").frame(maxWidth: .infinity) }.mainButton() } }.panel() }
            if let l = b.issues, !l.isEmpty { VStack(alignment: .leading, spacing: 10) { Text("Где ошибки").font(.title3.bold()); ForEach(l.prefix(30), id: \.self) { i in Button { if let p = b.project { store.path.append(.code(p, i.path, i.line)) } } label: { VStack(alignment: .leading, spacing: 4) { Text("\(i.path.split(separator: "/").last ?? ""), строка \(i.line)").font(.subheadline.weight(.semibold)).foregroundStyle(i.level == "error" ? Color.bad : Color.tone); Text(i.text).font(.callout.monospaced()).multilineTextAlignment(.leading) }.panel() }.buttonStyle(.plain).accessibilityHint("Открыть в коде") } } }
            if !shots.isEmpty { Gallery(shots: shots) }
            if let s = b.steps?.filter({ $0.result != "skipped" }), !s.isEmpty { Steps(steps: s) }
            if let t = b.log, !t.isEmpty { DisclosureGroup("Журнал", isExpanded: $log) { ScrollView(.horizontal) { Text(t).font(.caption.monospaced()).textSelection(.enabled).padding(.vertical, 8) }; CopyButton(text: t) }.panel() }
        }.padding(.horizontal, 18).padding(.bottom, 30).frame(maxWidth: 700).frame(maxWidth: .infinity) } else if gone { Empty_(icon: "hammer", title: "Сборки нет", text: "Возможно, её удалили вместе с проектом.").padding(.top, 80) } else { ProgressView().controlSize(.large).padding(.top, 160).frame(maxWidth: .infinity) } }
        .ground().navigationTitle(b.map { "\($0.name)\($0.num.map { " №\($0)" } ?? "")" } ?? "Сборка").navigationBarTitleDisplayMode(.inline).refreshable { await load() }
        .toolbar { ToolbarItem(placement: .primaryAction) { if let b { if b.status.active { Button("Остановить", role: .destructive) { stop = true } } else if let p = store.project(b.project) { Button { Task { if let n = await store.start(p) { store.path.append(.build(n)) } } } label: { Label("Собрать снова", systemImage: "arrow.clockwise") } } } } }
        .confirmationDialog("Остановить сборку?", isPresented: $stop, titleVisibility: .visible) { Button("Остановить", role: .destructive) { Task { do { let _: Done = try await API.post("/builds/\(id)/cancel"); try? await Task.sleep(for: .seconds(2)); await load() } catch { store.fail(error) } } } }
        .task { await load(); while !Task.isCancelled, b?.status.active == true { try? await Task.sleep(for: .seconds(6)); if !Task.isCancelled { await load() } } }
    }
    private func load() async {
        do { let n: Build = try await API.get("/builds/\(id)"); withAnimation(.smooth) { b = n }; store.put(n); if n.status == .success, n.files?["preview"] != nil, shots.isEmpty, let d = try? await API.data("/builds/\(id)/preview"), let z = try? Zip.read(d) { shots = Shots.images(z) } }
        catch { if (error as? Oops)?.code == 404 { gone = true } else if b == nil { store.fail(error) } }
    }
    private func ipaCard(_ b: Build) -> some View {
        HStack(spacing: 14) {
            AppIcon(id: b.project ?? b.id, name: b.name, size: 52); VStack(alignment: .leading, spacing: 2) { Text("IPA готов").font(.headline); Text(Loads.shared.have(b) != nil ? "Уже на этом iPhone" : Int(b.files?["ipa"] ?? 0).bytes).font(.subheadline).foregroundStyle(.secondary) }; Spacer()
            if let u = Loads.shared.have(b) { ShareLink(item: u) { Image(systemName: "square.and.arrow.up") }.accessibilityLabel("Поделиться").padding(.trailing, 4) }; GetButton(b: b)
        }.panel()
    }
}
struct Steps: View {
    let steps: [Build.Step]
    var body: some View { VStack(alignment: .leading, spacing: 0) { ForEach(steps.indices, id: \.self) { i in let s = steps[i], on = s.status == "in_progress", ok = s.result == "success", bad = s.result != nil && !ok
        HStack(spacing: 12) { Group { if on { ProgressView().controlSize(.small).tint(.tone) } else { Image(systemName: ok ? "checkmark" : bad ? "xmark" : "circle.dotted").font(.footnote.bold()).foregroundStyle(ok ? Color.good : bad ? .bad : .secondary) } }.frame(width: 22); Text(s.name).foregroundStyle(on || s.result != nil ? .primary : .secondary); Spacer(); if on, let f = s.from { Tick(since: Date(ms: f)).font(.footnote).foregroundStyle(.secondary) } else if let f = s.from, let t = s.to, t > f { Text(Duration.milliseconds(t - f).formatted(.time(pattern: .minuteSecond))).font(.footnote).foregroundStyle(.secondary).monospacedDigit() } }.padding(.vertical, 11)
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
    let build: Build; @Environment(Store.self) private var store; @Environment(\.dismiss) private var dismiss
    private var steps: [(String, String)] { [("Включите Loopback", "В приложении WireGuard. Другой VPN на это время выключите."), ("Откройте siboot", "В a-Shell mini напишите siboot и нажмите Return."), ("Выберите файл", "Custom .ipa, Choose an IPA, «На iPhone», папка Coder Verifure."), ("Нажмите Install", "И дождитесь конца, не закрывая a-Shell mini.")] }
    var body: some View {
        NavigationStack { List {
            Section { HStack(spacing: 14) { AppIcon(id: build.project ?? build.id, name: build.name, size: 52); VStack(alignment: .leading, spacing: 2) { Text(Loads.title(build)).font(.headline); Label("Лежит в «Файлах»", systemImage: "checkmark.circle.fill").font(.subheadline).foregroundStyle(.green) }; Spacer(); if let u = Loads.shared.have(build) { ShareLink(item: u) { Image(systemName: "square.and.arrow.up") }.accessibilityLabel("Поделиться") } }.padding(.vertical, 4) }
            Section { ForEach(steps.indices, id: \.self) { i in HStack(alignment: .top, spacing: 14) { Image(systemName: "\(i + 1).circle.fill").font(.title2).symbolRenderingMode(.hierarchical).foregroundStyle(.tone); VStack(alignment: .leading, spacing: 3) { Text(steps[i].0).font(.headline); Text(steps[i].1).foregroundStyle(.secondary) } }.padding(.vertical, 3) } } footer: { Text("Apple не разрешает приложениям ставить другие IPA самим, поэтому последний шаг делает siboot. Подпись с бесплатным Apple ID работает 7 дней.") }
            if store.project(build.project) != nil { Section { Button { Task { do { let _: Done = try await API.post("/signs", ["id": build.id]); await Notify.ask(); await store.loadSigns(); store.note = "Напомним за день до конца подписи"; dismiss() } catch { store.fail(error) } } } label: { Label("Уже поставил, напомнить о подписи", systemImage: "bell.badge.fill") } } }
            Section { Link(destination: URL(string: "/install/", relativeTo: API.site)!.absoluteURL) { Label("Подробно, с картинками", systemImage: "book.fill") } }
        }.navigationTitle("Поставить на iPhone").navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .confirmationAction) { Button("Готово") { dismiss() } } } }.presentationDetents([.medium, .large])
    }
}
