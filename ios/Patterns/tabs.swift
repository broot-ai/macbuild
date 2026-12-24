import SwiftUI

struct TabBarDemo: View {
    var body: some View {
        TabView {
            screen("Главная", "house.fill", .blue).tabItem { Label("Главная", systemImage: "house.fill") }
            screen("Поиск", "magnifyingglass", .orange).tabItem { Label("Поиск", systemImage: "magnifyingglass") }
            screen("Профиль", "person.crop.circle.fill", .green).tabItem { Label("Профиль", systemImage: "person.crop.circle.fill") }
        }
    }

    private func screen(_ title: String, _ icon: String, _ color: Color) -> some View {
        VStack(spacing: 14) {
            Image(systemName: icon).font(.system(size: 52)).foregroundStyle(color)
            Text(title).font(.title2.bold())
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.systemGroupedBackground))
    }
}
