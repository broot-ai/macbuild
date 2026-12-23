import SwiftUI
import AVFoundation
import CoreMedia

/// Живой iPhone: видео H.264 с Mac рисует сама система, касания уходят обратно
@MainActor @Observable final class LiveRoom {
    var mac = false
    var picture = false
    var end: String?
    var until: Date?
    var log: [String] = []
    var closed = false
    var note: String?
    let layer = AVSampleBufferDisplayLayer()
    @ObservationIgnored private var ws: URLSessionWebSocketTask?; @ObservationIgnored private var format: CMVideoFormatDescription?
    @ObservationIgnored private var n = 0
    @ObservationIgnored private var epoch = 0
    @ObservationIgnored private var need = true
    @ObservationIgnored private var tries = 0
    @ObservationIgnored private var stop = false
    @ObservationIgnored private var turn = 0
    let id: String
    init(id: String) { self.id = id; layer.videoGravity = .resizeAspect; layer.backgroundColor = UIColor.black.cgColor }
    func open() {
        guard !stop else { return }; turn += 1; let my = turn; var r = API.request("/api/live/\(id)"); var c = URLComponents(url: r.url!, resolvingAgainstBaseURL: false)!; c.scheme = c.scheme == "http" ? "ws" : "wss"; r.url = c.url
        let w = API.net.webSocketTask(with: r); w.maximumMessageSize = 8_000_000; ws = w; w.resume()
        Task { [weak self] in
            while true {
                do { let m = try await w.receive(); guard let self, my == self.turn else { return }; self.tries = 0; switch m { case .data(let d): self.frame(d); case .string(let s): self.text(s); @unknown default: break } }
                catch { guard let self, my == self.turn, !self.stop else { return }; self.mac = false; self.picture = false; if w.closeCode.rawValue == 4001 { self.end = "Показ открыт на другом устройстве"; return }; self.tries += 1; if self.tries > 8 { self.end = self.end ?? "Связь потерялась"; return }; try? await Task.sleep(for: .milliseconds(min(800 * self.tries, 5000))); if my == self.turn { self.open() }; return }
            }
        }
    }
    func close() { stop = true; turn += 1; ws?.cancel(with: .goingAway, reason: nil) }
    func say(_ t: String, _ m: [String: Any] = [:]) { var b = m; b["t"] = t; guard let d = try? JSONSerialization.data(withJSONObject: b), let s = String(data: d, encoding: .utf8) else { return }; ws?.send(.string(s)) { _ in } }
    private func text(_ s: String) {
        guard let m = (try? JSONSerialization.jsonObject(with: Data(s.utf8))) as? [String: Any], let t = m["t"] as? String else { return }
        switch t {
        case "mac": mac = m["on"] as? Bool ?? false; if !mac { picture = false }
        case "new": n = 0; epoch = m["e"] as? Int ?? 0; need = true
        case "info": if let l = m["left"] as? Double { until = Date(timeIntervalSinceNow: l / 1000) }
        case "log": log = (log + (m["l"] as? [String] ?? [])).suffix(500)
        case "closed": closed = true
        case "note": note = m["s"] as? String
        case "end": end = m["why"] as? String ?? "Показ закончен"
        case "taken": end = "Показ открыт на другом устройстве"; close()
        default: break
        }
    }
    private func frame(_ d: Data) {
        n += 1; if n % 3 == 0 { say("ack", ["n": n, "e": epoch]) }; let b = Data(d.dropFirst())
        switch d.first {
        case 1: format = Self.describe([UInt8](b)); need = true
        case 2, 3:
            guard let f = format, !(need && d.first == 3) else { return }
            if layer.status == .failed || layer.requiresFlushToResumeDecoding { layer.flush(); if d.first == 3 { need = true; return } }
            need = false; var block: CMBlockBuffer?; guard CMBlockBufferCreateWithMemoryBlock(allocator: nil, memoryBlock: nil, blockLength: b.count, blockAllocator: nil, customBlockSource: nil, offsetToData: 0, dataLength: b.count, flags: kCMBlockBufferAssureMemoryNowFlag, blockBufferOut: &block) == noErr, let block else { return }
            _ = b.withUnsafeBytes { CMBlockBufferReplaceDataBytes(with: $0.baseAddress!, blockBuffer: block, offsetIntoDestination: 0, dataLength: b.count) }
            var sample: CMSampleBuffer?, size = b.count, time = CMSampleTimingInfo(duration: .invalid, presentationTimeStamp: CMClockGetTime(CMClockGetHostTimeClock()), decodeTimeStamp: .invalid)
            guard CMSampleBufferCreateReady(allocator: nil, dataBuffer: block, formatDescription: f, sampleCount: 1, sampleTimingEntryCount: 1, sampleTimingArray: &time, sampleSizeEntryCount: 1, sampleSizeArray: &size, sampleBufferOut: &sample) == noErr, let sample else { return }
            if let a = CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: true), CFArrayGetCount(a) > 0 { CFDictionarySetValue(unsafeBitCast(CFArrayGetValueAtIndex(a, 0), to: CFMutableDictionary.self), Unmanaged.passUnretained(kCMSampleAttachmentKey_DisplayImmediately).toOpaque(), Unmanaged.passUnretained(kCFBooleanTrue).toOpaque()) }
            layer.enqueue(sample); if !picture { picture = true; Buzz.good() }
        default: break
        }
    }
    private static func describe(_ b: [UInt8]) -> CMVideoFormatDescription? {
        guard b.count > 8 else { return nil }; var sets: [[UInt8]] = [], p = 5
        for pass in 0..<2 { guard p < b.count else { return nil }; let k = Int(b[p]) & (pass == 0 ? 0x1f : 0xff); p += 1; for _ in 0..<k { guard p + 2 <= b.count else { return nil }; let l = Int(b[p]) << 8 | Int(b[p + 1]); p += 2; guard p + l <= b.count else { return nil }; sets.append(Array(b[p..<(p + l)])); p += l } }
        guard sets.count >= 2 else { return nil }; let store = sets.map { s -> UnsafeMutablePointer<UInt8> in let m = UnsafeMutablePointer<UInt8>.allocate(capacity: s.count); m.initialize(from: s, count: s.count); return m }; defer { store.forEach { $0.deallocate() } }
        var out: CMFormatDescription?; let ptr = store.map { UnsafePointer($0) }
        guard CMVideoFormatDescriptionCreateFromH264ParameterSets(allocator: nil, parameterSetCount: sets.count, parameterSetPointers: ptr, parameterSetSizes: sets.map(\.count), nalUnitHeaderLength: Int32(b[4] & 3) + 1, formatDescriptionOut: &out) == noErr else { return nil }; return out
    }
}
struct LiveScreen: UIViewRepresentable {
    let room: LiveRoom
    func makeUIView(context: Context) -> Pad { Pad(room) }
    func updateUIView(_ v: Pad, context: Context) {}
    final class Pad: UIView {
        let room: LiveRoom; private var f: [UITouch] = [], two = false, edge = false, last = 0.0
        init(_ r: LiveRoom) { room = r; super.init(frame: .zero); isMultipleTouchEnabled = true; layer.addSublayer(r.layer); isAccessibilityElement = true; accessibilityLabel = "Экран iPhone"; accessibilityTraits = .allowsDirectInteraction }
        required init?(coder: NSCoder) { nil }
        override func layoutSubviews() { super.layoutSubviews(); CATransaction.begin(); CATransaction.setDisableActions(true); room.layer.frame = bounds; CATransaction.commit() }
        private func at(_ t: UITouch) -> (Double, Double) { let p = t.location(in: self), c = { (v: CGFloat) in (min(1, max(0, Double(v))) * 10000).rounded() / 10000 }; return (c(p.x / max(1, bounds.width)), c(p.y / max(1, bounds.height))) }
        private func one(_ k: String, _ t: UITouch) { let p = at(t); room.say("touch", edge ? ["k": k, "x": p.0, "y": p.1, "e": 3] : ["k": k, "x": p.0, "y": p.1]) }
        private func pinch(_ k: String) { guard f.count == 2 else { return }; let a = at(f[0]), b = at(f[1]); room.say("pinch", ["k": k, "x": a.0, "y": a.1, "x2": b.0, "y2": b.1]) }
        override func touchesBegan(_ t: Set<UITouch>, with e: UIEvent?) { for x in t where f.count < 2 { f.append(x); if f.count == 2 { one("end", f[0]); two = true; pinch("begin") } else { two = false; edge = at(x).1 > 0.965; one("begin", x) } } }
        override func touchesMoved(_ t: Set<UITouch>, with e: UIEvent?) { guard let x = t.first(where: f.contains), x.timestamp - last > 0.02 else { return }; last = x.timestamp; if two { pinch("move") } else { one("move", x) } }
        override func touchesEnded(_ t: Set<UITouch>, with e: UIEvent?) { for x in t where f.contains(x) { if two { pinch("end") } else { one("end", x) }; f.removeAll { $0 === x } } }
        override func touchesCancelled(_ t: Set<UITouch>, with e: UIEvent?) { touchesEnded(t, with: e) }
    }
}
struct LiveView: View {
    let id: String
    @Environment(Store.self) private var store; @Environment(\.scenePhase) private var phase; @Environment(\.dismiss) private var dismiss
    @State private var room: LiveRoom; @State private var b: Build?; @State private var typing = false; @State private var text = ""; @State private var more = false; @State private var journal = false; @State private var link = ""; @State private var dark = false; @State private var big = false; @State private var side = false
    init(id: String) { self.id = id; _room = State(initialValue: LiveRoom(id: id)) }
    var over: Bool { room.end != nil || b.map { !$0.status.active } ?? false }
    var ready: Bool { room.mac && room.picture && !over }
    var body: some View {
        VStack(spacing: 14) {
            Phone { ZStack { LiveScreen(room: room); if !ready { cover }; if ready, room.closed { Button { room.closed = false; room.say("again") } label: { VStack(alignment: .leading) { Text("Приложение закрылось").bold().foregroundStyle(.bad); Text("Нажмите, чтобы запустить снова") }.font(.footnote).padding(14) }.glass(18, tap: true).frame(maxHeight: .infinity, alignment: .top).padding(.top, 56) } } }
            Glasses(gap: 8) { HStack(spacing: 8) { key("Домой", "circle") { room.say("home") }; key("Текст", "keyboard") { typing = true }; key("Журнал", "text.alignleft") { journal = true }; key("Ещё", "ellipsis") { more = true } } }.disabled(!ready).opacity(ready ? 1 : 0.4)
        }.padding(.horizontal, 14).padding(.bottom, 8).background { Backdrop() }.navigationTitle(b?.name ?? "Живой iPhone").navigationBarTitleDisplayMode(.inline).toolbar(.hidden, for: .tabBar)
        .toolbar { ToolbarItem(placement: .primaryAction) { if ready, let u = room.until { TimelineView(.periodic(from: .now, by: 1)) { _ in Text(Duration.seconds(max(0, u.timeIntervalSinceNow)).formatted(.time(pattern: .minuteSecond))).monospacedDigit().foregroundStyle(u.timeIntervalSinceNow < 120 ? Color.gold : .secondary).accessibilityLabel("Осталось времени") } } }; ToolbarItem(placement: .primaryAction) { if !over { Button("Закончить") { finish() } } } }
        .task { await load(); if b?.status.active == true { room.open() }; while !Task.isCancelled, !over { try? await Task.sleep(for: .seconds(room.mac ? 30 : 6)); if !Task.isCancelled { await load() } } }
        .onDisappear { room.close() }.onChange(of: phase) { _, p in if p == .active, !room.mac, !over { room.open() } }.onChange(of: room.note) { _, n in if let n { store.note = n; room.note = nil } }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }.onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        .alert("Напечатать на iPhone", isPresented: $typing) { TextField("Текст", text: $text); Button("Вставить") { if !text.isEmpty { room.say("text", ["s": text]); text = "" } }; Button("Стереть символ") { room.say("key", ["k": "back"]) }; Button("Ввод") { room.say("key", ["k": "enter"]) }; Button("Отмена", role: .cancel) {} } message: { Text("Сначала нажмите на поле в приложении.") }
        .sheet(isPresented: $journal) { NavigationStack { ScrollView { LazyVStack(alignment: .leading, spacing: 4) { ForEach(room.log.indices, id: \.self) { Text(room.log[$0]).font(.footnote.monospaced()).textSelection(.enabled) } }.padding() }.overlay { if room.log.isEmpty { Empty_(icon: "text.alignleft", title: "Журнал пуст", text: "Здесь появится всё, что приложение пишет через print().") } }.navigationTitle("Журнал").navigationBarTitleDisplayMode(.inline) }.presentationDetents([.medium, .large]).presentationBackgroundInteraction(.enabled(upThrough: .medium)) }
        .sheet(isPresented: $more) { options }
    }
    private var cover: some View {
        VStack(spacing: 12) {
            if b?.status == .failure { Image(systemName: "exclamationmark.triangle.fill").font(.title).foregroundStyle(.bad); Text(b?.why?.title ?? "Не получилось").font(.headline); Text(b?.why?.text ?? "").font(.footnote).foregroundStyle(.secondary) }
            else if over { Image(systemName: "iphone.slash").font(.title).foregroundStyle(.secondary); Text(room.end ?? "Показ закончен").font(.headline); Text("Mac выключился. Данные приложения не сохранились.").font(.footnote).foregroundStyle(.secondary) }
            else { ProgressView().controlSize(.large).tint(.gold); Text(room.mac ? "Ждём картинку" : b?.status == .queued ? "Ждём свободный Mac" : b?.steps?.first { $0.status == "in_progress" }?.name ?? "Готовим Mac").font(.headline); if let b, !room.mac { HStack(spacing: 4) { Text("Прошло"); Tick(since: Date(ms: b.created)) }.font(.footnote).foregroundStyle(.secondary); Text("Обычно 5–12 минут. Можно закрыть: бот напишет.").font(.footnote).foregroundStyle(.secondary) } }
            if over, let p = store.project(b?.project) { Button("Включить снова") { Task { if let n = await store.start(p, live: true) { store.path.removeLast(); store.path.append(.live(n)) } } }.mainButton().controlSize(.regular) }
        }.multilineTextAlignment(.center).padding(24).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.card)
    }
    private func key(_ t: String, _ i: String, _ f: @escaping () -> Void) -> some View { Button { Buzz.tap(); f() } label: { VStack(spacing: 5) { Image(systemName: i).font(.title3).frame(height: 22); Text(t).font(.caption2.weight(.medium)).lineLimit(1).minimumScaleFactor(0.5) }.frame(maxWidth: .infinity).padding(.vertical, 11).contentShape(.rect) }.buttonStyle(.plain).glass(20, tap: true) }
    private var options: some View {
        NavigationStack { SwiftUI.Form {
            Section { Toggle("Тёмная тема", isOn: $dark).onChange(of: dark) { _, v in room.say("dark", ["on": v]) }; Toggle("Крупный текст", isOn: $big).onChange(of: big) { _, v in room.say("big", ["on": v]) }; Toggle("Горизонтально", isOn: $side).onChange(of: side) { _, v in room.say("turn", ["k": v ? "landscape_left" : "portrait"]) } }
            Section("Открыть ссылку") { TextField("https:// или myapp://", text: $link).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL); Button("Открыть") { room.say("link", ["u": link]); more = false }.disabled(!link.contains(":")) }
            Section("Где находится iPhone") { ForEach([("Москва", 55.7558, 37.6173), ("Санкт-Петербург", 59.9386, 30.3141), ("Нью-Йорк", 40.7128, -74.006), ("Токио", 35.6762, 139.6503)], id: \.0) { p in Button(p.0) { room.say("place", ["a": p.1, "o": p.2]) } } }
            Section { Button { room.closed = false; room.say("again"); more = false } label: { Label("Перезапустить приложение", systemImage: "arrow.clockwise") } }
        }.navigationTitle("Настройки iPhone").navigationBarTitleDisplayMode(.inline) }.presentationDetents([.medium, .large])
    }
    private func load() async { do { let n: Build = try await API.get("/builds/\(id)"); if b == nil { dark = n.sim?.dark ?? false; big = n.sim?.bigText ?? false }; b = n; store.put(n) } catch { if b == nil { store.fail(error) } } }
    private func finish() { if room.mac { room.say("end"); room.end = "Показ закончен" } else { Task { do { let _: Done = try await API.post("/builds/\(id)/cancel"); room.end = "Показ отменён" } catch { store.fail(error) } } } }
}
