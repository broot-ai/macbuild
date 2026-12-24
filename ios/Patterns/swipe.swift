import SwiftUI

struct SwipeDemo: View {
    struct Mail: Identifiable {
        let id = UUID()
        let from: String
        let text: String
        var read = false
        var flag = false
    }
    @State private var mails = [
        Mail(from: "Анна", text: "Встречаемся в семь"),
        Mail(from: "Банк", text: "Выписка за месяц"),
        Mail(from: "Доставка", text: "Курьер уже рядом"),
        Mail(from: "Магазин", text: "Ваш заказ собран")
    ]

    var body: some View {
        List {
            ForEach($mails) { $mail in
                HStack(spacing: 12) {
                    Circle().fill(mail.read ? Color.clear : .blue).frame(width: 10, height: 10)
                    VStack(alignment: .leading) {
                        Text(mail.from).font(.headline)
                        Text(mail.text).foregroundStyle(.secondary)
                    }
                    Spacer()
                    if mail.flag { Image(systemName: "flag.fill").foregroundStyle(.orange) }
                }
                .swipeActions(edge: .trailing) {
                    Button(role: .destructive) { delete(mail.id) } label: { Label("Удалить", systemImage: "trash") }
                    Button { mail.flag.toggle() } label: { Label("Флажок", systemImage: "flag") }.tint(.orange)
                }
                .swipeActions(edge: .leading) {
                    Button { mail.read.toggle() } label: { Label("Прочитано", systemImage: "envelope.open") }.tint(.blue)
                }
            }
        }
    }

    private func delete(_ id: UUID) {
        withAnimation { mails.removeAll { $0.id == id } }
    }
}
