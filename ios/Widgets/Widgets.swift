import SwiftUI
import WidgetKit
import AppIntents

struct Moment: TimelineEntry { let date: Date; let snap: Snapshot? }
struct Source: TimelineProvider {
    static let demo: Snapshot = { let n = Date.now; return Snapshot(signedIn: true, apps: [.init(id: "a", name: "Далия", state: .running, at: n, num: 5, ready: false, start: n.addingTimeInterval(-95), eta: n.addingTimeInterval(200)), .init(id: "b", name: "Заметки", state: .ready, at: n.addingTimeInterval(-7200), num: 3, ready: true, until: n.addingTimeInterval(5.5 * 86400)), .init(id: "c", name: "Погода", state: .ready, at: n.addingTimeInterval(-86400), num: 8, ready: true, until: n.addingTimeInterval(2.4 * 86400))], signs: [.init(id: "b", name: "Заметки", project: "b", until: n.addingTimeInterval(5.5 * 86400)), .init(id: "c", name: "Погода", project: "c", until: n.addingTimeInterval(2.4 * 86400))]) }()
    func placeholder(in c: Context) -> Moment { Moment(date: .now, snap: Self.demo) }
    func getSnapshot(in c: Context, completion: @escaping (Moment) -> Void) { completion(Moment(date: .now, snap: c.isPreview ? Self.demo : Snapshot.load())) }
    func getTimeline(in c: Context, completion: @escaping (Timeline<Moment>) -> Void) {
        let s = Snapshot.load(); // Время в сборке идёт само, а срок подписи пересчитываем каждые три часа
        completion(Timeline(entries: (0..<8).map { Moment(date: .now.addingTimeInterval(Double($0) * 10800), snap: s) }, policy: .atEnd))
    }
}
struct Hint: View { let snap: Snapshot?
    var body: some View { VStack(spacing: 8) { Image(systemName: snap == nil ? "arrow.up.forward.app" : "person.crop.circle.badge.plus").font(.title2).foregroundStyle(.blue); Text(snap == nil ? "Откройте приложение, чтобы виджет ожил" : snap?.signedIn == true ? "Создайте первый проект" : "Войдите в приложение").font(.footnote).multilineTextAlignment(.center).foregroundStyle(.secondary) }.frame(maxWidth: .infinity, maxHeight: .infinity) } }
