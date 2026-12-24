import SwiftUI
import PhotosUI
import UniformTypeIdentifiers
import ImageIO

// Инструменты для файлов и картинок. Рисуем сами, поэтому интернет не нужен

/// Картинки точного размера в пикселях
enum Draw {
    static func image(_ w: Int, _ h: Int, clear: Bool = false, _ f: (CGContext) -> Void) -> CGImage? {
        guard w > 0, h > 0, let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: (clear ? CGImageAlphaInfo.premultipliedLast : .noneSkipLast).rawValue) else { return nil }
        c.interpolationQuality = .high; c.translateBy(x: 0, y: CGFloat(h)); c.scaleBy(x: 1, y: -1); UIGraphicsPushContext(c); f(c); UIGraphicsPopContext(); return c.makeImage()
    }
    static func png(_ i: CGImage?) throws -> Data {
        let d = NSMutableData(); guard let i, let o = CGImageDestinationCreateWithData(d, UTType.png.identifier as CFString, 1, nil) else { throw Oops(text: "Не хватило памяти. Возьмите картинку поменьше.", code: 0) }
        CGImageDestinationAddImage(o, i, nil); guard CGImageDestinationFinalize(o) else { throw Oops(text: "Картинка не сохранилась.", code: 0) }; return d as Data
    }
    /// Есть ли у PNG прозрачность: App Store такую иконку не возьмёт
    static func solid(_ d: Data) -> Bool { d.count > 25 && (d[25] == 2 || d[25] == 0 || d[25] == 3) }
}
extension UIImage { var pixels: CGSize { CGSize(width: size.width * scale, height: size.height * scale) } }
/// Картинки из «Фото» или из «Файлов»
struct ImageRows: View { var many = false; let done: ([(String, UIImage)]) -> Void; @State private var l: [PhotosPickerItem] = []; @State private var busy = false; @State private var bad: String?
    var body: some View {
        PhotosPicker(selection: $l, maxSelectionCount: many ? 40 : 1, matching: .images) { HStack { Label("Из «Фото»", systemImage: "photo.on.rectangle"); if busy { Spacer(); ProgressView() } } }.disabled(busy)
            .change(of: l) { _, v in guard !v.isEmpty else { return }; busy = true; bad = nil; Task { var o: [(String, UIImage)] = []; for (i, x) in v.enumerated() { if let d = try? await x.loadTransferable(type: Data.self), let p = UIImage(data: d) { o.append(("image-\(i + 1)", p)) } }; busy = false; l = []; o.isEmpty ? (bad = "Картинка не открылась. Попробуйте другую.") : done(o) } }
        FileRow(title: "Из «Файлов»", types: [.image], many: many) { u in busy = true; bad = nil; Task { var o: [(String, UIImage)] = []; for x in u.prefix(40) { if let d = try? await Files.load(x, max: 60_000_000), let p = UIImage(data: d) { o.append((x.deletingPathExtension().lastPathComponent, p)) } }; busy = false; o.isEmpty ? (bad = "Картинка не открылась. Подойдут PNG, JPEG, HEIC и WebP.") : done(o) } }
        if let bad { Text(bad).font(.subheadline).foregroundStyle(.red) }
    }
}

