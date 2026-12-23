import SwiftUI
import WidgetKit
import ActivityKit

@available(iOS 16.2, *) struct Bar: View {
    let s: BuildActivity.ContentState
    var body: some View {
        Group {
            if let p = s.part { ProgressView(value: min(1, max(0, p))) }
            else if s.phase == .running, s.eta > s.start { ProgressView(timerInterval: s.start...s.eta, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() } }
            else if s.phase == .queued { ProgressView(value: 0.03) }
            else { ProgressView(value: s.phase == .stopped ? 0 : 1) }
        }.tint(s.phase.color)
    }
}
@available(iOS 16.2, *) struct Clock: View {
    let s: BuildActivity.ContentState
    var body: some View {
        Group {
            if s.phase == .download, let p = s.part { Text(p, format: .percent.precision(.fractionLength(0))) }
            else if s.phase.busy { Text(timerInterval: s.start...s.start.addingTimeInterval(8 * 3600), countsDown: false) }
            else if let t = s.took { Text(Duration.seconds(t).formatted(.time(pattern: .minuteSecond))) }
        }.monospacedDigit().multilineTextAlignment(.trailing)
    }
}
@available(iOS 16.2, *) struct Ring: View {
    let s: BuildActivity.ContentState
    var body: some View {
        if let p = s.part { ProgressView(value: min(1, max(0, p))).progressViewStyle(.circular).tint(s.phase.color) }
        else if s.phase == .running, s.eta > s.start { ProgressView(timerInterval: s.start...s.eta, countsDown: false) { EmptyView() } currentValueLabel: { Image(systemName: s.phase.icon).font(.system(size: 8, weight: .bold)) }.progressViewStyle(.circular).tint(s.phase.color) }
        else { Image(systemName: s.phase.icon).font(.system(size: 14, weight: .bold)).foregroundStyle(s.phase.color) }
    }
}
struct Code: View { let name, step: String; var body: some View { VStack(spacing: 6) { Text(name).font(.system(size: 44, weight: .bold, design: .rounded)).monospacedDigit().tracking(6); Text(step).font(.subheadline).foregroundStyle(.secondary) }.frame(maxWidth: .infinity) } }
@available(iOS 16.2, *) struct IslandWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: BuildActivity.self) { c in
            if c.state.phase == .code { Code(name: c.attributes.name, step: c.state.step).padding(18) } else { VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 12) {
                    AppIcon(id: c.attributes.project, name: c.attributes.name, size: 46)
                    VStack(alignment: .leading, spacing: 2) { Text(c.attributes.name).font(.headline).lineLimit(1); Text(c.state.step).font(.subheadline).foregroundStyle(.secondary).lineLimit(1) }
                    Spacer(minLength: 8)
                    if c.state.phase.busy { Clock(s: c.state).font(.title3.weight(.medium)).frame(width: 84, alignment: .trailing) } else { Image(systemName: "\(c.state.phase.icon).circle.fill").font(.title).symbolRenderingMode(.hierarchical).foregroundStyle(c.state.phase.color) }
                }
                if c.state.phase.busy, c.state.phase != .live { Bar(s: c.state) }
                if c.state.phase == .ready { Link(destination: URL(string: "coderverifure://install/\(c.attributes.build)")!) { Text("Установить").font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity).padding(.vertical, 9).background(.blue, in: .capsule).foregroundStyle(.white) } }
            }.padding(16).widgetURL(c.attributes.link) }
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) {
                    if c.state.phase == .code { Code(name: c.attributes.name, step: c.state.step).padding(.bottom, 8) } else { VStack(spacing: 10) {
                        HStack(spacing: 12) {
                            AppIcon(id: c.attributes.project, name: c.attributes.name, size: 40)
                            VStack(alignment: .leading, spacing: 1) { Text(c.attributes.name).font(.headline); Text(c.state.step).font(.subheadline).foregroundStyle(.secondary) }.lineLimit(1)
                            Spacer(minLength: 8)
                            if c.state.phase.busy { Clock(s: c.state).font(.title2.weight(.medium)).foregroundStyle(c.state.phase.color).frame(width: 84, alignment: .trailing) } else { Image(systemName: "\(c.state.phase.icon).circle.fill").font(.title).foregroundStyle(c.state.phase.color) }
                        }
                        if c.state.phase.busy, c.state.phase != .live { Bar(s: c.state) }
                        switch c.state.phase {
                        case .queued, .running: if #available(iOS 17, *) { Button(intent: StopIntent(c.attributes.build)) { Text("Остановить").font(.subheadline.weight(.semibold)).foregroundStyle(.white).frame(maxWidth: .infinity).padding(.vertical, 8).background(.white.opacity(0.2), in: .capsule) }.buttonStyle(.plain) }
                        case .ready: wide("Установить", "coderverifure://install/\(c.attributes.build)", .blue)
                        case .live: wide("Открыть на весь экран", c.attributes.link.absoluteString, .blue)
                        case .failed: wide("Посмотреть причину", c.attributes.link.absoluteString, .red)
                        default: EmptyView()
                        }
                    }.padding(.horizontal, 4) }
                }
            } compactLeading: { if c.state.phase == .code { Image(systemName: "key.fill").foregroundStyle(.blue) } else { AppIcon(id: c.attributes.project, name: c.attributes.name, size: 23) } }
              compactTrailing: { if c.state.phase == .code { Text(c.attributes.name).font(.footnote.weight(.bold)).monospacedDigit() } else if c.state.phase == .queued { Clock(s: c.state).font(.footnote.weight(.semibold)).foregroundStyle(.orange).frame(maxWidth: 42) } else { Ring(s: c.state).frame(width: 22, height: 22) } }
              minimal: { Ring(s: c.state).frame(width: 22, height: 22) }
            .widgetURL(c.attributes.link).keylineTint(c.state.phase.color)
        }
    }
    private func wide(_ t: String, _ u: String, _ c: Color) -> some View { Link(destination: URL(string: u)!) { Text(t).font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity).padding(.vertical, 8).background(c.opacity(0.9), in: .capsule).foregroundStyle(.white) } }
}
