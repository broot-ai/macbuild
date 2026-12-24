import SwiftUI

struct StepsDemo: View {
    @State private var step = 0
    @State private var name = ""
    @State private var city = "Москва"
    @State private var done = false
    private let titles = ["Как вас зовут?", "Ваш город", "Всё верно?"]

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            HStack(spacing: 6) {
                ForEach(titles.indices, id: \.self) { i in
                    Capsule().fill(i <= step ? Color.accentColor : Color(.systemGray5)).frame(height: 5)
                }
            }
            .accessibilityElement().accessibilityLabel("Шаг \(step + 1) из \(titles.count)")
            Text(titles[step]).font(.title.bold())
            Group {
                switch step {
                case 0: TextField("Имя", text: $name).textFieldStyle(.roundedBorder).textContentType(.givenName)
                case 1: Picker("Город", selection: $city) { ForEach(["Москва", "Казань", "Сургут"], id: \.self) { Text($0) } }.pickerStyle(.segmented)
                default: VStack(alignment: .leading, spacing: 8) { Text(name).font(.headline); Text(city).foregroundStyle(.secondary) }
                }
            }
            Spacer()
            HStack {
                if step > 0 { Button("Назад") { move(-1) }.controlSize(.large) }
                Button { step == 2 ? (done = true) : move(1) } label: { Text(step == 2 ? "Готово" : "Дальше").frame(maxWidth: .infinity) }
                    .buttonStyle(.borderedProminent).controlSize(.large)
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
        .padding(20)
        .alert("Анкета отправлена", isPresented: $done) { Button("Хорошо") { step = 0 } }
    }

    private func move(_ by: Int) { withAnimation(.easeInOut) { step += by } }
}
