import SwiftUI
import AppIntents

// Чего не было в iOS 16. На новых системах работает родное, на старых ближайшая замена
extension View {
    @ViewBuilder func change<V: Equatable>(of v: V, _ f: @escaping (V, V) -> Void) -> some View { if #available(iOS 17, *) { onChange(of: v) { f($0, $1) } } else { modifier(Changed(v: v, f: f)) } }
    @ViewBuilder func bigTitle() -> some View { if #available(iOS 17, *) { toolbarTitleDisplayMode(.inlineLarge) } else { self } }
    @ViewBuilder func swapIcon() -> some View { if #available(iOS 17, *) { contentTransition(.symbolEffect(.replace)) } else { self } }
    @ViewBuilder func snapping() -> some View { if #available(iOS 17, *) { scrollTargetBehavior(.viewAligned).scrollClipDisabled() } else { self } }
    @ViewBuilder func snapTarget() -> some View { if #available(iOS 17, *) { scrollTargetLayout() } else { self } }
    @ViewBuilder func behindSheet() -> some View { if #available(iOS 16.4, *) { presentationBackgroundInteraction(.enabled(upThrough: .medium)) } else { self } }
    @ViewBuilder func widgetBack() -> some View { if #available(iOS 17, *) { containerBackground(.background, for: .widget) } else { padding(16).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color(.systemBackground)) } }
}
private struct Changed<V: Equatable>: ViewModifier { let v: V; let f: (V, V) -> Void; @State private var old: V?
    func body(content: Content) -> some View { content.onAppear { if old == nil { old = v } }.onChange(of: v) { n in let o = old ?? n; old = n; f(o, n) } } }

struct Empty_: View {
    let icon: String, title: String, text: String
    var body: some View { VStack(spacing: 10) { Image(systemName: icon).font(.system(size: 44, weight: .medium)).foregroundStyle(.secondary).padding(.bottom, 6); Text(title).font(.title2.bold()); Text(text).font(.subheadline).foregroundStyle(.secondary) }.multilineTextAlignment(.center).padding(28).frame(maxWidth: .infinity, maxHeight: .infinity).accessibilityElement(children: .combine) }
}
