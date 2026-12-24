import SwiftUI
import UniformTypeIdentifiers

/// Что сейчас делает установщик. Одно окно на всё: установка, связка, вход, продление
enum Work: Identifiable { case install(Build?), task; var id: String { if case .install(let b) = self { return "i-\(b?.id ?? "file")" }; return "t" } }

struct EngineSheet: View {
    let work: Work
    @EnvironmentObject private var store: Store; @EnvironmentObject private var engine: Engine; @Environment(\.dismiss) private var dismiss; @State private var log = false; @AppStorage("tap-vpn") private var vpn = false
    private var build: Build? { if case .install(let b) = work { return b }; return nil }
    private var install: Bool { if case .install = work { return true }; return false }
    var body: some View {
        let s = engine.state, r = s?.run, t = s?.task, q = s?.question
        let on = install ? r?.running == true : t?.running == true, error = (install ? r?.error : t?.error) ?? "", done = install ? r?.done != nil : (t != nil && t?.running == false && error.isEmpty), status = (install ? r?.status : t?.status) ?? "", part = install ? r?.progress : t?.progress
        NavigationStack {
            ScrollView { VStack(spacing: 22) {
                head(name: install ? (r?.name.isEmpty == false ? r!.name : build?.name ?? "Приложение") : t?.title ?? "Установщик", on: on, part: part, done: done, bad: !error.isEmpty)
                if let e = engine.broken { card { Text("Установщик не запустился").font(.headline); Text(e).font(.footnote).foregroundStyle(Color(.secondaryLabel)) } }
                else if let q { QuestionView(q: q).id(q.id) }
                else if let p = s?.pairing { Pair(code: p.code, status: status) }
                else if on { Text(status.isEmpty ? "Начинаем" : status).font(.headline).multilineTextAlignment(.center).frame(minHeight: 44) }
                if !error.isEmpty, !on { failure(error, install ? r?.guide : nil) }
                if done { success(r, t) }
                if install, let l = r?.steps, on || !error.isEmpty { VStack(spacing: 0) { ForEach(l) { x in HStack(spacing: 14) { mark(x.state); Text(x.title).foregroundStyle(x.state == "pending" ? .secondary : .primary); Spacer() }.padding(.vertical, 11); if x.id != l.last?.id { Divider().padding(.leading, 38) } } }.padding(.horizontal, 16).background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) }
            }.padding(18).frame(maxWidth: 560).frame(maxWidth: .infinity).animation(.smooth, value: q?.id).animation(.smooth, value: status) }
            .background(Color.ground).navigationBarTitleDisplayMode(.inline).navigationTitle(install ? "Установка" : t?.title ?? "")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { if on { Button("Отмена", role: .destructive) { engine.go("cancel") } } }
                ToolbarItem(placement: .confirmationAction) { Button(on ? "Свернуть" : "Готово") { if !on { engine.go("dismiss") }; dismiss() }.fontWeight(.semibold) }
            }
            .sheet(isPresented: $log) { LogView() }.alert("Не получилось", isPresented: Binding(get: { store.problem != nil }, set: { if !$0 { store.problem = nil } })) { Button("Понятно", role: .cancel) {} } message: { Text(store.problem ?? "") }
        }.onAppear { engine.watch(true) }.onDisappear { engine.watch(false) }
            .change(of: done) { _, v in if v { Buzz.good(); store.installed(build, s) } }.change(of: error.isEmpty) { _, v in if !v, !error.contains("отмен"), !error.contains("Отмен") { Buzz.bad() } }
    }
    private func head(name: String, on: Bool, part: Int?, done: Bool, bad: Bool) -> some View {
        VStack(spacing: 14) {
            ZStack {
                Circle().stroke(Color(.tertiarySystemFill), lineWidth: 5).frame(width: 136, height: 136)
                if on { if let part { Circle().trim(from: 0, to: max(0.02, Double(part) / 100)).stroke(.tone, style: .init(lineWidth: 5, lineCap: .round)).rotationEffect(.degrees(-90)).frame(width: 136, height: 136).animation(.linear(duration: 0.3), value: part) } else { Spin().frame(width: 136, height: 136) } }
                else if done || bad { Circle().stroke(done ? Color.green : .red, lineWidth: 5).frame(width: 136, height: 136) }
                if install { AppIcon(id: build?.project ?? "file", name: name, size: 84) } else { Image(systemName: done ? "checkmark" : bad ? "exclamationmark" : "iphone.gen3").font(.system(size: 46, weight: .semibold)).foregroundStyle(done ? Color.green : bad ? .red : .tone) }
            }.accessibilityHidden(true)
            Text(name).font(.title2.bold()).multilineTextAlignment(.center)
        }.padding(.top, 10)
    }
    private func mark(_ s: String) -> some View { Group { switch s { case "done": Image(systemName: "checkmark.circle.fill").foregroundStyle(.green); case "active": ProgressView(); case "waiting": Image(systemName: "hand.tap.fill").foregroundStyle(.orange); case "failed": Image(systemName: "xmark.circle.fill").foregroundStyle(.red); default: Image(systemName: "circle").foregroundStyle(.tertiary) } }.frame(width: 24) }
    private func card<C: View>(@ViewBuilder _ c: () -> C) -> some View { VStack(alignment: .leading, spacing: 12) { c() }.panel() }
    private func failure(_ e: String, _ g: EState.Guide?) -> some View {
        VStack(spacing: 14) {
            card { Text(e).font(.headline); if let g { Text(g.title).font(.subheadline.bold()); ForEach(g.steps.indices, id: \.self) { i in Row(n: i + 1, text: g.steps[i]) } } }
            if g?.title == "Добавьте файл связки" { PairFile() }
            if install { Button { engine.go("install") } label: { Text("Попробовать ещё раз").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton() }
            HStack(spacing: 22) { Button("Журнал") { log = true }; if let build, let u = Loads.shared.have(build) { ShareLink("Файл IPA", item: u) }; Link("Спросить", destination: URL(string: "https://t.me/verifure")!) }.font(.subheadline)
        }
    }
    private func success(_ r: EState.Run?, _ t: EState.Task_?) -> some View {
        VStack(spacing: 14) {
            Text(install ? r?.done?.title ?? "Готово" : t?.result.isEmpty == false ? t!.result : "Готово").font(.headline).multilineTextAlignment(.center)
            if install { Text("Значок уже на экране «Домой». Loopback больше не нужен: можно включить обычный VPN.").foregroundStyle(Color(.secondaryLabel)).multilineTextAlignment(.center) }
            if install, vpn { Button { OneTap.run("Мой VPN") } label: { Label("Вернуть мой VPN", systemImage: "arrow.uturn.backward").frame(maxWidth: .infinity) }.softButton() }
            if let l = r?.done?.notes, install, !l.isEmpty { ForEach(l, id: \.self) { Text($0).font(.footnote).foregroundStyle(Color(.secondaryLabel)).multilineTextAlignment(.center) } }
            if install, r?.done?.trust == true { card { Text("Не открывается?").font(.headline); Row(n: 1, text: "Откройте «Настройки», «Основные», «VPN и управление устройством»."); Row(n: 2, text: "Нажмите на свой Apple ID и «Доверять». Это нужно один раз.") } }
        }
    }
}
struct Row: View { let n: Int, text: String; var body: some View { HStack(alignment: .firstTextBaseline, spacing: 12) { Text("\(n)").font(.subheadline.bold()).foregroundStyle(.white).frame(width: 24, height: 24).background(Color.tone, in: .circle).accessibilityHidden(true); Text(text).frame(maxWidth: .infinity, alignment: .leading) } } }
struct Spin: View { @State private var a = 0.0; var body: some View { Circle().trim(from: 0, to: 0.22).stroke(.tone, style: .init(lineWidth: 5, lineCap: .round)).rotationEffect(.degrees(a)).onAppear { withAnimation(.linear(duration: 1).repeatForever(autoreverses: false)) { a = 360 } } } }

