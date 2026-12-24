import SwiftUI

/// Фото автора на весь экран. Тот же снимок iOS показывает, пока приложение запускается, поэтому перехода не видно
struct HeroPhoto: View { var body: some View { Color.night.overlay { Image("Hero").resizable().scaledToFill() }.clipped().ignoresSafeArea().accessibilityHidden(true) } }
struct Splash: ViewModifier {
    @State private var on = true; @Environment(\.accessibilityReduceMotion) private var still
    func body(content: Content) -> some View {
        content.overlay { if on { HeroPhoto().transition(still ? .opacity : .opacity.combined(with: .scale(scale: 1.06))) } }
            .task { try? await Task.sleep(for: .seconds(1.1)); withAnimation(.easeOut(duration: 0.55)) { on = false } }
    }
}
struct AboutPage: View {
    var body: some View {
        ScrollView { VStack(alignment: .leading, spacing: 0) {
            GeometryReader { g in let y = max(0, g.frame(in: .global).minY)
                Image("Hero").resizable().scaledToFill().frame(width: g.size.width, height: g.size.height + y, alignment: .center).clipped()
                    .overlay { LinearGradient(stops: [.init(color: .black.opacity(0.35), location: 0), .init(color: .clear, location: 0.3), .init(color: .clear, location: 0.6), .init(color: .black, location: 1)], startPoint: .top, endPoint: .bottom) }.offset(y: -y)
            }.frame(height: 560).accessibilityElement().accessibilityLabel("Автор Coder Verifure лежит среди десятков ноутбуков")
            VStack(alignment: .leading, spacing: 28) {
                Text("Своё приложение без своего Mac").font(.show(56)).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
                VStack(alignment: .leading, spacing: 18) {
                    Text("Сегодня приложение можно написать вместе с ИИ за вечер. А дальше стена: чтобы собрать его и поставить на iPhone, нужен Mac.")
                    Text("Я сделал Coder Verifure, чтобы этой стены не было. Он собирает ваш код на облачном Mac и ставит готовое приложение на iPhone.")
                    Text("Сервис бесплатный. Я сделал его не на продажу, а чтобы вы просто им пользовались.")
                }.font(.title3).lineSpacing(4).foregroundStyle(.white.opacity(0.88))
                HStack(spacing: 18) { Image("Author").resizable().scaledToFit().frame(width: 112).accessibilityHidden(true); VStack(alignment: .leading, spacing: 3) { Text("Автор Coder Verifure").font(.headline).foregroundStyle(.gold); Text("Делаю сервис для тех, кто пишет приложения вместе с ИИ.").font(.subheadline).foregroundStyle(.white.opacity(0.65)) } }
                Link(destination: URL(string: "https://t.me/verifure")!) { Label("Написать мне в Telegram", systemImage: "paperplane.fill").fontWeight(.semibold).frame(maxWidth: .infinity).padding(.vertical, 5) }.mainButton(gold: true)
                VStack(alignment: .leading, spacing: 16) {
                    fact("lock.fill", "Код лежит в вашем GitHub", "Пароль Apple ID уходит с iPhone прямо в Apple и нигде не хранится.")
                    fact("chevron.left.forwardslash.chevron.right", "Открытый код внутри", "Установщик работает на коде BariStore и siboot (MIT). Спасибо им и SideInstaller by FrizzleM.")
                    fact("info.circle.fill", "Версия \(Store.version) (\(Store.build))", "Независимый сервис, не связан с Apple и GitHub.")
                }
            }.padding(.horizontal, 24).padding(.bottom, 48).offset(y: -70).padding(.bottom, -70)
        }.frame(maxWidth: 640).frame(maxWidth: .infinity) }
        .background(Color.black.ignoresSafeArea()).ignoresSafeArea(edges: .top).foregroundStyle(.white).environment(\.colorScheme, .dark)
        .navigationTitle("О программе").navigationBarTitleDisplayMode(.inline).toolbarBackground(.hidden, for: .navigationBar).toolbarColorScheme(.dark, for: .navigationBar)
    }
    private func fact(_ i: String, _ t: String, _ s: String) -> some View { HStack(alignment: .top, spacing: 16) { Image(systemName: i).foregroundStyle(.gold).frame(width: 26).accessibilityHidden(true); VStack(alignment: .leading, spacing: 3) { Text(t).fontWeight(.semibold); Text(s).font(.subheadline).foregroundStyle(.white.opacity(0.65)) } } }
}