struct IconTool: View { @State private var pic: UIImage?; @State private var bg = Color.white; @State private var ok: Bool?
    var body: some View { ToolForm(intro: pic == nil) {
        if let pic { let s = pic.pixels, small = min(s.width, s.height) < 1024
            Section { HStack(spacing: 22) { Spacer(); icon(pic, 120); VStack(spacing: 12) { icon(pic, 60); icon(pic, 40) }; Spacer() }.padding(.vertical, 14) } header: { Head("Как будет выглядеть") } footer: { Text("Исходник \(Int(s.width))×\(Int(s.height))." + (small ? " Меньше 1024, иконка будет нерезкой." : "") + (s.width != s.height ? " Лишнее по краям обрежется." : "")).foregroundStyle(small ? Color.orange : Color(.secondaryLabel)) }
            Section { ColorPicker("Фон под прозрачными местами", selection: $bg, supportsOpacity: false); let c = UIColor(bg)
                SaveButton(title: "Сохранить AppIcon.zip", name: "AppIcon.zip") { try Self.pack(pic, c) } } footer: { Text("Внутри готовая папка AppIcon.appiconset: положите её в Assets.xcassets. Прозрачность убрана, как требует App Store.") }
        }
        Section { ImageRows { l in withAnimation { pic = l.first?.1 } } } header: { Head(pic == nil ? "Выберите картинку" : "Другая картинка") } footer: { if pic == nil { Text("Лучше квадрат от 1024×1024.") } }
    }
        #if DEBUG
        .onAppear { if Demo.on, pic == nil { pic = UIImage(named: "Author"); ok = try? Draw.solid(Self.square(pic!, .white, 1024)); print("прозрачность убрана", ok as Any) } }
        #endif
    }
    private func icon(_ p: UIImage, _ n: CGFloat) -> some View { Image(uiImage: p).resizable().scaledToFill().frame(width: n, height: n).background(bg).clipShape(RoundedRectangle(cornerRadius: n * 0.225, style: .continuous)).overlay(RoundedRectangle(cornerRadius: n * 0.225, style: .continuous).strokeBorder(Color(.separator), lineWidth: 0.5)).accessibilityHidden(true) }
    nonisolated static func square(_ p: UIImage, _ bg: UIColor, _ n: Int) throws -> Data { let d = try Draw.png(Draw.image(n, n) { c in bg.setFill(); let r = CGRect(x: 0, y: 0, width: n, height: n); c.fill(r); let k = max(CGFloat(n) / p.size.width, CGFloat(n) / p.size.height), w = p.size.width * k, h = p.size.height * k; p.draw(in: CGRect(x: (CGFloat(n) - w) / 2, y: (CGFloat(n) - h) / 2, width: w, height: h)) }); guard Draw.solid(d) else { throw Oops(text: "Не получилось убрать прозрачность. Попробуйте JPEG.", code: 0) }; return d }
    nonisolated static func pack(_ p: UIImage, _ bg: UIColor) throws -> Data {
        var f = [("AppIcon.appiconset/icon-1024.png", try square(p, bg, 1024)), ("AppIcon.appiconset/Contents.json", Data("{\n  \"images\" : [\n    { \"filename\" : \"icon-1024.png\", \"idiom\" : \"universal\", \"platform\" : \"ios\", \"size\" : \"1024x1024\" }\n  ],\n  \"info\" : { \"author\" : \"xcode\", \"version\" : 1 }\n}\n".utf8))]
        for n in [180, 167, 152, 120, 87, 80, 76, 60, 58, 40, 29, 20] { f.append(("Отдельные размеры/icon-\(n).png", try square(p, bg, n))) }; return ZipBox.pack(f)
    }
}
struct ScaleTool: View { @State private var l: [(String, UIImage)] = []; @State private var w = ""
    private func points(_ p: UIImage) -> Int { min(1400, max(1, Int(w) ?? Int((p.pixels.width / 3).rounded()))) }
    var body: some View { ToolForm(intro: l.isEmpty) {
        Section { TextField("Сами рассчитаем", text: $w).keyboardType(.numberPad) } header: { Head("Ширина на экране, в точках") } footer: { Text("Оставьте пустым, если картинка уже в самом большом размере. Ширина экрана iPhone около 400 точек.") }
        if !l.isEmpty { Section { ForEach(l.indices, id: \.self) { i in let p = l[i].1, n = points(p), soft = p.pixels.width < CGFloat(n * 3); HStack(spacing: 14) { Image(uiImage: p).resizable().scaledToFit().frame(width: 46, height: 46); VStack(alignment: .leading) { Text(l[i].0); Text("\(n)×\(Int((CGFloat(n) * p.size.height / p.size.width).rounded())) точек" + (soft ? ". Маленькая, на iPhone будет мутной" : "")).font(.subheadline).foregroundStyle(soft ? Color.orange : Color(.secondaryLabel)) } } }
            let all = l.map { ($0.0, $0.1, points($0.1)) }; SaveButton(title: "Сохранить «Картинки.zip»", name: "Картинки.zip") { try Self.pack(all) } } header: { Head("Готово к сохранению") } footer: { Text("Положите папки из архива в Assets.xcassets. В коде: Image(\"\(l[0].0)\")") } }
        Section { ImageRows(many: true) { x in var used = Set<String>(); withAnimation { l = x.map { n, p in var s = n.swap(#"@\dx$"#, "").swap(#"[^\p{L}\p{N}_-]+"#, "-"); if s.isEmpty { s = "image" }; while !used.insert(s).inserted { s += "-2" }; return (s, p) } } } } header: { Head(l.isEmpty ? "Выберите картинки" : "Другие картинки") }
    } }
    nonisolated static func pack(_ l: [(String, UIImage, Int)]) throws -> Data { var f: [(String, Data)] = []
        for (name, p, n) in l { let dir = "\(name).imageset/"; var j: [String] = []
            for s in 1...3 { try autoreleasepool { let w = n * s, h = max(1, Int((CGFloat(w) * p.size.height / p.size.width).rounded())), file = name + (s > 1 ? "@\(s)x" : "") + ".png"; f.append((dir + file, try Draw.png(Draw.image(w, h, clear: true) { _ in p.draw(in: CGRect(x: 0, y: 0, width: w, height: h)) }))); j.append("    { \"filename\" : \(JSON.quote(file)), \"idiom\" : \"universal\", \"scale\" : \"\(s)x\" }") } }
            f.append((dir + "Contents.json", Data("{\n  \"images\" : [\n\(j.joined(separator: ",\n"))\n  ],\n  \"info\" : { \"author\" : \"xcode\", \"version\" : 1 }\n}\n".utf8))) }
        return ZipBox.pack(f) }
}
struct AssetsTool: View {
    struct Set_: Identifiable { let id: Int; let name, kind: String; let pic: UIImage?; let color: Color?; let bad: [String] }
    @State private var l: [Set_] = []; @State private var busy = false; @State private var bad: String?
    var body: some View { ToolForm(intro: l.isEmpty) {
        Section { FileRow(title: "Выбрать ZIP с Assets.xcassets", icon: "doc.zipper", types: [.zip]) { u in busy = true; bad = nil; Task { do { let f = try await Files.copy(u[0]); l = try await Task.detached { try Self.scan(f) }.value } catch { bad = error.localizedDescription; l = [] }; busy = false } }; if busy { ProgressView() } } footer: { Text("Можно архив всего проекта.") }
        if let bad { Section { Verdict(ok: false, title: "Не получилось", text: bad) } }
        if !l.isEmpty { let n = l.filter { !$0.bad.isEmpty }.count; Section { Verdict(ok: n == 0, title: n == 0 ? "Всё на месте" : "С ошибками: \(n)", text: "Всего наборов: \(l.count)."); ForEach(l) { s in HStack(spacing: 14) { ZStack { RoundedRectangle(cornerRadius: 9).fill(s.color ?? Color(.tertiarySystemFill)); if let p = s.pic { Image(uiImage: p).resizable().scaledToFit().padding(3) } }.frame(width: 44, height: 44); VStack(alignment: .leading) { Text(s.name); Text(s.bad.isEmpty ? ["imageset": "Картинка", "appiconset": "Иконка приложения", "colorset": "Цвет"][s.kind] ?? "" : s.bad.joined(separator: ". ")).font(.subheadline).foregroundStyle(s.bad.isEmpty ? Color(.secondaryLabel) : .orange) } } } } }
    } }
    nonisolated static func scan(_ u: URL) throws -> [Set_] { let z = try ZipBox(u); var out: [Set_] = []
        for c in z.items where c.name.has(#"\.(imageset|appiconset|colorset)/Contents\.json$"#) && !c.name.hasPrefix("__MACOSX") {
            let dir = String(c.name.dropLast(13)), kind = dir.first(#"\.(\w+)/$"#)?[1] ?? "", j = (try? JSONSerialization.jsonObject(with: z.read(c))) as? Dict ?? [:], im = j["images"] as? [Dict] ?? []; var bad: [String] = [], pic: UIImage?, color: Color?
            for i in im { guard let f = i["filename"] as? String else { if kind == "imageset", i["scale"] as? String != "1x" { bad.append("Нет картинки \(i["scale"] as? String ?? "")") }; continue }; guard let e = z.find(dir + f) else { bad.append("Файл \(f) указан, но его нет"); continue }; if pic == nil, e.size < 8_000_000, f.has(#"(?i)\.(png|jpe?g|heic)$"#) { pic = (try? z.read(e)).flatMap { UIImage(data: $0)?.preparingThumbnail(of: CGSize(width: 132, height: 132)) } } }
            if kind == "appiconset", !im.contains(where: { $0["filename"] != nil }) { bad.append("Иконка не добавлена") }
            if let k = ((j["colors"] as? [Dict])?.first?["color"] as? Dict)?["components"] as? [String: String] { func n(_ s: String?) -> Double { guard let s else { return 0 }; return s.lowercased().hasPrefix("0x") ? Double(Int(s.dropFirst(2), radix: 16) ?? 0) / 255 : s.contains(".") ? Double(s) ?? 0 : (Double(s) ?? 0) / 255 }; color = Color(red: n(k["red"] ?? k["white"]), green: n(k["green"] ?? k["white"]), blue: n(k["blue"] ?? k["white"]), opacity: Double(k["alpha"] ?? "1") ?? 1) }
            out.append(Set_(id: out.count, name: (dir.split(separator: "/").last.map(String.init) ?? "").swap(#"\.\w+$"#, ""), kind: kind, pic: pic, color: color, bad: bad)) }
        guard !out.isEmpty else { throw Oops(text: "В архиве нет каталога .xcassets.", code: 0) }; return out.sorted { $0.bad.count > $1.bad.count } }
}

// MARK: проверка IPA
struct IPAPicker: View { let done: (Report, URL) -> Void; @State private var busy = false; @State private var bad: String?
    var body: some View { Section { FileRow(title: "Выбрать IPA", icon: "shippingbox.fill", types: [.ipa, .data]) { u in busy = true; bad = nil; Task { do { let f = try await Files.copy(u[0]), r = try await Task.detached(priority: .userInitiated) { try Report(f) }.value; done(r, f); Buzz.good() } catch { bad = error.localizedDescription; Buzz.bad() }; busy = false } }.disabled(busy); if busy { HStack(spacing: 12) { ProgressView(); Text("Смотрим, что внутри") } }; if let bad { Verdict(ok: false, title: "Не получилось", text: bad) } } footer: { Text("Файл разбирается на iPhone и никуда не отправляется.") }
        #if DEBUG
        .task { if Demo.on, let r = try? Report(URL(fileURLWithPath: "/tmp/self.ipa"), name: "CoderVerifure.ipa") { done(r, URL(fileURLWithPath: "/tmp/self.ipa")) } }
        #endif
    }
}
struct IPACheck: View {
    private struct Past: Codable, Identifiable { let name, bundle, version: String; let fails: Int; let at: Date; var id: Date { at } }
    @EnvironmentObject private var store: Store; @State private var r: Report?; @State private var file: URL?; @State private var past: [Past] = []
    var body: some View { ToolForm(intro: r == nil) {
        if let r { result(r); Section { Button { self.r = nil } label: { Label("Проверить другой файл", systemImage: "arrow.counterclockwise") } } }
        else { IPAPicker { x, f in withAnimation { r = x; file = f }; keep([Past(name: x.name, bundle: x.bundle, version: x.version, fails: x.count(.fail), at: .now)] + past) }
            if !past.isEmpty { Section { ForEach(past) { p in HStack { VStack(alignment: .leading) { Text("\(p.name) \(p.version)"); Text("\(p.bundle), \(p.at.ago)").font(.subheadline).foregroundStyle(Color(.secondaryLabel)).lineLimit(1) }; Spacer(); Text(p.fails == 0 ? "Без ошибок" : "Ошибок: \(p.fails)").font(.subheadline).foregroundStyle(p.fails == 0 ? Color.green : .red) } }; Button("Очистить", role: .destructive) { withAnimation { keep([]) } } } header: { Head("Раньше проверяли") } } }
    }.onAppear { past = UserDefaults.standard.data(forKey: "ipa-past").flatMap { try? JSONDecoder().decode([Past].self, from: $0) } ?? [] } }
    private func keep(_ l: [Past]) { past = Array(l.prefix(15)); UserDefaults.standard.set(try? JSONEncoder().encode(past), forKey: "ipa-past") }
    @ViewBuilder private func result(_ r: Report) -> some View { let f = r.count(.fail), w = r.count(.warn), tint: Color = f > 0 ? .red : w > 0 ? .orange : .green
        Section { HStack(spacing: 16) {
            Group { if let d = r.icon, let i = UIImage(data: d) { Image(uiImage: i).resizable() } else { Image(systemName: "app.dashed").resizable().scaledToFit().padding(14).foregroundStyle(.secondary) } }.frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 14.5, style: .continuous)).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) { Text(r.name).font(.title3.bold()); Text("\(r.version) (\(r.build)) · \(r.size.bytes)").font(.subheadline).foregroundStyle(Color(.secondaryLabel)) }; Spacer(minLength: 0)
            ZStack { Circle().stroke(tint.opacity(0.18), lineWidth: 6); Circle().trim(from: 0, to: Double(r.score) / 100).stroke(tint, style: StrokeStyle(lineWidth: 6, lineCap: .round)).rotationEffect(.degrees(-90)); Text("\(r.score)").font(.headline.monospacedDigit()) }.frame(width: 54, height: 54).accessibilityLabel("Пройдено \(r.score) процентов проверок") }.padding(.vertical, 6)
            HStack { count("Ошибок", f, .red); Divider(); count("Советов", w, .orange); Divider(); count("В порядке", r.count(.pass), .green) }.padding(.vertical, 4)
            if let file { Button { Task { if await Engine.shared.install(file) { store.work = .install(nil) } } } label: { Label("Установить на этот iPhone", systemImage: "square.and.arrow.down") } }
        } footer: { Text("Одобрение App Store проверка не гарантирует: Apple смотрит и само приложение.") }
        ForEach(Check.Group.allCases, id: \.self) { g in let l = r.checks.filter { $0.group == g }; if !l.isEmpty { Section { ForEach(l) { CheckRow(c: $0) } } header: { Head(g.rawValue) } } }
        Section { LabeledContent("Bundle ID", value: r.bundle); LabeledContent("Самая старая iOS", value: r.minOS); LabeledContent("Архитектуры", value: r.slices.map(\.arch).joined(separator: ", ")); LabeledContent("Библиотеки", value: r.frameworks.isEmpty ? "Нет" : r.frameworks.joined(separator: ", ")); LabeledContent("Расширения", value: r.extensions.isEmpty ? "Нет" : r.extensions.joined(separator: ", "))
            if let p = r.profile { LabeledContent("Профиль", value: p.kind); if !p.team.isEmpty { LabeledContent("Команда", value: p.team) }; if p.devices > 0 { LabeledContent("Устройств", value: "\(p.devices)") } }
        } header: { Head("Сведения") }
        Section { NavigationLink { TextPage(title: "Info.plist", text: Plist.show(r.info)) } label: { Label("Info.plist", systemImage: "list.bullet.rectangle") }
            if let e = r.main?.entitlements { NavigationLink { TextPage(title: "Права", text: Plist.show(e)) } label: { Label("Права в подписи", systemImage: "key") } }
            if let p = r.privacy { NavigationLink { TextPage(title: "Приватность", text: Plist.show(p)) } label: { Label("Манифест приватности", systemImage: "hand.raised") } }
            NavigationLink { FilesPage(r: r) } label: { Label("Файлы внутри", systemImage: "folder").badge(r.box.items.count) }
            NavigationLink { ToolForm { Weight(r: r) }.navigationTitle("Размер").navigationBarTitleDisplayMode(.inline) } label: { Label("Что занимает место", systemImage: "chart.pie") } } header: { Head("Заглянуть внутрь") }
    }
    private func count(_ t: String, _ n: Int, _ c: Color) -> some View { VStack(spacing: 2) { Text("\(n)").font(.title2.bold().monospacedDigit()).foregroundStyle(n == 0 ? Color(.secondaryLabel) : c); Text(t).font(.caption).foregroundStyle(Color(.secondaryLabel)) }.frame(maxWidth: .infinity).accessibilityElement(children: .combine) }
}
struct TextPage: View { let title, text: String; var body: some View { ScrollView([.vertical, .horizontal]) { Text(text.count > 60_000 ? String(text.prefix(60_000)) + "\n…" : text).font(.footnote.monospaced()).textSelection(.enabled).padding() }.background(Color.ground).navigationTitle(title).navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .primaryAction) { ShareLink(item: text) } } } }
struct FilesPage: View { let r: Report; @State private var find = ""
    var body: some View { let l = r.box.items.filter { find.isEmpty || $0.name.localizedCaseInsensitiveContains(find) }
        List { Section { ForEach(l.prefix(400)) { i in NavigationLink { Inside(box: r.box, i: i) } label: { HStack { Text(i.name.replacingOccurrences(of: r.app, with: "")).font(.subheadline); Spacer(); Text(i.size.bytes).font(.footnote).foregroundStyle(Color(.secondaryLabel)) } } } } footer: { if l.count > 400 { Text("Показаны первые 400 из \(l.count). Уточните поиск.") } } }.searchable(text: $find, prompt: "Найти файл").navigationTitle("Файлы внутри").navigationBarTitleDisplayMode(.inline) }
    private struct Inside: View { let box: ZipBox, i: ZipBox.Item; @State private var text: String?; @State private var pic: UIImage?; @State private var bad: String?; @State private var url: URL?
        var body: some View { Group { if let text { TextPage(title: name, text: text) } else if let pic { Image(uiImage: pic).resizable().scaledToFit().padding(24).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.ground) } else if let bad { Empty_(icon: "doc", title: name, text: bad) } else { ProgressView() } }.navigationTitle(name).navigationBarTitleDisplayMode(.inline).task { load() } }
        private var name: String { i.name.components(separatedBy: "/").last ?? i.name }
        private func load() { do { guard i.size < 5_000_000 else { throw Oops(text: "Файл больше 5 МБ, просмотр отключён.", code: 0) }; let d = try box.read(i), n = i.name.lowercased()
            if n.has(#"\.(png|jpe?g|gif|webp|heic)$"#), let p = UIImage(data: d) { pic = p; return }; if n.has(#"\.(plist|xcprivacy|strings|stringsdict|loctable)$"#), let p = try? Plist.read(d) { text = Plist.show(p); return }
            if d.prefix(4000).contains(0) { throw Oops(text: "Двоичный файл, \(i.size.bytes). Показать нечего.", code: 0) }; text = String(decoding: d.prefix(200_000), as: UTF8.self) } catch { bad = error.localizedDescription } } }
}
struct Weight: View { let r: Report
    var body: some View { let g = r.weight, top = max(1, g.first?.1 ?? 1), full = r.box.items.reduce(0) { $0 + $1.size }
        Section { ForEach(g, id: \.0) { x in VStack(spacing: 8) { HStack { Text(x.0); Spacer(); Text(x.1.bytes).monospacedDigit().foregroundStyle(Color(.secondaryLabel)) }; GeometryReader { p in Capsule().fill(Color(.tertiarySystemFill)).overlay(alignment: .leading) { Capsule().fill(Color.tone).frame(width: max(6, p.size.width * CGFloat(x.1) / CGFloat(top))) } }.frame(height: 7) }.padding(.vertical, 5).accessibilityElement(children: .combine) } } header: { Head("Что занимает место") } footer: { Text("IPA весит \(r.size.bytes), после распаковки \(full.bytes).") }
        Section { ForEach(r.box.items.sorted { $0.packed > $1.packed }.prefix(12)) { i in HStack { Text(i.name.replacingOccurrences(of: r.app, with: "")).font(.subheadline); Spacer(); Text(i.packed.bytes).font(.subheadline).foregroundStyle(Color(.secondaryLabel)) } } } header: { Head("Самые большие файлы") } }
}
struct SizeTool: View { @State private var r: Report?; var body: some View { ToolForm(intro: r == nil) { IPAPicker { x, _ in withAnimation { r = x } }; if let r { Weight(r: r) } } } }

// MARK: снимки для App Store
struct ShotStudio: View {
    struct Shot: Identifiable { let id = UUID(); let pic: UIImage; var title = "" }
    struct Look_: Equatable { var size = 0, bg = Color(red: 0.05, green: 0.05, blue: 0.06), ink = Color.white, frame = true, pad = 8.0, font = 78.0, top = true }
    nonisolated static let sizes: [(String, Int, Int)] = [("iPhone 6,9″", 1320, 2868), ("iPhone 6,5″", 1284, 2778), ("iPhone 6,3″", 1206, 2622), ("iPad 13″", 2064, 2752)]
    private static let backs: [(Color, Bool)] = [(Color(red: 0.05, green: 0.05, blue: 0.06), true), (Color(red: 0.96, green: 0.96, blue: 0.97), false), (Color(red: 0.04, green: 0.48, blue: 1), true), (Color(red: 0.12, green: 0.23, blue: 0.3), true), (Color(red: 0.92, green: 0.81, blue: 0.66), false), (Color(red: 0.78, green: 0.28, blue: 0.18), true)]
    @EnvironmentObject private var store: Store; @State private var l: [Shot] = []; @State private var at: UUID?; @State private var k = Look_(); @State private var view: UIImage?; @State private var busy = false; @State private var out: [URL] = []; @State private var bad: String?
    private var i: Int? { l.firstIndex { $0.id == at } }
    var body: some View { ToolForm(intro: l.isEmpty) {
        if let i {
            Section { VStack(spacing: 14) { Group { if let view { Image(uiImage: view).resizable().scaledToFit() } else { ProgressView() } }.frame(height: 400).frame(maxWidth: .infinity).accessibilityLabel("Готовый снимок")
                ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 10) { ForEach(l) { s in Button { at = s.id } label: { Image(uiImage: s.pic).resizable().scaledToFill().frame(width: 44, height: 92).clipShape(RoundedRectangle(cornerRadius: 9, style: .continuous)).overlay(RoundedRectangle(cornerRadius: 9, style: .continuous).strokeBorder(s.id == at ? Color.tone : Color(.separator), lineWidth: s.id == at ? 3 : 1)) }.buttonStyle(.plain).accessibilityLabel("Снимок \((l.firstIndex { $0.id == s.id } ?? 0) + 1)") } }.padding(2) } }.padding(.vertical, 8) }
            Section { TextField("Например: Учите арабский каждый день", text: $l[i].title, axis: .vertical).lineLimit(1...3); if !l[i].title.isEmpty { Picker("Где текст", selection: $k.top) { Text("Сверху").tag(true); Text("Снизу").tag(false) }.pickerStyle(.segmented); LabeledContent("Размер текста") { Slider(value: $k.font, in: 45...130) } } } header: { Head("Заголовок") }
            Section { HStack { ForEach(Self.backs.indices, id: \.self) { n in let c = Self.backs[n]; Button { k.bg = c.0; k.ink = c.1 ? .white : Color(red: 0.07, green: 0.07, blue: 0.08) } label: { Circle().fill(c.0).frame(width: 34, height: 34).overlay(Circle().strokeBorder(k.bg == c.0 ? Color.tone : Color(.separator), lineWidth: k.bg == c.0 ? 3 : 1)) }.buttonStyle(.plain).accessibilityLabel("Фон \(n + 1)"); Spacer(minLength: 4) }; ColorPicker("Свой фон", selection: $k.bg, supportsOpacity: false).labelsHidden() }
                ColorPicker("Цвет текста", selection: $k.ink, supportsOpacity: false); Toggle("Рамка iPhone", isOn: $k.frame); LabeledContent("Отступ") { Slider(value: $k.pad, in: 0...20) }; Picker("Размер", selection: $k.size) { ForEach(Self.sizes.indices, id: \.self) { Text(Self.sizes[$0].0).tag($0) } } } header: { Head("Вид") } footer: { Text("\(Self.sizes[k.size].1)×\(Self.sizes[k.size].2) пикселей: такой размер App Store и просит.") }
            Section { Button { save(l) } label: { HStack { Label("Сохранить все (\(l.count))", systemImage: "square.and.arrow.up"); if busy { Spacer(); ProgressView() } } }; if l.count > 1 { Button { save([l[i]]) } label: { Label("Сохранить этот", systemImage: "photo") } }; Button(role: .destructive) { withAnimation { let n = i; l.remove(at: n); at = l.isEmpty ? nil : l[min(n, l.count - 1)].id } } label: { Label("Убрать этот", systemImage: "trash") }; if let bad { Text(bad).foregroundStyle(.red) } }.disabled(busy)
        }
        Section { ImageRows(many: true) { add($0.map(\.1)) } } header: { Head(l.isEmpty ? "Выберите снимки экрана" : "Добавить ещё") } footer: { if l.isEmpty { Text("Добавим рамку iPhone, фон и заголовок.") } }
        let ready = store.builds.filter { $0.status == .success && $0.sim?.fast != true }.prefix(5); if l.isEmpty, !ready.isEmpty { Section { ForEach(ready) { b in Button { pull(b) } label: { HStack { Text(b.name).foregroundStyle(Color.primary); Spacer(); Text(Date(ms: b.created).ago).foregroundStyle(Color(.secondaryLabel)) } } }; if busy { ProgressView() }; if let bad { Text(bad).foregroundStyle(.red) } } header: { Head("Взять из сборки") } }
    }.task(id: Key(k: k, id: at, title: i.map { l[$0].title } ?? "")) { try? await Task.sleep(for: .milliseconds(60)); guard !Task.isCancelled, let i else { return }; let s = l[i], k = self.k; let v = await Task.detached(priority: .userInitiated) { Self.render(s.pic, s.title, k, scale: 0.34).map { UIImage(cgImage: $0) } }.value; if !Task.isCancelled { view = v } }
        .sheet(isPresented: Binding(get: { !out.isEmpty }, set: { if !$0 { out = [] } })) { ShareSheet(urls: out).presentationDetents([.medium, .large]) }
        #if DEBUG
        .onAppear { if l.isEmpty, ProcessInfo.processInfo.environment["CV_PUSH"] == "tool:shots:demo" { add([UIImage(cgImage: Draw.image(1206, 2622) { c in UIColor.systemTeal.setFill(); c.fill(CGRect(x: 0, y: 0, width: 1206, height: 2622)); UIColor.white.setFill(); c.fill(CGRect(x: 90, y: 400, width: 1026, height: 700)) }!)]); l[0].title = "Учите арабский каждый день" } }
        #endif
    }
    private struct Key: Equatable { let k: Look_, id: UUID?, title: String }
    private func add(_ p: [UIImage]) { let n = p.map { Shot(pic: $0) }; withAnimation { l += n; if at == nil { at = n.first?.id } } }
    private func pull(_ b: Build) { busy = true; bad = nil; Task { do { let p = Shots.images(try Zip.read(await API.data("/builds/\(b.id)/preview"))); if p.isEmpty { bad = "В этой сборке нет снимков." } else { add(p) } } catch { bad = error.localizedDescription }; busy = false } }
    private func save(_ s: [Shot]) { busy = true; bad = nil; let k = self.k; Task { do { out = try await Task.detached(priority: .userInitiated) { try s.enumerated().map { n, x in try autoreleasepool { try Files.put(String(format: "%02d.png", n + 1), Draw.png(Self.render(x.pic, x.title, k, scale: 1))) } } }.value; Buzz.good() } catch { bad = error.localizedDescription; Buzz.bad() }; busy = false } }
    nonisolated static func render(_ p: UIImage, _ title: String, _ k: Look_, scale: CGFloat) -> CGImage? {
        let W = (CGFloat(sizes[k.size].1) * scale).rounded(), H = (CGFloat(sizes[k.size].2) * scale).rounded(), pad = W * k.pad / 100, edge = max(pad, H * 0.045)
        return Draw.image(Int(W), Int(H)) { c in
            UIColor(k.bg).setFill(); c.fill(CGRect(x: 0, y: 0, width: W, height: H)); var y0 = pad, y1 = H - pad; let t = title.trimmed
            if !t.isEmpty { let ps = NSMutableParagraphStyle(); ps.alignment = .center; ps.lineHeightMultiple = 0.96; let s = NSAttributedString(string: t, attributes: [.font: UIFont.systemFont(ofSize: W * k.font / 1000, weight: .bold), .foregroundColor: UIColor(k.ink), .paragraphStyle: ps]), w = W * 0.86, h = s.boundingRect(with: CGSize(width: w, height: H * 0.4), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil).height.rounded(.up)
                s.draw(with: CGRect(x: (W - w) / 2, y: k.top ? edge : H - edge - h, width: w, height: h), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil); if k.top { y0 = edge + h + W * 0.07 } else { y1 = H - edge - h - W * 0.07 } }
            let real = p.size.width / p.size.height, body = k.frame && real < 0.62 ? UIImage(named: "Frame") : nil, ar = body != nil ? 536.0 / 1102.0 : real; var h = max(10, y1 - y0), w = h * ar; if w > W - pad * 2 { w = W - pad * 2; h = w / ar }
            let x = (W - w) / 2, y = y0 + (y1 - y0 - h) / 2; c.saveGState()
            if let body { let q = w / 536, r = CGRect(x: x + 23 * q, y: y + 19 * q, width: 490 * q, height: 1064 * q); UIBezierPath(roundedRect: r, cornerRadius: 67 * q).addClip(); UIColor.black.setFill(); c.fill(r); let z = max(r.width / p.size.width, r.height / p.size.height), iw = p.size.width * z, ih = p.size.height * z; p.draw(in: CGRect(x: r.midX - iw / 2, y: r.midY - ih / 2, width: iw, height: ih)); c.restoreGState(); body.draw(in: CGRect(x: x, y: y, width: w, height: h)) }
            else { let r = CGRect(x: x, y: y, width: w, height: h); if k.pad > 0 { UIBezierPath(roundedRect: r, cornerRadius: w * 0.05).addClip() }; p.draw(in: r); c.restoreGState() }
        }
    }
}
