import SwiftUI

@main
struct DemoApp: App {
    var body: some Scene {
        WindowGroup {
            NavigationStack {
                List(1..<30) { Text("Строка \($0)") }
                    .navigationTitle("Проверка VibeMac")
            }
        }
    }
}
