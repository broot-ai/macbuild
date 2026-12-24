import SwiftUI

struct ToastDemo: View {
    @State private var message: String?
    @State private var saved = false

    var body: some View {
        VStack(spacing: 18) {
            RoundedRectangle(cornerRadius: 24, style: .continuous).fill(.pink.gradient).frame(height: 210)
                .overlay { Image(systemName: "photo").font(.system(size: 64)).foregroundStyle(.white) }
            Spacer()
            Button { saved.toggle(); show(saved ? "Добавлено в избранное" : "Убрано из избранного") } label: {
                Label(saved ? "В избранном" : "В избранное", systemImage: saved ? "heart.fill" : "heart").frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent).controlSize(.large)
        }
        .padding(20)
        .overlay(alignment: .top) {
            if let message {
                Label(message, systemImage: "checkmark.circle.fill")
                    .font(.subheadline.weight(.semibold))
                    .padding(.horizontal, 18).padding(.vertical, 12)
                    .background(.regularMaterial, in: Capsule())
                    .shadow(color: .black.opacity(0.15), radius: 12, y: 4)
                    .padding(.top, 12)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .task(id: message) {
            guard message != nil else { return }
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            if !Task.isCancelled { withAnimation { message = nil } }
        }
    }

    private func show(_ text: String) {
        withAnimation(.spring()) { message = text }
        UIAccessibility.post(notification: .announcement, argument: text)
    }
}
