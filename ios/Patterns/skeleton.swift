import SwiftUI

struct SkeletonDemo: View {
    @State private var loading = true

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 12) {
                Image(systemName: "person.crop.circle.fill").font(.system(size: 46)).foregroundStyle(.blue)
                VStack(alignment: .leading) {
                    Text("Анна Морозова").font(.headline)
                    Text("Вчера вечером").foregroundStyle(.secondary)
                }
            }
            RoundedRectangle(cornerRadius: 20, style: .continuous).fill(loading ? AnyShapeStyle(Color(.systemGray5)) : AnyShapeStyle(Color.orange.gradient)).frame(height: 190)
            Text("Дошли до вершины к закату. Ветер сильный, но вид того стоил.")
            Spacer()
            Button("Загрузить снова") { loading = true }.unredacted().disabled(loading)
        }
        .padding(20)
        .redacted(reason: loading ? .placeholder : [])
        .modifier(Shimmer(on: loading))
        .task(id: loading) {
            guard loading else { return }
            try? await Task.sleep(nanoseconds: 2_200_000_000)
            withAnimation { loading = false }
        }
    }
}

/// Светлая полоса бежит по серым заглушкам
struct Shimmer: ViewModifier {
    let on: Bool
    @State private var x: CGFloat = -1
    @Environment(\.accessibilityReduceMotion) private var still

    func body(content: Content) -> some View {
        content.overlay {
            if on && !still {
                GeometryReader { area in
                    LinearGradient(colors: [.clear, .white.opacity(0.55), .clear], startPoint: .leading, endPoint: .trailing)
                        .frame(width: area.size.width * 0.6)
                        .offset(x: x * area.size.width * 1.3)
                        .onAppear { x = -1; withAnimation(.linear(duration: 1.3).repeatForever(autoreverses: false)) { x = 1 } }
                }
                .mask(content)
                .allowsHitTesting(false)
            }
        }
    }
}