/// Код связки: крупно, потому что его переписывают в «Настройки»
struct Pair: View {
    let code: String?, status: String
    var body: some View { VStack(spacing: 14) {
        if let code { Text(code).font(.system(size: 58, weight: .bold, design: .rounded)).monospacedDigit().tracking(8).textSelection(.enabled) } else { ProgressView().controlSize(.large) }
        Text(status).font(.headline).multilineTextAlignment(.center)
        VStack(alignment: .leading, spacing: 12) { Row(n: 1, text: "Не закрывайте Coder Verifure. Если iOS спросит про локальную сеть, нажмите «Разрешить»."); Row(n: 2, text: "Откройте «Настройки», «Конфиденциальность и безопасность», «Режим разработчика»."); Row(n: 3, text: "Внизу, под «Другие устройства», нажмите Coder Verifure. Имя появляется за несколько секунд."); Row(n: 4, text: "Введите код-пароль iPhone, потом код отсюда. Он придёт и уведомлением.") }.panel()
        Button { UIApplication.shared.open(URL(string: "App-prefs:Privacy")!) { ok in if !ok { UIApplication.shared.open(URL(string: UIApplication.openSettingsURLString)!) } } } label: { Text("Открыть «Настройки»").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton()
    } }
}
/// Вопросы движка: вход, код Apple, выбор, подтверждение, Loopback
struct QuestionView: View {
    let q: EState.Question
    @EnvironmentObject private var engine: Engine; @State private var mail = ""; @State private var pass = ""; @State private var code = ""; @State private var sent = false; @State private var show = false; @FocusState private var focus: Int?
    var body: some View {
        VStack(spacing: 16) {
            if q.kind != "loopback" { VStack(spacing: 6) { Text(q.title).font(.title3.bold()); if !q.message.isEmpty { Text(q.message).foregroundStyle(Color(.secondaryLabel)) } }.multilineTextAlignment(.center) }
            switch q.kind {
            case "signin":
                VStack(spacing: 0) { TextField("Почта Apple ID", text: $mail).textContentType(.username).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().focused($focus, equals: 0).submitLabel(.next).onSubmit { focus = 1 }.padding(16); Divider().padding(.leading, 16); HStack { Group { if show { TextField("Пароль", text: $pass).textInputAutocapitalization(.never).autocorrectionDisabled() } else { SecureField("Пароль", text: $pass) } }.textContentType(.password).focused($focus, equals: 1).submitLabel(.go).onSubmit(signIn); Button { show.toggle() } label: { Image(systemName: show ? "eye.slash.fill" : "eye.fill").foregroundStyle(Color(.secondaryLabel)) }.accessibilityLabel(show ? "Скрыть пароль" : "Показать пароль") }.padding(16) }.background(Color.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                main("Войти", signIn).disabled(mail.isEmpty || pass.isEmpty || sent)
                Label("Пароль уходит с этого iPhone прямо в Apple. Мы его не видим и не храним. Советуем отдельный Apple ID, не основной.", systemImage: "lock.shield.fill").font(.footnote).foregroundStyle(Color(.secondaryLabel))
            case "code":
                TextField("000000", text: $code).keyboardType(.numberPad).textContentType(.oneTimeCode).font(.system(size: 40, weight: .bold, design: .rounded)).monospacedDigit().multilineTextAlignment(.center).focused($focus, equals: 2).padding(14).background(Color.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous)).change(of: code) { _, v in let n = String(v.filter(\.isNumber).prefix(6)); if n != v { code = n }; if n.count == 6, !sent { sent = true; engine.answer(q, n) } }.onAppear { focus = 2 }
                ForEach(q.options) { o in Button(o.text) { engine.answer(q, o.value) } }
            case "choice": ForEach(q.options) { o in Button { engine.answer(q, o.value) } label: { Text(o.text).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading).padding(16).background(Color.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous)) }.buttonStyle(.plain) }
            case "loopback": LoopbackGuide(waiting: q.waiting)
            default:
                if !q.steps.isEmpty { VStack(alignment: .leading, spacing: 12) { ForEach(q.steps.indices, id: \.self) { Row(n: $0 + 1, text: q.steps[$0]) } }.panel() }
                ForEach(q.notes, id: \.self) { Text($0).font(.footnote).foregroundStyle(Color(.secondaryLabel)).multilineTextAlignment(.center) }
                if let w = q.waiting { HStack(spacing: 10) { ProgressView(); Text(w) } } else { main(q.button.isEmpty ? "Понятно" : q.button) { sent = true; engine.answer(q, true) }.disabled(sent); if q.kind == "confirm" { Button("Не надо") { engine.answer(q, false) } } }
            }
        }.onAppear { mail = q.email; if q.kind == "signin" { focus = q.email.isEmpty ? 0 : 1 } }
    }
    private func signIn() { guard !mail.isEmpty, !pass.isEmpty else { return }; sent = true; engine.answer(q, ["email": mail.trimmingCharacters(in: .whitespaces), "password": pass]); pass = "" }
    private func main(_ t: String, _ f: @escaping () -> Void) -> some View { Button(action: f) { Text(t).fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton() }
}
struct LoopbackGuide: View {
    @AppStorage("tap-on") private var tap = false; @AppStorage("loop-set") private var set = false; @State private var again = false
    var waiting: String?; @EnvironmentObject private var engine: Engine; @State private var conf: URL?
    var body: some View {
        VStack(spacing: 16) {
            VStack(spacing: 6) { Text("Включите Loopback").font(.title3.bold()); Text(set && !again ? "Обычный VPN на это время отключится сам." : "Это VPN, который ведёт на этот же iPhone. Через него приложение и ставит программы.").foregroundStyle(Color(.secondaryLabel)) }.multilineTextAlignment(.center)
            if tap { Button { OneTap.run("Loopback") } label: { Label("Включить Loopback", systemImage: "bolt.fill").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton() }
            else if set, !again { VStack(alignment: .leading, spacing: 14) { Row(n: 1, text: "Откройте WireGuard и включите Loopback."); Row(n: 2, text: "Вернитесь сюда. Дальше всё само.") }.panel()
                Button("Loopback пропал из WireGuard") { withAnimation { again = true } }.font(.subheadline) }
            else { VStack(alignment: .leading, spacing: 16) {
                Row(n: 1, text: "Поставьте WireGuard. Он бесплатный."); Link(destination: URL(string: "https://apps.apple.com/app/id1441195209")!) { Text("Открыть App Store").frame(maxWidth: .infinity) }.softButton()
                Row(n: 2, text: "Нажмите кнопку и выберите WireGuard."); Button { Task { if let p: String = try? await engine.ask("wireguard", ["folder": FileManager.default.temporaryDirectory.path]) { conf = URL(fileURLWithPath: p) } } } label: { Text("Добавить Loopback").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton()
                Row(n: 3, text: "Включите Loopback в WireGuard и вернитесь сюда. Дальше всё само.")
            }.panel() }
            if let waiting { HStack(spacing: 10) { ProgressView(); Text(waiting) }.multilineTextAlignment(.center) }
            else if !tap, set { NavigationLink("Включать кнопкой прямо отсюда", value: Route.oneTap).font(.subheadline.weight(.semibold)) }
        }.sheet(item: Binding(get: { conf.map(Doc.init) }, set: { conf = $0?.url })) { ShareSheet(url: $0.url).presentationDetents([.medium, .large]) }
    }
    struct Doc: Identifiable { let url: URL; var id: URL { url } }
}
/// Файл связки с компьютера: нужен только на iOS 16–26
struct PairFile: View {
    @EnvironmentObject private var engine: Engine; @State private var pick = false; @State private var said: String?
    var body: some View {
        VStack(spacing: 10) { Button { pick = true } label: { Label("Выбрать файл связки", systemImage: "doc.badge.plus").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton(); if let said { Text(said).font(.subheadline).multilineTextAlignment(.center) }; Link("Скачать idevice_pair для компьютера", destination: URL(string: "https://github.com/jkcoxson/idevice_pair/releases")!).font(.subheadline) }
            .fileImporter(isPresented: $pick, allowedContentTypes: [.item]) { r in guard case .success(let u) = r else { return }; let ok = u.startAccessingSecurityScopedResource(); defer { if ok { u.stopAccessingSecurityScopedResource() } }; guard let d = try? Data(contentsOf: u), d.count < 1_000_000 else { said = "Файл не читается."; return }
                Task { do { said = try await engine.ask("import_pairing", ["name": u.lastPathComponent, "data": d.base64EncodedString()]); Buzz.good() } catch { said = error.localizedDescription; Buzz.bad() }; await engine.look() } }
    }
}
struct LogView: View { @EnvironmentObject private var engine: Engine; @Environment(\.dismiss) private var dismiss; @State private var text = ""
    var body: some View { NavigationStack { ScrollView { Text(text.isEmpty ? "Журнал пуст" : text).font(.caption.monospaced()).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading).padding() }.navigationTitle("Журнал").navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .cancellationAction) { Button("Закрыть") { dismiss() } }; ToolbarItem(placement: .primaryAction) { ShareLink(item: text) } }.task { text = (try? await engine.ask("log")) ?? "" } } } }

