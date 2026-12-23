import SwiftUI
import ActivityKit

struct Settings: View {
    @Environment(Store.self) private var store; @Environment(\.dismiss) private var dismiss
    @AppStorage("look") private var look = 0; @AppStorage("island") private var island = true; @AppStorage("autoload") private var autoload = false; @AppStorage("notify") private var notify = true
    @State private var devices: [Device] = []; @State private var edit = false; @State private var out = false; @State private var part: Double?; @State private var fresh: URL?
    var body: some View {
        NavigationStack { List {
            Section { HStack(spacing: 18) { Face(size: 56); VStack(alignment: .leading, spacing: 2) { Text(store.me?.user?.login ?? "").font(.title3.weight(.medium)); Text("Вход через GitHub").font(.subheadline).foregroundStyle(.secondary) } }.padding(.vertical, 8) } footer: { Text("Приложения и код лежат в вашем аккаунте GitHub. Чтобы войти под другим именем, выйдите и войдите снова.") }
            if let r = store.update { Section { HStack(spacing: 14) { Image("Logo").resizable().frame(width: 46, height: 46).clipShape(RoundedRectangle(cornerRadius: 10.5, style: .continuous)); VStack(alignment: .leading, spacing: 2) { Text("Coder Verifure \(r.version)").font(.body.weight(.medium)); Text("Обновление · \(r.size.bytes)").font(.subheadline).foregroundStyle(.secondary) }; Spacer(); if let part { Donut(part: part, icon: "arrow.down") } else if let fresh { ShareLink(item: fresh) { Text("Файл") }.buttonStyle(Capsule_()) } else { Button("Загрузить") { get() }.buttonStyle(Capsule_()) } }.padding(.vertical, 4); if let n = r.notes, !n.isEmpty { Text(n).font(.subheadline).foregroundStyle(.secondary) } } footer: { Text(fresh == nil ? "Поставьте поверх этой версии через siboot. Вход и черновики останутся." : "Файл «Coder Verifure.ipa» лежит в «Файлах», в папке Coder Verifure. Поставьте его через siboot поверх этой версии.") } }
            Section { if let b = store.me?.tg?.bot { Link(destination: URL(string: "https://t.me/\(b)")!) { Text("Открыть бота в Telegram") } } }
            Section { Toggle("Автозагрузка IPA", isOn: $autoload) } footer: { Text("Когда сборка закончится, файл сам появится в «Файлах», в папке Coder Verifure.") }
            Section { Toggle("Dynamic Island и экран блокировки", isOn: $island).onChange(of: island) { _, v in if v { if let a = store.active { Island.sync(a) } } else { Island.tidy(all: true) } }; Toggle("Уведомления о сборках", isOn: $notify) } footer: { Text(ActivityAuthorizationInfo().areActivitiesEnabled ? "Сборка и загрузки видны вверху экрана, даже когда приложение закрыто. Состояние обновляется с задержкой до двух минут." : "Эфир активности выключен в Настройках iPhone, в разделе Coder Verifure.") }
            Section { Picker("Оформление", selection: $look) { Text("Как в системе").tag(0); Text("Светлое").tag(1); Text("Тёмное").tag(2) } }
            Section { if let u = OwnSign.until { SignRow(name: "Coder Verifure", id: "self", until: u) }
                ForEach(store.signs) { s in SignRow(name: s.name, id: store.projects.first { store.sign($0)?.id == s.id }?.id ?? s.id, until: Date(ms: s.until)).swipeActions { Button("Убрать", role: .destructive) { mark(s, drop: true) } }.swipeActions(edge: .leading) { Button("Обновил") { mark(s) }.tint(.green) }.accessibilityAction(named: "Обновил подпись") { mark(s) } }
            } header: { Head("Подписи") } footer: { Text(store.signs.isEmpty ? "Когда поставите приложение, включите на его странице «Напоминать о подписи»." : "Обновили подпись в siboot? Смахните строку вправо.") }
            Section { DeviceRow(name: "\(Phone_.name) (iOS \(UIDevice.current.systemVersion))", sub: "Это устройство") } header: { Head("Текущее устройство") }
            let other = devices.filter { !$0.here }
            if !other.isEmpty { Section { ForEach(other) { d in HStack { DeviceRow(name: d.name, sub: "Заходил \(Date(ms: d.seen).ago)"); if edit { Spacer(); Button("Отключить", role: .destructive) { drop(d) }.buttonStyle(.borderless) } } } } header: { HStack { Head("Другие устройства"); Spacer(); Button(edit ? "Готово" : "Изменить") { withAnimation { edit.toggle() } }.font(.body).textCase(nil) } } }
            Section {
                page("Инструкции", "/guide/"); page("Подключить ИИ-агента", "/agents/"); page("Доступ и данные", "/settings/"); if store.me?.user?.admin == true { page("Админка", "/admin/") }
                Link("Справка и поддержка", destination: URL(string: "https://t.me/verifure")!)
            }
            Section { Button("Выйти", role: .destructive) { out = true }.frame(maxWidth: .infinity) } footer: { Text("Coder Verifure \(Store.version) (\(Store.build)). Независимый сервис, не связан с Apple и GitHub.").frame(maxWidth: .infinity).multilineTextAlignment(.center).padding(.top, 8) }
        }.navigationTitle("Настройки").navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .cancellationAction) { if #available(iOS 26, *) { Button(role: .close) { dismiss() } } else { Button("Закрыть") { dismiss() } } } }
            .task { await store.loadSigns(); devices = (try? await API.get("/apps")) ?? [] }
            .confirmationDialog("Выйти из приложения?", isPresented: $out, titleVisibility: .visible) { Button("Выйти", role: .destructive) { Task { await store.signOut() } } } message: { Text(store.drafts.isEmpty ? "Приложения останутся на месте." : "Несохранённые правки кода останутся на этом iPhone.") } }
            .preferredColorScheme([nil, .light, .dark][look])
    }
    private func page(_ t: String, _ p: String) -> some View { NavigationLink { WebPanel(title: t, path: p) } label: { Text(t).foregroundStyle(.tone) } }
    private func drop(_ d: Device) { Task { do { let _: Done = try await API.post("/apps/delete", ["id": d.id]); withAnimation { devices.removeAll { $0.id == d.id } } } catch { store.fail(error) } } }
    private func mark(_ s: Sign, drop: Bool = false) { Task { do { let _: Done = try await API.post("/signs", ["id": s.id, "drop": drop]); if drop { Notify.drop(s.id) }; await store.loadSigns(); Buzz.good() } catch { store.fail(error) } } }
    private func get() { part = 0; Task { do { let u = try await API.file("/app/CoderVerifure.ipa", name: "Coder Verifure.ipa") { part = $0 }, to = URL.documentsDirectory.appendingPathComponent("Coder Verifure.ipa"); try? FileManager.default.removeItem(at: to); try FileManager.default.moveItem(at: u, to: to); fresh = to; Buzz.good() } catch { store.fail(error) }; part = nil } }
}
struct DeviceRow: View { let name, sub: String
    var body: some View { HStack(spacing: 12) { Image(systemName: "iphone").font(.title3).foregroundStyle(.white).frame(width: 42, height: 42).background(LinearGradient(colors: [Color(red: 0.66, green: 0.73, blue: 0.86), Color(red: 0.45, green: 0.47, blue: 0.7)], startPoint: .top, endPoint: .bottom), in: RoundedRectangle(cornerRadius: 9.5, style: .continuous)); VStack(alignment: .leading, spacing: 1) { Text(name).lineLimit(1).minimumScaleFactor(0.8); Text(sub).font(.subheadline).foregroundStyle(.secondary) } }.padding(.vertical, 4) } }
struct SignRow: View { let name: String; let id: String; let until: Date
    var body: some View { let l = until.timeIntervalSinceNow, c: Color = l < 86400 ? .red : l < 2 * 86400 ? .orange : .green
        HStack(spacing: 14) { if id == "self" { Image("Logo").resizable().frame(width: 42, height: 42).clipShape(RoundedRectangle(cornerRadius: 9.5, style: .continuous)) } else { AppIcon(id: id, name: name, size: 42) }; VStack(alignment: .leading, spacing: 1) { Text(name).lineLimit(1); Text(l <= 0 ? "Подпись закончилась" : "Ещё \(until.left)").font(.subheadline).foregroundStyle(l < 86400 ? .red : .secondary) }; Spacer(); ZStack { Circle().stroke(c.opacity(0.2), lineWidth: 4); Circle().trim(from: 0, to: min(1, max(0, l / (7 * 86400)))).stroke(c, style: .init(lineWidth: 4, lineCap: .round)).rotationEffect(.degrees(-90)) }.frame(width: 26, height: 26).accessibilityHidden(true) }.padding(.vertical, 4) }
}
