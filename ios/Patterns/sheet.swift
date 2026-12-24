import SwiftUI

struct SheetDemo: View {
    @State private var open = false
    @State private var delivery = true
    @State private var price = 40.0

    var body: some View {
        VStack(spacing: 18) {
            RoundedRectangle(cornerRadius: 24, style: .continuous).fill(.blue.gradient).frame(height: 190)
                .overlay { Image(systemName: "headphones").font(.system(size: 72)).foregroundStyle(.white) }
            Text("Наушники").font(.title2.bold()).frame(maxWidth: .infinity, alignment: .leading)
            Spacer()
            Button { open = true } label: { Text("Фильтры").frame(maxWidth: .infinity) }
                .buttonStyle(.borderedProminent).controlSize(.large)
        }
        .padding(20)
        .sheet(isPresented: $open) {
            Form {
                Toggle("Только с доставкой", isOn: $delivery)
                Section("Цена до \(Int(price)) тысяч") { Slider(value: $price, in: 1...100) }
                Button("Показать") { open = false }
            }
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
    }
}