struct Installer: View {
    @EnvironmentObject private var store: Store; @EnvironmentObject private var engine: Engine
    @State private var pick = false; @State private var link = false; @State private var url = ""; @State private var part: Double?; @State private var log = false; @State private var drop: EState.Mine?; @State private var forget = false
    var body: some View {
        let s = engine.state
        NavigationStack(path: $store.paths[4]) { List {
            if let e = engine.broken { Section { Label("Установщик не запустился: \(e)", systemImage: "exclamationmark.triangle.fill").foregroundStyle(.red) } }
            if engine.busy { Section { Button { store.work = s?.run.running == true ? .install(nil) : .task } label: { HStack(spacing: 14) { ProgressView(); VStack(alignment: .leading) { Text(s?.run.running == true ? "Ставим «\(s?.run.name ?? "")»" : s?.task?.title ?? "Работаем").foregroundStyle(Color.primary); Text((s?.run.running == true ? s?.run.status : s?.task?.status) ?? "").font(.subheadline).foregroundStyle(Color(.secondaryLabel)) }; Spacer(); Text("Открыть") } } } }
            Section {
                Button { pick = true } label: { Label("IPA из «Файлов»", systemImage: "folder.fill") }; Button { link = true } label: { HStack { Label("IPA по ссылке", systemImage: "link"); if let part { Spacer(); Donut(part: part, icon: "arrow.down") } } }.disabled(part != nil)
            } header: { Head("Установить") } footer: { Text("Свои приложения ставьте кнопкой «Установить» в первом разделе.") }
            Section {
                ready("Loopback", s?.device.vpn == true ? "Включён" : s?.loopback.error != nil ? "Занят другой программой" : "Выключен", s?.device.vpn == true, "network") { store.paths[4].append(.loopback) }
                ready("Связка с iPhone", s?.device.paired == true ? (s?.device.imported.isEmpty == false ? "По файлу с компьютера" : "Готова") : s?.self_pair == false ? "Нужен файл с компьютера" : "Нужно один раз", s?.device.paired == true, "link.circle.fill") { if s?.self_pair == false { store.paths[4].append(.pairing) } else { run("pair") } }
                ready("Apple ID", s?.account.email.isEmpty == false ? s!.account.email : "Нужен для подписи", s?.account.email.isEmpty == false, "person.crop.circle.fill") { if s?.account.email.isEmpty == false { store.paths[4].append(.appleID) } else { run("signin") } }
                if s?.device.devmode == false { ready("Режим разработчика", "Выключен в «Настройках»", false, "hammer.circle.fill") { run("devmode") } }
            } header: { Head("Готовность") }
            if let l = s?.installed, !l.isEmpty { Section {
                ForEach(l.sorted { $0.expires < $1.expires }) { a in HStack(spacing: 14) { SignRow(name: a.name, id: store.project(bundle: a.original_id)?.id ?? (a.bundle_id == Bundle.main.bundleIdentifier ? "self" : a.original_id), until: a.until); Button("Продлить") { run("refresh", ["bundle_id": a.bundle_id]) }.buttonStyle(Capsule_()).disabled(engine.busy) }.swipeActions { Button("Удалить", role: .destructive) { drop = a } } }
                if l.count > 1 { Button("Продлить все") { run("refresh") }.disabled(engine.busy) }
            } header: { Head("Мои приложения") } footer: { Text("С бесплатным Apple ID подпись работает 7 дней, а приложений может быть не больше трёх.") } }
            if s != nil, engine.me == nil { Section { Button { Task { await store.updateSelf() } } label: { Label("Ставить и продлевать само себя", systemImage: "arrow.triangle.2.circlepath") } } footer: { Text("Переустановит Coder Verifure через этот установщик. После этого siboot больше не нужен. Приложение закроется, откройте его снова.") } }
            Section {
                NavigationLink(value: Route.help) { Label("Инструкция", systemImage: "questionmark.circle.fill") }; NavigationLink(value: Route.oneTap) { Label("Loopback одним нажатием", systemImage: "bolt.fill") }; NavigationLink(value: Route.certs) { Label("Сертификаты", systemImage: "checkmark.seal.fill") }; NavigationLink(value: Route.move) { Label("Перенести из siboot", systemImage: "arrow.right.arrow.left") }; Button { log = true } label: { Label("Журнал", systemImage: "text.alignleft") }
                if s?.device.paired == true { Button("Забыть связку", role: .destructive) { forget = true } }
            } header: { Head("Дополнительно") }
        }.listStyle(.insetGrouped).navigationTitle("Установка").bigTitle().modifier(Avatar()).modifier(Destinations())
            .refreshable { let _: Engine.Skip? = try? await engine.ask("check"); await engine.look() }
            .task { engine.watch(true); await engine.start(); let _: Engine.Skip? = try? await engine.ask("check"); await engine.look() }.onDisappear { engine.watch(false) }
            .fileImporter(isPresented: $pick, allowedContentTypes: [UTType(filenameExtension: "ipa") ?? .data, .zip, .data]) { r in if case .success(let u) = r { Task { await file(u) } } }
            .alert("IPA по ссылке", isPresented: $link) { TextField("https://", text: $url).textInputAutocapitalization(.never).autocorrectionDisabled(); Button("Скачать") { Task { await fetch() } }; Button("Отмена", role: .cancel) {} }
            .confirmationDialog("Удалить «\(drop?.name ?? "")» с iPhone?", isPresented: Binding(get: { drop != nil }, set: { if !$0 { drop = nil } }), titleVisibility: .visible) { Button("Удалить", role: .destructive) { if let d = drop { run("delete", ["bundle_id": d.bundle_id]) } } } message: { Text("Данные приложения тоже удалятся.") }
            .confirmationDialog("Забыть связку?", isPresented: $forget, titleVisibility: .visible) { Button("Забыть", role: .destructive) { engine.go("forget_pairing") } }
            .sheet(isPresented: $log) { LogView() }
        }
    }
    private func ready(_ t: String, _ s: String, _ ok: Bool, _ i: String, _ f: @escaping () -> Void) -> some View { Button(action: f) { HStack(spacing: 14) { Image(systemName: i).font(.title3).foregroundStyle(.tone).frame(width: 30); VStack(alignment: .leading, spacing: 1) { Text(t).foregroundStyle(Color.primary); Text(s).font(.subheadline).foregroundStyle(Color(.secondaryLabel)).lineLimit(1) }; Spacer(); Image(systemName: ok ? "checkmark.circle.fill" : "chevron.right").foregroundStyle(ok ? Color.green : Color(.tertiaryLabel)) }.padding(.vertical, 3) }.disabled(engine.busy) }
    private func run(_ w: String, _ m: [String: Any] = [:]) { store.engine(w, m) }
    private func file(_ u: URL) async {
        let ok = u.startAccessingSecurityScopedResource(); defer { if ok { u.stopAccessingSecurityScopedResource() } }
        if await engine.install(u) { store.work = .install(nil) }
    }
    private func fetch() async {
        guard let u = URL(string: url.trimmingCharacters(in: .whitespacesAndNewlines)), u.scheme == "https" || u.scheme == "http" else { store.problem = "Вставьте полную ссылку на IPA, с https://"; return }; part = 0; defer { part = nil }
        do { let f = try await API.file(u.absoluteString, name: "link.ipa", open: true) { part = $0 }; if await engine.install(f) { store.work = .install(nil); url = "" }; try? FileManager.default.removeItem(at: f) } catch { store.fail(error) }
    }
}
struct LoopbackPage: View { @EnvironmentObject private var engine: Engine
    var body: some View { ScrollView { VStack(spacing: 18) { if engine.state?.device.vpn == true { Label("Loopback включён", systemImage: "checkmark.circle.fill").font(.headline).foregroundStyle(.green) }; LoopbackGuide(); Button { Task { let _: Engine.Skip? = try? await engine.ask("check"); await engine.look() } } label: { Text("Проверить").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton(); if let e = engine.state?.loopback.error { Text(e).font(.footnote).foregroundStyle(Color(.secondaryLabel)) } }.padding(18).frame(maxWidth: 560).frame(maxWidth: .infinity) }.background(Color.ground).navigationTitle("Loopback").navigationBarTitleDisplayMode(.inline).onAppear { Awake.hold(true); engine.watch(true) }.onDisappear { Awake.hold(false); engine.watch(false) } } }
struct PairingPage: View { @EnvironmentObject private var engine: Engine; @EnvironmentObject private var store: Store
    var body: some View { ScrollView { VStack(spacing: 18) {
        if engine.state?.device.paired == true { Label("Связка готова", systemImage: "checkmark.circle.fill").font(.headline).foregroundStyle(.green) }
        VStack(alignment: .leading, spacing: 12) { Text("Почему нужен компьютер").font(.headline); Text("iPhone с iOS \(UIDevice.current.systemVersion) не умеет связываться сам с собой: Apple добавила это только в iOS 27. Файл с компьютера делается один раз, дальше всё работает без него.").foregroundStyle(Color(.secondaryLabel)) }.panel()
        VStack(alignment: .leading, spacing: 12) { Row(n: 1, text: "На компьютере откройте idevice_pair и подключите iPhone кабелем."); Row(n: 2, text: engine.state?.lockdown_works == true ? "Выберите Lockdown, нажмите Create, потом Save to file." : "Выберите Remote pairing, нажмите Create, потом Save to file."); Row(n: 3, text: "Передайте файл на iPhone: AirDrop, Telegram или iCloud Drive.") }.panel()
        PairFile(); if engine.state?.device.paired == true { Button("Проверить связь") { store.engine("connect") } }
    }.padding(18).frame(maxWidth: 560).frame(maxWidth: .infinity) }.background(Color.ground).navigationTitle("Связка").navigationBarTitleDisplayMode(.inline) } }
struct AppleIDPage: View { @EnvironmentObject private var engine: Engine; @EnvironmentObject private var store: Store; @State private var out = false
    var body: some View { let a = engine.state?.account; List {
        Section { LabeledContent("Apple ID", value: a?.email ?? ""); if let n = a?.team_name, !n.isEmpty { LabeledContent("Команда", value: n) }; if let f = a?.free { LabeledContent("Подпись работает", value: f ? "7 дней" : "Год") } } footer: { Text("Пароль не хранится. На iPhone остаётся только ключ входа от Apple.") }
        Section { if let l = engine.state?.app_ids { ForEach(l) { i in VStack(alignment: .leading) { Text(i.name); Text("\(i.identifier), до \(Date(timeIntervalSince1970: i.expires).formatted(date: .abbreviated, time: .omitted))").font(.footnote).foregroundStyle(Color(.secondaryLabel)) } } } else { Button("Показать App ID") { store.engine("app_ids") } } } header: { Head("App ID") } footer: { Text("Бесплатный Apple ID даёт 10 App ID в неделю.") }
        Section { Button("Выйти из Apple ID", role: .destructive) { out = true } }
    }.navigationTitle("Apple ID").navigationBarTitleDisplayMode(.inline).confirmationDialog("Выйти из Apple ID?", isPresented: $out, titleVisibility: .visible) { Button("Выйти", role: .destructive) { engine.go("sign_out"); store.path = [] } } message: { Text("Установленные приложения продолжат работать до конца подписи.") } } }
struct CertsPage: View { @EnvironmentObject private var engine: Engine; @EnvironmentObject private var store: Store; @State private var kill: EState.Cert?
    var body: some View { List { if let l = engine.state?.certs { Section { ForEach(l) { c in VStack(alignment: .leading, spacing: 2) { HStack { Text(c.name); if c.current { Text("Наш").font(.caption.bold()).padding(.horizontal, 8).padding(.vertical, 2).background(Color.green.opacity(0.2), in: .capsule) } }; Text("…\(c.serial.suffix(6)), до \(Date(timeIntervalSince1970: c.expires).formatted(date: .abbreviated, time: .omitted))").font(.footnote).foregroundStyle(Color(.secondaryLabel)) }.swipeActions { Button("Отозвать", role: .destructive) { kill = c } } } } footer: { Text("Отозвать: смахните влево. Приложения с этим сертификатом перестанут открываться, пока их не подпишут заново.") } } else { Button("Показать сертификаты") { store.engine("certs") } } }.navigationTitle("Сертификаты").navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("Отозвать «\(kill?.name ?? "")»?", isPresented: Binding(get: { kill != nil }, set: { if !$0 { kill = nil } }), titleVisibility: .visible) { Button("Отозвать", role: .destructive) { if let k = kill { store.engine("revoke", ["serial": k.serial]) } } } } }
/// Сертификат из siboot: без него Apple попросит отозвать старый, и приложения из siboot перестанут открываться
struct MovePage: View { @EnvironmentObject private var store: Store; @State private var pick = false; @State private var data: Data?; @State private var pass = ""
    var body: some View { ScrollView { VStack(spacing: 18) {
        Text("Если вы уже ставили приложения через siboot, перенесите его сертификат. Тогда они продолжат открываться, и их можно будет продлевать здесь после новой установки.").foregroundStyle(Color(.secondaryLabel))
        VStack(alignment: .leading, spacing: 12) { Row(n: 1, text: "В siboot откройте Tools, Certificates и нажмите Export."); Row(n: 2, text: "Придумайте пароль. Файл .p12 появится в «Файлах», a-Shell mini, siboot."); Row(n: 3, text: "Выберите этот файл здесь и введите тот же пароль.") }.panel()
        Button { pick = true } label: { Label("Выбрать .p12", systemImage: "doc.badge.plus").fontWeight(.semibold).frame(maxWidth: .infinity) }.mainButton()
    }.padding(18).frame(maxWidth: 560).frame(maxWidth: .infinity) }.background(Color.ground).navigationTitle("Перенести из siboot").navigationBarTitleDisplayMode(.inline)
        .fileImporter(isPresented: $pick, allowedContentTypes: [UTType(filenameExtension: "p12") ?? .data, .data]) { r in guard case .success(let u) = r else { return }; let ok = u.startAccessingSecurityScopedResource(); defer { if ok { u.stopAccessingSecurityScopedResource() } }; data = try? Data(contentsOf: u) }
        .alert("Пароль от файла", isPresented: Binding(get: { data != nil }, set: { if !$0 { data = nil } })) { SecureField("Пароль", text: $pass); Button("Готово") { if let d = data { store.engine("p12", ["data": d.base64EncodedString(), "password": pass]) }; pass = ""; data = nil }; Button("Отмена", role: .cancel) {} } } }

/// Инструкция собрана из того, на чём люди действительно застревали
struct HelpPage: View {
    private let steps: [(String, [String])] = [
        ("Один раз: Loopback", ["Поставьте WireGuard из App Store.", "В разделе «Установка» откройте Loopback и нажмите «Добавить Loopback».", "Заряда должно хватать, режим энергосбережения выключите."]),
        ("Один раз: связка с iPhone", ["Подключитесь к Wi-Fi и нажмите «Связка с iPhone». На вопрос про локальную сеть ответьте «Разрешить».", "Не закрывая Coder Verifure, откройте «Настройки», «Конфиденциальность и безопасность», «Режим разработчика».", "Под «Другие устройства» нажмите Coder Verifure, введите код-пароль iPhone и код из приложения.", "Не удаляйте Coder Verifure из этого списка: без связки установка перестанет работать."]),
        ("Каждая установка", ["С обычным VPN нажмите «Установить». Файл скачается на iPhone.", "Приложение попросит Loopback. Включите его в WireGuard, обычный VPN отключится сам.", "Вернитесь в Coder Verifure и дождитесь слова «Готово».", "Выключите Loopback и верните обычный VPN."]),
        ("Каждые 7 дней", ["Включите Loopback и нажмите «Продлить все» в разделе «Установка». Обычный VPN и сайт для этого не нужны."])]
    private let errors: [(String, String)] = [
        ("Включён Loopback, и сайт не открывается", "Так и должно быть: iPhone держит только один VPN. Скачанные приложения ставятся и без сайта. Для сборок и загрузок верните обычный VPN."),
        ("Coder Verifure нет в «Режиме разработчика»", "Нажмите «Связка с iPhone» и только потом откройте «Настройки». Выйдите из «Режима разработчика» и зайдите снова. Проверьте Wi-Fi и доступ: «Конфиденциальность и безопасность», «Локальная сеть», Coder Verifure."),
        ("Служба связки не отвечает", "Скорее всего, связку удалили из «Настроек». Перезагрузка не поможет: нажмите «Забыть связку» и свяжите iPhone заново."),
        ("Apple не приняла почту или пароль", "Проверьте вход на account.apple.com. Нажмите на глаз рядом с паролем и сверьте буквы. Не повторяйте много раз подряд: Apple может временно закрыть вход."),
        ("Просит отозвать сертификат", "Откажитесь и сначала перенесите сертификат из siboot. После отзыва старые приложения не откроются."),
        ("Ненадёжный разработчик", "«Настройки», «Основные», «VPN и управление устройством», ваш Apple ID, «Доверять»."),
        ("iOS 16–26 просит файл связки", "Он делается один раз на компьютере. Такой iPhone не умеет связываться сам с собой.")]
    var body: some View { List {
        ForEach(steps, id: \.0) { s in Section { ForEach(s.1.indices, id: \.self) { Row(n: $0 + 1, text: s.1[$0]).padding(.vertical, 2) } } header: { Head(s.0) } }
        Section { ForEach(errors, id: \.0) { e in DisclosureGroup { Text(e.1).foregroundStyle(Color(.secondaryLabel)) } label: { Text(e.0) } } } header: { Head("Если не получается") }
        Section { Link("Спросить в Telegram", destination: URL(string: "https://t.me/verifure")!) }
    }.listStyle(.insetGrouped).navigationTitle("Инструкция").navigationBarTitleDisplayMode(.inline) }
}
/// Сайт недоступен: показываем, что сохранено, и что делать
struct OfflineRow: View {
    var body: some View { HStack(alignment: .top, spacing: 14) { Image(systemName: "wifi.exclamationmark").font(.title3).foregroundStyle(.orange).frame(width: 30); VStack(alignment: .leading, spacing: 3) { Text(API.loopback ? "Включён Loopback" : "Сайт недоступен").fontWeight(.semibold); Text(API.loopback ? "Обычный VPN отключён, поэтому сайт не отвечает. Скачанные приложения можно ставить и продлевать. Для сборок верните обычный VPN." : "Показываем сохранённый список. Проверьте интернет, в России нужен VPN.").font(.subheadline).foregroundStyle(Color(.secondaryLabel)) } }.padding(.vertical, 4) }
}

extension Store {
    /// Запускает дело установщика и открывает его окно
    func engine(_ what: String, _ more: [String: Any] = [:]) { Task { do { if what == "pair", ProcessInfo.processInfo.environment["SIBOOT_IOS_TEST"] == nil { Task { await Notify.ask() } }; let _: Engine.Skip? = try await Engine.shared.ask(what, more); await Engine.shared.look(); Engine.shared.keep(); work = .task } catch { problem = error.localizedDescription; Buzz.bad() } } }
    func project(bundle: String) -> Project? { projects.first { $0.bundle == bundle || UserDefaults.standard.string(forKey: "bundle-\($0.id)") == bundle } }
    func bundle(_ p: Project) -> String? { UserDefaults.standard.string(forKey: "bundle-\(p.id)") ?? p.bundle }
    /// Установка закончилась: запоминаем, какому проекту принадлежит приложение, и ставим напоминание
    func installed(_ b: Build?, _ s: EState?) {
        guard let b, let p = b.project, let mine = s?.installed.max(by: { $0.expires < $1.expires }), let run = s?.run, run.done != nil else { return }
        let id = s?.custom?.bundle_id ?? mine.original_id; UserDefaults.standard.set(id, forKey: "bundle-\(p)")
        UserDefaults.standard.set((UserDefaults.standard.stringArray(forKey: "signs-wait") ?? []).filter { $0 != b.id } + [b.id], forKey: "signs-wait"); Task { await refresh() }
    }
    func updateSelf() async {
        note = "Скачиваем Coder Verifure"
        do { let f = try await API.file("/app/CoderVerifure.ipa", name: "Coder Verifure.ipa") { _ in }; if await Engine.shared.install(f) { work = .install(nil) } } catch { fail(error) }
    }
}