extension Snapshot.App {
    var link: URL { URL(string: "coderverifure://project/\(id)")! }
    func line(_ now: Date) -> String { if state?.busy == true { return state!.name }; if state == .failed { return "Ошибка сборки" }; if ready { return until.map { $0 > now ? "Подпись \($0.left)" : "Подпись истекла" } ?? "Готово к установке" }; return state == nil ? "Ещё не собирали" : state!.name }
}
struct State_: View { let a: Snapshot.App; var size: CGFloat = 26
    var body: some View {
        if let s = a.start, let e = a.eta, a.state == .running, e > s { ProgressView(timerInterval: s...e, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }.progressViewStyle(.circular).tint(.blue).frame(width: size, height: size) }
        else if a.state?.busy == true { Image(systemName: a.state!.icon).font(.footnote.weight(.semibold)).foregroundStyle(a.state!.color).frame(width: size, height: size).background(a.state!.color.opacity(0.15), in: .circle) }
        else { Button(intent: StartIntent(a.id)) { Image(systemName: "hammer.fill").font(.system(size: size * 0.45, weight: .semibold)).frame(width: size, height: size).background(.blue.opacity(0.14), in: .circle).foregroundStyle(.blue) }.buttonStyle(.plain).accessibilityLabel("Собрать \(a.name)") }
    }
}
struct BuildsView: View {
    let m: Moment; let family: WidgetFamily
    var body: some View {
        let a = m.snap?.now ?? m.snap?.apps.first
        Group {
            switch family {
            case .accessoryInline: if let a { Label("\(a.name): \(a.line(m.date).lowercased())", systemImage: a.state?.icon ?? "hammer") } else { Label("Coder Verifure", systemImage: "hammer") }
            case .accessoryCircular: ZStack { AccessoryWidgetBackground(); if let a, let s = a.start, let e = a.eta, a.state == .running, e > s { ProgressView(timerInterval: s...e, countsDown: false) { EmptyView() } currentValueLabel: { Image(systemName: "hammer.fill") }.progressViewStyle(.circular) } else { Image(systemName: a?.state?.icon ?? "hammer.fill").font(.title2) } }.widgetURL(a?.link)
            case .accessoryRectangular: if let a { VStack(alignment: .leading, spacing: 1) { Label(a.name, systemImage: a.state?.icon ?? "hammer.fill").font(.headline).lineLimit(1); if a.state?.busy == true, let s = a.start { HStack(spacing: 4) { Text(a.state!.name); Text(s, style: .timer).monospacedDigit() }; if let e = a.eta, e > s { ProgressView(timerInterval: s...e, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() } } } else { Text(a.line(m.date)); if let d = a.at { Text(d, style: .relative).foregroundStyle(.secondary) } } }.frame(maxWidth: .infinity, alignment: .leading).widgetURL(a.link) } else { Text("Откройте Coder Verifure") }
            case .systemSmall: if let a { small(a) } else { Hint(snap: m.snap) }
            default: if let l = m.snap?.apps, !l.isEmpty { list(Array(l.prefix(family == .systemMedium ? 2 : 5)), all: l) } else { Hint(snap: m.snap) }
            }
        }.containerBackground(.background, for: .widget)
    }
    private func small(_ a: Snapshot.App) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) { AppIcon(id: a.id, name: a.name, size: 46); Spacer(); State_(a: a, size: 30) }
            Spacer(minLength: 8); Text(a.name).font(.headline).lineLimit(1)
            if a.state?.busy == true, let s = a.start { Text(a.state!.name).font(.subheadline).foregroundStyle(.secondary); Text(s, style: .timer).font(.title2.weight(.semibold)).monospacedDigit().foregroundStyle(a.state!.color) } else { Text(a.line(m.date)).font(.subheadline).foregroundStyle(a.state == .failed ? .red : .secondary).lineLimit(2) }
        }.frame(maxWidth: .infinity, alignment: .leading).widgetURL(a.link)
    }
    private func list(_ l: [Snapshot.App], all: [Snapshot.App]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack { Text("Приложения").font(.subheadline.weight(.semibold)).foregroundStyle(.secondary); Spacer(); if let n = all.first(where: { $0.state?.busy == true }), let s = n.start { Text(s, style: .timer).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(.blue).multilineTextAlignment(.trailing).frame(width: 70, alignment: .trailing) } }.padding(.bottom, 6)
            let big = family == .systemLarge
            ForEach(l) { a in
                Link(destination: a.link) { HStack(spacing: 11) { AppIcon(id: a.id, name: a.name, size: big ? 42 : 38); VStack(alignment: .leading, spacing: 1) { Text(a.name).font(.subheadline.weight(.semibold)).foregroundStyle(Color.primary).lineLimit(1); Text(a.line(m.date)).font(.caption).foregroundStyle(a.state == .failed ? Color.red : Color.secondary).lineLimit(1) }; Spacer(minLength: 4); State_(a: a, size: 30) } }.frame(height: big ? 58 : nil).frame(maxHeight: big ? 58 : .infinity)
                if a.id != l.last?.id { Divider().padding(.leading, big ? 53 : 49) }
            }
            if big { Spacer(minLength: 0) }
        }
    }
}
struct SignsView: View {
    let m: Moment; let family: WidgetFamily
    private func part(_ s: Snapshot.Sign) -> Double { min(1, max(0, s.until.timeIntervalSince(m.date) / (7 * 86400))) }
    private func tone(_ s: Snapshot.Sign) -> Color { let l = s.until.timeIntervalSince(m.date); return l < 86400 ? .red : l < 2 * 86400 ? .orange : .green }
    private func days(_ s: Snapshot.Sign) -> Int { max(0, Int((s.until.timeIntervalSince(m.date) / 86400).rounded(.up))) }
    var body: some View {
        let l = (m.snap?.signs ?? []).sorted { $0.until < $1.until }
        Group {
            if family == .accessoryCircular { if let s = l.first { Gauge(value: part(s)) { Text("дн") } currentValueLabel: { Text("\(days(s))") }.gaugeStyle(.accessoryCircularCapacity) } else { Image(systemName: "checkmark.seal").font(.title2) } }
            else if l.isEmpty { VStack(spacing: 8) { Image(systemName: "checkmark.seal").font(.title2).foregroundStyle(.green); Text("Здесь появятся сроки подписей").font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center) }.frame(maxWidth: .infinity, maxHeight: .infinity) }
            else if family == .systemSmall, let s = l.first { VStack(alignment: .leading, spacing: 0) { ring(s, 58); Spacer(minLength: 6); Text(s.name).font(.headline).lineLimit(1); Text("Подпись \(s.until > m.date ? days(s).description + " " + plural(days(s), "день", "дня", "дней") : "истекла")").font(.subheadline).foregroundStyle(.secondary) }.frame(maxWidth: .infinity, alignment: .leading) }
            else { HStack(alignment: .top, spacing: 0) { ForEach(l.prefix(4)) { s in VStack(spacing: 8) { ring(s, 58); Text(s.name).font(.caption.weight(.medium)).lineLimit(1) }.frame(maxWidth: .infinity) } }.frame(maxHeight: .infinity) }
        }.widgetURL(URL(string: "coderverifure://settings/signs")).containerBackground(.background, for: .widget)
    }
    private func ring(_ s: Snapshot.Sign, _ d: CGFloat) -> some View { ZStack { Circle().stroke(tone(s).opacity(0.18), lineWidth: 6); Circle().trim(from: 0, to: part(s)).stroke(tone(s), style: .init(lineWidth: 6, lineCap: .round)).rotationEffect(.degrees(-90)); Text("\(days(s))").font(.title3.weight(.bold)).monospacedDigit() }.frame(width: d, height: d).padding(3) }
}
/// Размер приходит снаружи, чтобы виджет можно было показать и внутри самой программы
struct Sized<C: View>: View { @ViewBuilder let make: (WidgetFamily) -> C; @Environment(\.widgetFamily) private var f; var body: some View { make(f) } }
struct BuildsWidget: Widget { var body: some WidgetConfiguration { StaticConfiguration(kind: "builds", provider: Source()) { m in Sized { BuildsView(m: m, family: $0) } }.configurationDisplayName("Приложения").description("Что собирается сейчас и что готово. Сборку можно запустить прямо отсюда.").supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline]) } }
struct SignsWidget: Widget { var body: some WidgetConfiguration { StaticConfiguration(kind: "signs", provider: Source()) { m in Sized { SignsView(m: m, family: $0) } }.configurationDisplayName("Подписи").description("Сколько дней ещё будут открываться ваши приложения.").supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular]) } }
@available(iOS 18, *) struct BuildControl: ControlWidget { var body: some ControlWidgetConfiguration { StaticControlConfiguration(kind: "build") { ControlWidgetButton(action: StartIntent()) { Label("Собрать", systemImage: "hammer.fill") } }.displayName("Собрать приложение").description("Запускает сборку последнего проекта.") } }

