import SwiftUI

// Внутри приложения цвета системные, поэтому светлая и тёмная темы выглядят как у самой iOS. Золото осталось на экране входа
extension Color {
    static let gold = Color(red: 0.922, green: 0.812, blue: 0.655), night = Color(red: 0.039, green: 0.039, blue: 0.047), onGold = Color(red: 0.09, green: 0.07, blue: 0.04)
    static let tone = Color.blue, ground = Color(.systemGroupedBackground), card = Color(.secondarySystemGroupedBackground), good = Color.green, bad = Color.red
}
extension ShapeStyle where Self == Color { static var gold: Color { Color.gold }; static var tone: Color { Color.tone }; static var card: Color { Color.card }; static var good: Color { Color.good }; static var bad: Color { Color.bad }; static var onGold: Color { Color.onGold } }
extension Status { var color: Color { switch self { case .success: .good; case .failure: .bad; case .running: .tone; case .queued: .orange; default: .secondary } } }
extension Font { static func show(_ s: CGFloat) -> Font { .system(size: UIFontMetrics(forTextStyle: .largeTitle).scaledValue(for: s), weight: .black).width(.compressed) } }

// Жидкое стекло есть с iOS 26. На старых системах тот же вид делаем обычным размытием
extension View {
    @ViewBuilder func glass(_ r: CGFloat = 24, tap: Bool = false, tint: Color? = nil) -> some View {
        let s = RoundedRectangle(cornerRadius: r, style: .continuous)
        if #available(iOS 26, *) { glassEffect(tap ? .regular.tint(tint).interactive() : .regular.tint(tint), in: s) }
        else { background(.ultraThinMaterial, in: s).background(tint ?? .clear, in: s).overlay(s.strokeBorder(.white.opacity(0.1))) }
    }
    @ViewBuilder func mainButton(gold: Bool = false) -> some View {
        let t = gold ? Color.gold : .tone, f = gold ? Color.onGold : .white
        if #available(iOS 26, *) { buttonStyle(.glassProminent).tint(t).foregroundStyle(f).controlSize(.large) } else { buttonStyle(.borderedProminent).tint(t).foregroundStyle(f).controlSize(.large).buttonBorderShape(.capsule) }
    }
    @ViewBuilder func softButton() -> some View {
        if #available(iOS 26, *) { buttonStyle(.glass).controlSize(.large) } else { buttonStyle(.bordered).controlSize(.large).buttonBorderShape(.capsule) }
    }
    @ViewBuilder func shrinkingTabs() -> some View { if #available(iOS 26, *) { tabBarMinimizeBehavior(.onScrollDown) } else { self } }
    @ViewBuilder func zoomSource(_ id: String, _ ns: Namespace.ID) -> some View { if #available(iOS 18, *) { matchedTransitionSource(id: id, in: ns) } else { self } }
    @ViewBuilder func zoomTo(_ id: String, _ ns: Namespace.ID) -> some View { if #available(iOS 18, *) { navigationTransition(.zoom(sourceID: id, in: ns)) } else { self } }
    func ground() -> some View { scrollContentBackground(.hidden).background { Color.ground.ignoresSafeArea() } }
    func panel() -> some View { padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Color.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) }
}
struct Glasses<C: View>: View { var gap: CGFloat = 12; @ViewBuilder let content: C; var body: some View { if #available(iOS 26, *) { GlassEffectContainer(spacing: gap) { content } } else { content } } }
/// Мягкий свет сверху: стеклу нужно что-то преломлять
struct Backdrop: View { var body: some View { ZStack { Color.night; RadialGradient(colors: [Color.gold.opacity(0.16), .clear], center: .init(x: 0.85, y: -0.05), startRadius: 10, endRadius: 460) }.ignoresSafeArea() } }
struct Mark: View {
    let s: Status?; var size: CGFloat = 42
    var body: some View {
        ZStack { Circle().fill((s?.color ?? .secondary).opacity(0.15))
            if s == .running { ProgressView().tint(.tone) } else { Image(systemName: s?.icon ?? "app.dashed").font(.system(size: size * 0.38, weight: .bold)).foregroundStyle(s?.color ?? .secondary) } }
            .frame(width: size, height: size).accessibilityHidden(true)
    }
}
/// iPhone владельца сервиса: рамка подстраивается под место, экран внутри ничего не обрезает
struct Phone<C: View>: View {
    /// На весь экран: рамка исчезает, а содержимое остаётся тем же самым, поэтому картинка не прерывается
    var full = false
    @ViewBuilder let content: C
    var body: some View {
        GeometryReader { g in
            let w = min(g.size.width, g.size.height * 536 / 1102), h = w * 1102 / 536
            ZStack { content.frame(width: full ? g.size.width : w * 0.914, height: full ? g.size.height : h * 0.966).background(.black).clipShape(RoundedRectangle(cornerRadius: full ? 0 : w * 0.126, style: .continuous)); Image("Frame").resizable().frame(width: w, height: h).scaleEffect(full ? 1.12 : 1).opacity(full ? 0 : 1).allowsHitTesting(false).accessibilityHidden(true) }
                .frame(width: full ? g.size.width : w, height: full ? g.size.height : h).position(x: g.size.width / 2, y: g.size.height / 2)
        }
    }
}
struct Empty_: View { let icon: String, title: String, text: String; var body: some View { ContentUnavailableView(title, systemImage: icon, description: Text(text)) } }
struct Tick: View { let since: Date; var body: some View { TimelineView(.periodic(from: .now, by: 1)) { _ in Text(Duration.seconds(max(0, Date.now.timeIntervalSince(since))).formatted(.time(pattern: since.timeIntervalSinceNow < -3600 ? .hourMinuteSecond : .minuteSecond))).monospacedDigit() } } }
struct CopyButton: View { let text: String; var title = "Скопировать"; @State private var ok = false
    var body: some View { Button { UIPasteboard.general.string = text; Buzz.good(); ok = true; Task { try? await Task.sleep(for: .seconds(2)); ok = false } } label: { Label(ok ? "Скопировано" : title, systemImage: ok ? "checkmark" : "doc.on.doc").contentTransition(.symbolEffect(.replace)) } } }
