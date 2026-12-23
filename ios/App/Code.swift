import SwiftUI
import UIKit
import UniformTypeIdentifiers

struct CodeView: View {
    let project: String; let open: String?; let line: Int?
    @Environment(Store.self) private var store; @State private var list: CodeList?; @State private var find = ""; @State private var make = false; @State private var path = ""; @State private var saving = false; @State private var file: Pick?; @State private var zip = false; @State private var drop: CodeFile?; @State private var started = false; @State private var wipe = false
    struct Pick: Identifiable, Hashable { let path: String; let line: Int?; var id: String { path } }
    var mine: [String: Edit] { store.drafts[project] ?? [:] }
    var paths: [String] { let had = Set(list?.files.map(\.path) ?? []); return ((list?.files.map(\.path) ?? []) + mine.keys.filter { !had.contains($0) }).filter { mine[$0]?.text != nil || mine[$0] == nil }.sorted { $0.localizedStandardCompare($1) == .orderedAscending } }
    var body: some View {
        List {
            if find.isEmpty { Branch(all: paths, dir: "", marked: Set(mine.keys), pick: { file = Pick(path: $0, line: nil) }, remove: { p in drop = list?.files.first { $0.path == p } ?? CodeFile(path: p, sha: "", size: 0, text: true) }) }
            else { ForEach(paths.filter { $0.localizedCaseInsensitiveContains(find) }, id: \.self) { p in Button { file = Pick(path: p, line: nil) } label: { VStack(alignment: .leading) { Text(p.split(separator: "/").last ?? "").foregroundStyle(Color.primary); Text(p).font(.caption).foregroundStyle(.secondary) } } }.listRowBackground(Color.card) }
            if list?.cut == true { Text("Показаны не все файлы: репозиторий очень большой.").font(.footnote).foregroundStyle(.secondary).listRowBackground(Color.clear) }
        }
        .overlay { if list == nil { ProgressView().controlSize(.large) } else if paths.isEmpty { Empty_(icon: "doc", title: "Файлов нет", text: "Загрузите ZIP или создайте первый файл.") } }
        .ground().navigationTitle("Код").navigationBarTitleDisplayMode(.inline).searchable(text: $find, prompt: "Найти файл").refreshable { await load() }
        .toolbar { ToolbarItem(placement: .primaryAction) { Menu { Button { path = ""; make = true } label: { Label("Новый файл", systemImage: "doc.badge.plus") }; Button { zip = true } label: { Label("Загрузить ZIP", systemImage: "doc.zipper") }; if !mine.isEmpty { Button(role: .destructive) { wipe = true } label: { Label("Отменить правки", systemImage: "arrow.uturn.backward") } } } label: { Label("Добавить", systemImage: "plus") } } }
        .safeAreaInset(edge: .bottom) { if !mine.isEmpty { Glasses { HStack(spacing: 10) { Button { save(build: true) } label: { Label("Сохранить и собрать", systemImage: "play.fill").frame(maxWidth: .infinity) }.mainButton(); Button { save(build: false) } label: { Label("\(mine.count)", systemImage: "square.and.arrow.down") }.softButton().accessibilityLabel("Сохранить файлов: \(mine.count)") } }.disabled(saving).padding(.horizontal, 18).padding(.bottom, 8) } }
        .navigationDestination(item: $file) { f in EditorView(project: project, path: f.path, line: f.line, file: list?.files.first { $0.path == f.path }) }
        .alert("Новый файл", isPresented: $make) { TextField("App/SettingsView.swift", text: $path).textInputAutocapitalization(.never).autocorrectionDisabled(); Button("Создать") { create() }; Button("Отмена", role: .cancel) {} } message: { Text("Напишите путь. Папки создадутся сами.") }
        .confirmationDialog("Удалить файл?", isPresented: Binding(get: { drop != nil }, set: { if !$0 { drop = nil } }), titleVisibility: .visible, presenting: drop) { f in Button("Удалить", role: .destructive) { store.draft(project, f.sha.isEmpty ? nil : Edit(path: f.path, text: nil, was: f.sha), path: f.path) } } message: { Text("\($0.path)\nФайл исчезнет, когда вы сохраните правки. Вернуть его можно в «Версиях».") }
        .confirmationDialog("Отменить все правки?", isPresented: $wipe, titleVisibility: .visible) { Button("Отменить правки", role: .destructive) { for k in mine.keys { store.draft(project, nil, path: k) } } } message: { Text("Несохранённый код пропадёт.") }
        .fileImporter(isPresented: $zip, allowedContentTypes: [.zip]) { r in if case .success(let u) = r { saving = true; Task { do { let d = try ZipFile.load(u), x: Imported = try await API.upload("/app/zip?project=\(project)&name=\(API.query(u.lastPathComponent))", d); await load(); store.note = x.secrets.isEmpty ? "Загружено файлов: \(x.count)" : "Загружено: \(x.count). Файлы с ключами пропущены" } catch { store.fail(error) }; saving = false } } }
        .task { if list == nil { await load() }; if !started { started = true; if let open { file = Pick(path: open, line: line) } } }
    }
    private func load() async { do { list = try await API.get("/code/files?project=\(project)") } catch { store.fail(error); list = list ?? CodeList(branch: "", head: nil, cut: false, files: []) } }
    private func create() { let p = path.trimmingCharacters(in: .whitespaces); guard !p.isEmpty, !p.hasPrefix("/"), p.split(separator: "/", omittingEmptySubsequences: false).allSatisfy({ !$0.isEmpty && $0 != ".." && $0 != "." }), p.split(separator: "/").last!.contains(".") else { store.problem = "Напишите путь с расширением, например App/SettingsView.swift"; return }; guard !paths.contains(p) else { store.problem = "Такой файл уже есть."; return }
        let n = String(p.split(separator: "/").last!.split(separator: ".").first ?? "View").filter { $0.isLetter || $0.isNumber }
        store.draft(project, Edit(path: p, text: p.hasSuffix(".swift") ? "import SwiftUI\n\nstruct \(n.isEmpty ? "NewView" : n): View {\n    var body: some View {\n        Text(\"\(n)\")\n    }\n}\n" : "", was: list?.files.first { $0.path == p }?.sha), path: p); file = Pick(path: p, line: nil) }
    private func save(build: Bool) { saving = true; Task { do { list = try await store.saveDrafts(project); store.note = "Сохранено на GitHub"; if build, let p = store.project(project), let id = await store.start(p) { store.path.append(.build(id)) } } catch { store.fail(error) }; saving = false } }
}
struct Branch: View {
    let all: [String]; let dir: String; let marked: Set<String>; let pick: (String) -> Void; let remove: (String) -> Void
    var body: some View {
        let inside = all.filter { $0.hasPrefix(dir) }.map { String($0.dropFirst(dir.count)) }
        let dirs = Array(Set(inside.filter { $0.contains("/") }.map { String($0.split(separator: "/")[0]) })).sorted { $0.localizedStandardCompare($1) == .orderedAscending }, files = inside.filter { !$0.contains("/") }
        ForEach(dirs, id: \.self) { d in Folder(name: d, start: dir.isEmpty && !d.hasPrefix(".") && dirs.count < 5) { Branch(all: all, dir: dir + d + "/", marked: marked, pick: pick, remove: remove) } }
        ForEach(files, id: \.self) { f in Button { pick(dir + f) } label: { HStack(spacing: 12) { Image(systemName: icon(f)).foregroundStyle(f.hasSuffix(".swift") ? Color.gold : .secondary).frame(width: 24); Text(f).foregroundStyle(Color.primary); Spacer(); if marked.contains(dir + f) { Circle().fill(.gold).frame(width: 8).accessibilityLabel("Изменён") } } }.swipeActions { Button(role: .destructive) { remove(dir + f) } label: { Label("Удалить", systemImage: "trash") } } }.listRowBackground(Color.card)
    }
    private func icon(_ f: String) -> String { f.hasSuffix(".swift") ? "swift" : f.range(of: #"\.(png|jpe?g|webp|svg|heic)$"#, options: [.regularExpression, .caseInsensitive]) != nil ? "photo" : f.range(of: #"\.(ya?ml|json|plist)$"#, options: .regularExpression) != nil ? "gearshape" : "doc.text" }
}
struct Folder<C: View>: View { let name: String; @State var open: Bool; @ViewBuilder let content: () -> C
    init(name: String, start: Bool, @ViewBuilder content: @escaping () -> C) { self.name = name; _open = State(initialValue: start); self.content = content }
    var body: some View { DisclosureGroup(isExpanded: $open) { if open { content() } } label: { Label(name, systemImage: "folder.fill") }.listRowBackground(Color.card) } }

struct EditorView: View {
    let project: String; let path: String; let line: Int?; let file: CodeFile?
    @Environment(Store.self) private var store; @State private var text: String?; @State private var orig = ""; @State private var pen = Pen()
    var body: some View {
        Group { if let t = text { CodeText(text: Binding(get: { text ?? t }, set: { change($0) }), swift: path.hasSuffix(".swift"), line: line, pen: pen).ignoresSafeArea(.container, edges: .bottom) } else if file?.text == false, store.drafts[project]?[path] == nil { Empty_(icon: "photo", title: "Это не текст", text: "\(file?.size.bytes ?? ""). Картинки и другие файлы меняйте через ZIP или GitHub.") } else { ProgressView().controlSize(.large).frame(maxWidth: .infinity, maxHeight: .infinity) } }
            .background(Color.ground).navigationTitle(path.split(separator: "/").last.map(String.init) ?? path).navigationBarTitleDisplayMode(.inline).toolbar(.hidden, for: .tabBar)
            .toolbar { ToolbarItemGroup(placement: .primaryAction) { Button { pen.view?.undoManager?.undo() } label: { Label("Отменить", systemImage: "arrow.uturn.backward") }; Menu { CopyButton(text: text ?? ""); ShareLink(item: text ?? ""); Button { pen.view?.findInteraction?.presentFindNavigator(showingReplace: true) } label: { Label("Найти и заменить", systemImage: "magnifyingglass") }; if store.drafts[project]?[path] != nil, file != nil { Button(role: .destructive) { store.draft(project, nil, path: path); text = nil; Task { await load() } } label: { Label("Вернуть как на GitHub", systemImage: "arrow.counterclockwise") } } } label: { Label("Ещё", systemImage: "ellipsis") } } }
            .task { await load() }
    }
    private func load() async {
        if let d = store.drafts[project]?[path], let t = d.text { text = t; if let f = file, f.text { struct T: Decodable { let text: String }; if let o: T = try? await API.get("/code/file?project=\(project)&sha=\(f.sha)") { orig = o.text } }; return }
        guard let f = file, f.text else { if file == nil { text = "" }; return }
        do { struct T: Decodable { let text: String }; let t: T = try await API.get("/code/file?project=\(project)&sha=\(f.sha)"); orig = t.text; text = t.text } catch { store.fail(error) }
    }
    private func change(_ t: String) { text = t; let old = store.drafts[project]?[path]; store.draft(project, file != nil && t == orig ? nil : Edit(path: path, text: t, was: old?.was ?? file?.sha), path: path) }
}
final class Pen { weak var view: UITextView? }
/// Редактор на TextKit 2: подсветка Swift, номер строки из ошибки, клавиши со скобками над клавиатурой
struct CodeText: UIViewRepresentable {
    @Binding var text: String; let swift: Bool; let line: Int?; let pen: Pen
    func makeCoordinator() -> Hand { Hand(self) }
    func makeUIView(context: Context) -> UITextView {
        let v = UITextView(); v.delegate = context.coordinator; v.backgroundColor = .clear; v.textColor = .label; v.font = Self.font; v.autocorrectionType = .no; v.autocapitalizationType = .none; v.smartQuotesType = .no; v.smartDashesType = .no; v.smartInsertDeleteType = .no; v.spellCheckingType = .no; v.keyboardAppearance = .dark; v.keyboardDismissMode = .interactive; v.isFindInteractionEnabled = true; v.alwaysBounceVertical = true; v.textContainerInset = .init(top: 14, left: 12, bottom: 90, right: 12); v.accessibilityLabel = "Код"
        v.text = text; v.inputAccessoryView = context.coordinator.keys(v); pen.view = v; context.coordinator.paint(v)
        if let line { DispatchQueue.main.async { context.coordinator.go(v, line) } }; return v
    }
    func updateUIView(_ v: UITextView, context: Context) { context.coordinator.box = self; if v.text != text { v.text = text; context.coordinator.paint(v) } }
    static let font = UIFont.monospacedSystemFont(ofSize: 14, weight: .regular)
    @MainActor final class Hand: NSObject, UITextViewDelegate {
        var box: CodeText; private var job: Task<Void, Never>?
        init(_ b: CodeText) { box = b }
        func textViewDidChange(_ v: UITextView) { box.text = v.text; job?.cancel(); job = Task { try? await Task.sleep(for: .milliseconds(350)); if !Task.isCancelled { paint(v) } } }
        func textView(_ v: UITextView, shouldChangeTextIn r: NSRange, replacementText t: String) -> Bool {
            guard t == "\n" else { return true }; let s = v.text as NSString, l = s.substring(with: s.lineRange(for: NSRange(location: r.location, length: 0))), pad = String(l.prefix { $0 == " " }); let before = r.location > 0 ? s.substring(with: NSRange(location: r.location - 1, length: 1)) : ""
            v.insertText("\n" + pad + (before == "{" ? "    " : "")); return false
        }
        func go(_ v: UITextView, _ n: Int) { let s = v.text as NSString; var i = 1, p = 0; while i < n, p < s.length { p = NSMaxRange(s.lineRange(for: NSRange(location: p, length: 0))); i += 1 }; let r = s.lineRange(for: NSRange(location: min(p, s.length), length: 0)); v.becomeFirstResponder(); v.selectedRange = r; v.scrollRangeToVisible(r) }
        private static let rules: [(NSRegularExpression, UIColor)] = [
            (#"\b(import|struct|class|enum|protocol|extension|func|var|let|if|else|guard|return|for|in|while|switch|case|default|break|continue|init|self|Self|static|private|public|final|override|some|any|throws|try|await|async|do|catch|nil|true|false|where|mutating|weak|defer)\b"#, UIColor(red: 1, green: 0.56, blue: 0.68, alpha: 1)),
            (#"\b[A-Z][A-Za-z0-9_]*\b"#, UIColor(red: 0.6, green: 0.83, blue: 1, alpha: 1)), (#"[@#][A-Za-z]+"#, UIColor(red: 0.922, green: 0.812, blue: 0.655, alpha: 1)), (#"\b\d[\d_.]*\b"#, UIColor(red: 0.85, green: 0.79, blue: 0.49, alpha: 1)),
            (#""(?:[^"\\\n]|\\.)*""#, UIColor(red: 0.6, green: 0.89, blue: 0.65, alpha: 1)), (#"//[^\n]*|/\*[\s\S]*?\*/"#, UIColor(white: 0.55, alpha: 1)),
        ].map { (try! NSRegularExpression(pattern: $0.0), $0.1) }
        func paint(_ v: UITextView) {
            guard v.markedTextRange == nil else { return }; let s = v.textStorage, all = NSRange(location: 0, length: s.length); s.beginEditing(); s.setAttributes([.font: CodeText.font, .foregroundColor: UIColor.label], range: all)
            if box.swift, s.length < 80_000 { let t = s.string; for (r, c) in Self.rules { r.enumerateMatches(in: t, range: all) { m, _, _ in if let m { s.addAttribute(.foregroundColor, value: c, range: m.range) } } } }; s.endEditing(); v.typingAttributes = [.font: CodeText.font, .foregroundColor: UIColor.label]
        }
        func keys(_ v: UITextView) -> UIView {
            let bar = UIInputView(frame: .init(x: 0, y: 0, width: 320, height: 48), inputViewStyle: .keyboard), row = UIStackView(), scroll = UIScrollView(); row.spacing = 6; scroll.showsHorizontalScrollIndicator = false
            for k in ["    ", "{", "}", "(", ")", "\"", ".", ":", "=", "[", "]", "$", "@", "\\", "/", "<", ">", "!", "?", "&", "|", "_"] { let b = UIButton(configuration: .gray(), primaryAction: UIAction(title: k == "    " ? "⇥" : k) { [weak v] _ in v?.insertText(k) }); b.widthAnchor.constraint(greaterThanOrEqualToConstant: 42).isActive = true; row.addArrangedSubview(b) }
            let hide = UIButton(configuration: .plain(), primaryAction: UIAction(image: UIImage(systemName: "keyboard.chevron.compact.down")) { [weak v] _ in v?.resignFirstResponder() }); hide.accessibilityLabel = "Скрыть клавиатуру"; hide.tintColor = UIColor(red: 0.922, green: 0.812, blue: 0.655, alpha: 1)
            for x in [scroll, row, hide] { x.translatesAutoresizingMaskIntoConstraints = false }; bar.addSubview(scroll); scroll.addSubview(row); bar.addSubview(hide)
            NSLayoutConstraint.activate([scroll.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 8), scroll.trailingAnchor.constraint(equalTo: hide.leadingAnchor), scroll.topAnchor.constraint(equalTo: bar.topAnchor, constant: 5), scroll.bottomAnchor.constraint(equalTo: bar.bottomAnchor, constant: -5), hide.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -4), hide.centerYAnchor.constraint(equalTo: bar.centerYAnchor), hide.widthAnchor.constraint(equalToConstant: 48), row.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor), row.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor), row.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor), row.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor), row.heightAnchor.constraint(equalTo: scroll.frameLayoutGuide.heightAnchor)])
            return bar
        }
    }
}
struct AIView: View {
    let project: String; let build: String?
    @Environment(Store.self) private var store; @State private var want = ""; @State private var task: String?; @State private var answer = ""; @State private var plan: Plan?; @State private var busy = false; @FocusState private var focus: Bool
    var body: some View {
        ScrollView { VStack(alignment: .leading, spacing: 18) {
            step(1, "Соберите задачу") { if build != nil { Text("Ошибка последней сборки уже внутри. Ниже можно добавить своё.").foregroundStyle(.secondary) }; TextField("Что изменить? Например: добавь экран настроек с тёмной темой", text: $want, axis: .vertical).lineLimit(3...8).focused($focus).padding(14).background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14, style: .continuous)); Button { focus = false; run { let t: Text_ = try await API.post("/ai/task", ["project": project, "build": build, "want": want]); task = t.text; Buzz.good() } } label: { Text(task == nil ? "Собрать задачу" : "Собрать заново").frame(maxWidth: .infinity) }.mainButton().disabled(build == nil && want.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty) }
            if let task { step(2, "Отправьте её своему ИИ") { Text("Внутри вопрос, ошибки и нужные файлы. Подойдёт ChatGPT, Claude и любой другой.").foregroundStyle(.secondary); Glasses { HStack(spacing: 10) { CopyButton(text: task).softButton(); ShareLink(item: task) { Label("Отправить", systemImage: "square.and.arrow.up") }.softButton() } } } }
            step(task == nil ? 2 : 3, "Вставьте ответ") { PasteButton(payloadType: String.self) { s in Task { @MainActor in answer = s.joined(separator: "\n"); check() } }.tint(.gold).buttonBorderShape(.capsule); if !answer.isEmpty { Text(answer).font(.footnote.monospaced()).lineLimit(6).foregroundStyle(.secondary) } }
            if let plan { VStack(alignment: .leading, spacing: 12) { Text("Что изменится").font(.title3.bold()); ForEach(plan.files, id: \.path) { f in Label { Text(f.path).font(.callout.monospaced()) } icon: { Image(systemName: f.text == nil ? "minus.circle.fill" : f.was == nil ? "plus.circle.fill" : "pencil.circle.fill").foregroundStyle(f.text == nil ? Color.bad : f.was == nil ? .good : .gold) } }; ForEach(plan.warn, id: \.self) { w in Label("\(w.path.split(separator: "/").last ?? ""): \(w.text)", systemImage: "exclamationmark.triangle.fill").font(.callout).foregroundStyle(.bad) }
                Button { save(build: true) } label: { Label("Сохранить и собрать", systemImage: "play.fill").frame(maxWidth: .infinity) }.mainButton(); Button { for f in plan.files { store.draft(project, f, path: f.path) }; store.path.append(.code(project, plan.files.first { $0.text != nil }?.path, nil)) } label: { Text("Сначала посмотреть код").frame(maxWidth: .infinity) }.softButton() }.panel() }
        }.padding(18).frame(maxWidth: 700).frame(maxWidth: .infinity) }.ground().disabled(busy).overlay { if busy { ProgressView().controlSize(.large).padding(28).glass(24) } }.navigationTitle("Написать с ИИ").navigationBarTitleDisplayMode(.inline).scrollDismissesKeyboard(.interactively)
    }
    private func step<C: View>(_ n: Int, _ t: String, @ViewBuilder _ c: () -> C) -> some View { VStack(alignment: .leading, spacing: 14) { HStack(alignment: .firstTextBaseline, spacing: 10) { Text("\(n)").font(.show(32)).foregroundStyle(.gold); Text(t).font(.title3.bold()) }; c() }.panel() }
    private func run(_ f: @escaping () async throws -> Void) { busy = true; Task { do { try await f() } catch { store.fail(error) }; busy = false } }
    private func check() { run { plan = nil; plan = try await API.post("/ai/plan", ["project": project, "answer": answer]) } }
    private func save(build: Bool) { guard let plan else { return }; run { for f in plan.files { store.draft(project, f, path: f.path) }; _ = try await store.saveDrafts(project); store.note = "Сохранено на GitHub"; if let p = store.project(project), let id = await store.start(p) { store.path.append(.build(id)) } } }
}
struct VersionsView: View {
    let project: String; @Environment(Store.self) private var store; @State private var list: [Version]?; @State private var pick: Version?
    var body: some View {
        List { ForEach(list ?? []) { v in Button { if v.id != list?.first?.id { pick = v } } label: { VStack(alignment: .leading, spacing: 4) { Text(v.message).foregroundStyle(Color.primary).lineLimit(3); Text("\(Date(ms: v.at).ago)\(v.id == list?.first?.id ? ", текущая" : "")").font(.subheadline).foregroundStyle(v.id == list?.first?.id ? Color.gold : .secondary) }.padding(.vertical, 4) } }.listRowBackground(Color.card) }
            .overlay { if list == nil { ProgressView().controlSize(.large) } else if list!.isEmpty { Empty_(icon: "clock", title: "Версий нет", text: "Они появятся после первого сохранения.") } }.ground().navigationTitle("Версии").navigationBarTitleDisplayMode(.inline)
            .confirmationDialog("Вернуть эту версию?", isPresented: Binding(get: { pick != nil }, set: { if !$0 { pick = nil } }), titleVisibility: .visible, presenting: pick) { v in Button("Вернуть") { Task { do { let _: CodeList = try await API.post("/code/restore", ["project": project, "sha": v.sha]); store.note = "Версия возвращена"; await load() } catch { store.fail(error) } } } } message: { Text("\($0.message)\nТекущий код останется в списке, к нему можно вернуться.") }.task { await load() }
    }
    private func load() async { do { list = try await API.get("/code/versions?project=\(project)") } catch { list = list ?? []; store.fail(error) } }
}
