import SwiftUI

struct RefreshDemo: View {
    @State private var news = ["Открылась новая станция", "Выходные будут тёплыми", "Парк готовят к лету"]
    @State private var count = 0

    var body: some View {
        List {
            Section {
                ForEach(news, id: \.self) { Label($0, systemImage: "newspaper") }
            } footer: {
                Text("Потяните список вниз")
            }
        }
        .refreshable { await load() }
    }

    private func load() async {
        // Здесь будет запрос к вашему серверу
        try? await Task.sleep(nanoseconds: 1_200_000_000)
        count += 1
        withAnimation { news.insert("Свежая новость \(count)", at: 0) }
    }
}
