import SwiftUI

struct ContentView: View {
    @State private var count = 0
    @State private var text = ""

    var body: some View {
        NavigationStack {
            VStack(spacing: 24) {
                Text("\(count)")
                    .font(.system(.largeTitle, design: .rounded, weight: .bold))
                    .contentTransition(.numericText())
                Button("Нажми меня") {
                    withAnimation { count += 1 }
                    print("Нажали \(count)")
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                TextField("Напишите что-нибудь", text: $text)
                    .textFieldStyle(.roundedBorder)
                    .padding(.horizontal)
            }
            .navigationTitle("Проверка")
        }
    }
}

#Preview {
    ContentView()
}
