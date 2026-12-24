import SwiftUI

struct CarouselDemo: View {
    private let places: [(name: String, icon: String, color: Color)] = [
        ("Горы", "mountain.2.fill", .indigo), ("Море", "water.waves", .teal), ("Лес", "tree.fill", .green)
    ]
    @State private var page = 0

    var body: some View {
        VStack(spacing: 20) {
            TabView(selection: $page) {
                ForEach(places.indices, id: \.self) { i in
                    RoundedRectangle(cornerRadius: 28, style: .continuous).fill(places[i].color.gradient)
                        .overlay(alignment: .bottomLeading) { Text(places[i].name).font(.largeTitle.bold()).padding(24) }
                        .overlay { Image(systemName: places[i].icon).font(.system(size: 80)) }
                        .foregroundStyle(.white)
                        .padding(.horizontal, 20)
                        .tag(i)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            HStack(spacing: 8) {
                ForEach(places.indices, id: \.self) { i in
                    Capsule().fill(i == page ? Color.accentColor : Color(.systemGray4)).frame(width: i == page ? 24 : 8, height: 8)
                }
            }
            .animation(.spring(), value: page)
            .accessibilityHidden(true)
        }
        .padding(.vertical, 24)
    }
}
