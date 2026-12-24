import SwiftUI

struct DialDemo: View {
    @State private var open = false
    @State private var last = "Нажмите на плюс"
    private let actions = [("Фото", "photo"), ("Заметка", "square.and.pencil"), ("Место", "mappin.and.ellipse")]

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            Text(last).foregroundStyle(.secondary).frame(maxWidth: .infinity, maxHeight: .infinity)
            if open {
                Color.black.opacity(0.18).ignoresSafeArea().onTapGesture { toggle() }.accessibilityHidden(true)
            }
            VStack(alignment: .trailing, spacing: 14) {
                if open {
                    ForEach(actions, id: \.0) { action in
                        Button { last = "Выбрано: \(action.0)"; toggle() } label: {
                            Label(action.0, systemImage: action.1).fontWeight(.medium)
                                .padding(.horizontal, 18).frame(height: 48)
                                .background(.regularMaterial, in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .transition(.scale(scale: 0.4, anchor: .bottomTrailing).combined(with: .opacity))
                    }
                }
                Button { toggle() } label: {
                    Image(systemName: "plus").font(.title2.weight(.semibold)).foregroundStyle(.white)
                        .rotationEffect(.degrees(open ? 45 : 0))
                        .frame(width: 60, height: 60).background(Color.accentColor, in: Circle())
                }
                .accessibilityLabel(open ? "Закрыть" : "Добавить")
            }
            .padding(20)
        }
    }

    private func toggle() { withAnimation(.spring(response: 0.35, dampingFraction: 0.75)) { open.toggle() } }
}
