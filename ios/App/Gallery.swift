#if DEBUG
import SwiftUI
import WidgetKit

/// Все размеры виджетов на одном экране: так их видно на снимках проверки
struct WidgetWall: View {
    private let m = Moment(date: .now, snap: Snapshot.load() ?? Source.demo), d = Moment(date: .now, snap: Source.demo)
    private func card<V: View>(_ w: CGFloat, _ h: CGFloat, _ v: V) -> some View { v.padding(16).frame(width: w, height: h).background(Color(.systemBackground), in: RoundedRectangle(cornerRadius: 26, style: .continuous)) }
    var body: some View { ScrollView { VStack(spacing: 16) {
        HStack(spacing: 16) { card(170, 170, BuildsView(m: d, family: .systemSmall)); card(170, 170, SignsView(m: d, family: .systemSmall)) }
        card(364, 170, BuildsView(m: d, family: .systemMedium)); card(364, 170, SignsView(m: d, family: .systemMedium))
        card(364, 382, BuildsView(m: m, family: .systemLarge))
    }.padding(.vertical, 70).frame(maxWidth: .infinity) }.background(Color.gray.opacity(0.35)).ignoresSafeArea() }
}
#endif
