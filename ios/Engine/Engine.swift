import SwiftUI
import CryptoKit
import CommonCrypto
import AVFoundation
import UserNotifications

// MARK: что движок показывает
struct EState: Decodable {
    struct Device: Decodable { let paired: Bool; let name: String; let udid: String; let model: String; let ios: String; let devmode: Bool?; let vpn: Bool?; let imported: String }
    struct Account: Decodable { let email: String; let team: String; let team_name: String; let free: Bool? }
    struct Custom: Decodable { let path: String; let name: String; let bundle_id: String; let version: String; let size: Int }
    struct Step: Decodable, Identifiable { let key: String; let title: String; let state: String; var id: String { key } }
    struct Guide: Decodable { let title: String; let steps: [String]; let action: [String]? }
    struct Done: Decodable { let title: String; let notes: [String]; let trust: Bool }
    struct Run: Decodable { let build: String; let name: String; let running: Bool; let steps: [Step]; let status: String; let progress: Int?; let error: String; let guide: Guide?; let done: Done? }
    struct Task_: Decodable { let tool: String; let title: String; let status: String; let progress: Int?; let running: Bool; let error: String; let result: String }
    struct Option: Decodable, Identifiable { let value: String; let text: String; var id: String { value } }
    struct Question: Decodable, Identifiable { let id: Int; let kind: String; let title: String; let message: String; let options: [Option]; let steps: [String]; let notes: [String]; let button: String; let email: String; let waiting: String? }
    struct Pairing: Decodable { let code: String? }
    struct App: Decodable, Identifiable { let bundle_id: String; let name: String; let version: String; let expires: Double; let refreshable: Bool; let original_id: String; var id: String { bundle_id }; var until: Date? { expires > 0 ? Date(timeIntervalSince1970: expires) : nil } }
    struct Mine: Decodable, Identifiable { let bundle_id: String; let original_id: String; let name: String; let version: String; let expires: Double; var id: String { bundle_id }; var until: Date { Date(timeIntervalSince1970: expires) } }
    struct Cert: Decodable, Identifiable { let serial: String; let name: String; let expires: Double; let current: Bool; var id: String { serial } }
    struct AppID: Decodable, Identifiable { let id: String; let identifier: String; let name: String; let expires: Double }
    struct Loopback: Decodable { let bound: Bool; let error: String? }
    struct Servers: Decodable { let chosen: String; let servers: [String] }
    let device: Device; let account: Account; let custom: Custom?; let run: Run; let task: Task_?; let question: Question?; let pairing: Pairing?
    let apps: [App]?; let certs: [Cert]?; let installed: [Mine]; let app_ids: [AppID]?; let self_pair: Bool; let lockdown_works: Bool; let busy: Bool; let loopback: Loopback; let anisette: Servers
}

/// Движок установки живёт внутри приложения: Swift говорит с ним запросами, а он сам связывается с iPhone и Apple
@MainActor final class Engine: ObservableObject {
    static let shared = Engine()
    @Published var state: EState?
    @Published var broken: String?
    @Published var ready = false
    @Published var problem: String?
    private var loop: Task<Void, Never>?
    private var watchers = 0
    private var held = false
    private var code: String?
    nonisolated private static let line = DispatchQueue(label: "engine", qos: .userInitiated, attributes: .concurrent)
    nonisolated private static let first: String? = {
        let b = Bundle.main.bundleURL, lib = URL.libraryDirectory.appendingPathComponent("Engine"), v = ProcessInfo.processInfo.operatingSystemVersion
        setenv("SIBOOT_HOME", lib.path, 1); setenv("SIBOOT_IOS", "\(v.majorVersion).\(v.minorVersion)", 0); setenv("CV_SELF", Bundle.main.bundleIdentifier ?? "", 1)
        guard let e = cv_start(b.appendingPathComponent("python").path, b.appendingPathComponent("py").path, URL.cachesDirectory.appendingPathComponent("py").path, { name, parts, count, size in Native.answer(name, parts, count, size) }) else { return nil }
        defer { free(e) }; return String(cString: e)
    }()
    private struct Reply<T: Decodable>: Decodable { let ok: Bool; let value: T?; let message: String? }

    func start() async { guard !ready, broken == nil else { return }; let e = await withCheckedContinuation { c in Self.line.async { c.resume(returning: Self.first) } }; if let e { broken = e } else { ready = true; await look() } }
    func ask<T: Decodable>(_ what: String, _ more: [String: Any] = [:]) async throws -> T? {
        await start(); if let broken { throw Oops(text: "Установщик не запустился: \(broken)", code: 0) }
        var q = more; q["do"] = what; let body = String(decoding: try JSONSerialization.data(withJSONObject: q), as: UTF8.self)
        let d: Data = await withCheckedContinuation { c in Self.line.async { guard let r = cv_call(body) else { return c.resume(returning: Data()) }; let d = Data(bytes: r, count: strlen(r)); free(r); c.resume(returning: d) } }
        guard let r = try? JSONDecoder().decode(Reply<T>.self, from: d) else { if let e = try? JSONDecoder().decode(Reply<Int>.self, from: d), !e.ok { throw Oops(text: e.message ?? "Не получилось", code: 0) }; throw Oops(text: "Установщик ответил непонятно.", code: 0) }
        if !r.ok { throw Oops(text: r.message ?? "Не получилось", code: 0) }; return r.value
    }
    /// Команда без ответа. Ошибку показываем на экране
    func go(_ what: String, _ more: [String: Any] = [:]) { Task { do { let _: Skip? = try await ask(what, more) } catch { problem = error.localizedDescription; Buzz.bad() }; await look(); keep() } }
    struct Skip: Decodable { init(from d: Decoder) throws {} }

    func look() async {
        guard ready, let s: EState = try? await ask("state") else { return }; state = s
        // Пока идёт работа, приложение не должно засыпать: человек уходит в «Настройки» и WireGuard
        if s.busy != held { held = s.busy; Awake.hold(s.busy) } else if held { Awake.check() }
        if s.pairing?.code != code { code = s.pairing?.code; if let code { Notify.code(code) } else { Notify.noCode() } }
    }
    /// Экран установщика открыт или идёт работа: обновляем состояние
    func watch(_ on: Bool) { watchers += on ? 1 : -1; if on { keep() } }
    func keep() { guard loop == nil else { return }; loop = Task { repeat { try? await Task.sleep(for: .milliseconds(state?.busy == true ? 350 : 1200)); await look() } while watchers > 0 || state?.busy == true; loop = nil } }

    var busy: Bool { state?.busy == true }
    var set: Bool { state?.device.paired == true && state?.account.email.isEmpty == false }
    func install(_ ipa: URL) async -> Bool { do { let _: EState.Custom? = try await ask("ipa", ["path": ipa.path]); let _: Skip? = try await ask("install"); await look(); keep(); return true } catch { problem = error.localizedDescription; Buzz.bad(); return false } }
    func answer(_ q: EState.Question, _ v: Any?) { go("answer", ["id": q.id, "value": v ?? NSNull()]) }
    /// Это приложение, если его ставил этот же установщик
    var me: EState.Mine? { state?.installed.first { $0.bundle_id == Bundle.main.bundleIdentifier } }
    func mine(_ bundle: String?) -> EState.Mine? { guard let bundle, !bundle.isEmpty else { return nil }; return state?.installed.first { $0.original_id.caseInsensitiveCompare(bundle) == .orderedSame } }
}
extension Notify {
    /// Код связки виден поверх «Настроек»
    static func code(_ c: String) { let n = UNMutableNotificationContent(); n.title = "Код: \(c)"; n.body = "Введите его в «Настройках»."; n.sound = .default; n.interruptionLevel = .timeSensitive; UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "pair", content: n, trigger: nil)); Island.code(c)
        #if DEBUG && targetEnvironment(simulator)
        try? c.write(toFile: "/tmp/cv-code", atomically: true, encoding: .utf8)
        #endif
    }
    static func noCode() { UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["pair"]); Island.code(nil) }
}

/// Тихий звук не даёт iOS остановить приложение, пока движок отвечает «Настройкам» и WireGuard
enum Awake {
    private static let lock = NSLock(); nonisolated(unsafe) private static var count = 0; nonisolated(unsafe) private static var player: AVAudioPlayer?
    static func hold(_ on: Bool) {
        lock.lock(); defer { lock.unlock() }; count = max(0, count + (on ? 1 : -1))
        if count > 0, player == nil {
            try? AVAudioSession.sharedInstance().setCategory(.playback, options: .mixWithOthers); try? AVAudioSession.sharedInstance().setActive(true)
            player = try? AVAudioPlayer(data: silence); player?.numberOfLoops = -1; player?.volume = 0.01; player?.play()
        } else if count == 0, let p = player { p.stop(); player = nil; try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
    }
    /// Звонок или другое приложение могли остановить звук: включаем снова
    static func check() { lock.lock(); defer { lock.unlock() }; if let p = player, !p.isPlaying { try? AVAudioSession.sharedInstance().setActive(true); p.play() } }
    /// Секунда тишины в WAV
    private static let silence: Data = {
        let n: UInt32 = 8000 * 2; var d = Data("RIFF".utf8); func u32(_ v: UInt32) { withUnsafeBytes(of: v.littleEndian) { d.append(contentsOf: $0) } }; func u16(_ v: UInt16) { withUnsafeBytes(of: v.littleEndian) { d.append(contentsOf: $0) } }
        u32(36 + n); d.append(Data("WAVEfmt ".utf8)); u32(16); u16(1); u16(1); u32(8000); u32(16000); u16(2); u16(16); d.append(Data("data".utf8)); u32(n); d.append(Data(count: Int(n))); return d
    }()
}

/// Объявляет Coder Verifure в сети официальным способом iOS (Bonjour). «Настройки» показывают такие имена в «Режиме разработчика»
final class Pairable: NSObject, NetServiceDelegate {
    nonisolated(unsafe) static let shared = Pairable()
    private(set) var state = "off"; private var service: NetService?
    func start(_ type: String, _ name: String, _ port: Int, _ txt: [String: String]) {
        stop(); state = "asked"; let s = NetService(domain: "local.", type: type + ".", name: name, port: Int32(port)); s.delegate = self; s.includesPeerToPeer = false
        s.setTXTRecord(NetService.data(fromTXTRecord: txt.mapValues { Data($0.utf8) })); s.schedule(in: .main, forMode: .common); s.publish(options: .noAutoRename); service = s
    }
    func stop() { service?.delegate = nil; service?.stop(); service = nil; state = "off" }
    func netServiceDidPublish(_ sender: NetService) { state = "on" }
    func netService(_ sender: NetService, didNotPublish e: [String: NSNumber]) { state = "error \(e[NetService.errorCode] ?? 0)" }
}

/// Ответы движку: криптография самой iOS, список сетей, открыть адрес
enum Native {
    static func answer(_ name: UnsafePointer<CChar>, _ parts: UnsafePointer<CVPart>, _ count: Int32, _ size: UnsafeMutablePointer<Int>) -> UnsafeMutablePointer<UInt8>? {
        let a = (0..<Int(count)).map { i in parts[i].size == 0 ? Data() : Data(bytes: parts[i].data, count: parts[i].size) }
        guard let r = try? run(String(cString: name), a) else { return nil }
        let m = malloc(max(1, r.count))!.assumingMemoryBound(to: UInt8.self); r.copyBytes(to: m, count: r.count); size.pointee = r.count; return m
    }
    struct Bad: Error {}
    static func run(_ op: String, _ a: [Data]) throws -> Data? {
        func need(_ n: Int) throws { if a.count != n { throw Bad() } }
        switch op {
        case "aes-enc", "aes-dec": try need(3); return try cbc(kCCAlgorithmAES, op == "aes-enc", a[0], a[1], a[2])
        case "des3-dec": try need(3); return try cbc(kCCAlgorithm3DES, false, a[0], a[1], a[2])
        case "gcm-seal": try need(4); let b = try AES.GCM.seal(a[2], using: SymmetricKey(data: a[0]), nonce: .init(data: a[1]), authenticating: a[3]); return b.ciphertext + b.tag
        case "gcm-open": try need(4); guard a[2].count >= 16 else { throw Bad() }; return try AES.GCM.open(.init(nonce: .init(data: a[1]), ciphertext: a[2].dropLast(16), tag: a[2].suffix(16)), using: SymmetricKey(data: a[0]), authenticating: a[3])
        case "chacha-seal": try need(4); let b = try ChaChaPoly.seal(a[2], using: SymmetricKey(data: a[0]), nonce: .init(data: a[1]), authenticating: a[3]); return b.ciphertext + b.tag
        case "chacha-open": try need(4); guard a[2].count >= 16 else { throw Bad() }; return try ChaChaPoly.open(.init(nonce: .init(data: a[1]), ciphertext: a[2].dropLast(16), tag: a[2].suffix(16)), using: SymmetricKey(data: a[0]), authenticating: a[3])
        case "ed-public": try need(1); return try Curve25519.Signing.PrivateKey(rawRepresentation: a[0]).publicKey.rawRepresentation
        case "ed-sign": try need(2); return try ed25519(a[0], a[1])
        case "x-public": try need(1); return try Curve25519.KeyAgreement.PrivateKey(rawRepresentation: a[0]).publicKey.rawRepresentation
        case "x-shared": try need(2); return try Curve25519.KeyAgreement.PrivateKey(rawRepresentation: a[0]).sharedSecretFromKeyAgreement(with: .init(rawRepresentation: a[1])).withUnsafeBytes { Data($0) }
        case "rsa-new": guard let k = SecKeyCreateRandomKey([kSecAttrKeyType: kSecAttrKeyTypeRSA, kSecAttrKeySizeInBits: 2048] as CFDictionary, nil), let d = SecKeyCopyExternalRepresentation(k, nil) else { throw Bad() }; return d as Data
        case "rsa-public": try need(1); guard let p = SecKeyCopyPublicKey(try rsa(a[0])), let d = SecKeyCopyExternalRepresentation(p, nil) else { throw Bad() }; return d as Data
        case "rsa-sign": try need(2); guard let s = SecKeyCreateSignature(try rsa(a[0]), .rsaSignatureMessagePKCS1v15SHA256, a[1] as CFData, nil) else { throw Bad() }; return s as Data
        case "app:net": return Data(networks().utf8)
        case "app:bonjour": guard let d = a.first, let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let type = o["type"] as? String, let name = o["name"] as? String, let port = o["port"] as? Int, let txt = o["txt"] as? [String: String] else { throw Bad() }
            DispatchQueue.main.async { Pairable.shared.start(type, name, port, txt) }; return Data("1".utf8)
        case "app:bonjour-state": return Data(DispatchQueue.main.sync { Pairable.shared.state }.utf8)
        case "app:bonjour-stop": DispatchQueue.main.async { Pairable.shared.stop() }; return Data()
        case "app:hold": Awake.hold(a.first == Data("1".utf8)); return Data()
        case "app:open": guard let s = a.first.flatMap({ String(data: $0, encoding: .utf8) }), let u = URL(string: s) else { return Data("0".utf8) }
            let done = DispatchSemaphore(value: 0); nonisolated(unsafe) var ok = false; DispatchQueue.main.async { UIApplication.shared.open(u) { ok = $0; done.signal() } }; _ = done.wait(timeout: .now() + 5); return Data((ok ? "1" : "0").utf8)
        default: throw Bad()
        }
    }
    /// CryptoKit добавляет к подписи случайность. Для связки это не важно: подпись остаётся правильной
    private static func ed25519(_ seed: Data, _ m: Data) throws -> Data { try Curve25519.Signing.PrivateKey(rawRepresentation: seed).signature(for: m) }
    private static func rsa(_ d: Data) throws -> SecKey { guard let k = SecKeyCreateWithData(d as CFData, [kSecAttrKeyType: kSecAttrKeyTypeRSA, kSecAttrKeyClass: kSecAttrKeyClassPrivate] as CFDictionary, nil) else { throw Bad() }; return k }
    private static func cbc(_ alg: Int, _ enc: Bool, _ k: Data, _ iv: Data, _ d: Data) throws -> Data {
        let block = alg == kCCAlgorithmAES ? 16 : 8; guard d.count % block == 0, iv.count == block, alg != kCCAlgorithm3DES || k.count == 24 else { throw Bad() }
        var out = Data(count: d.count + block), n = 0; let cap = out.count
        let s = out.withUnsafeMutableBytes { o in d.withUnsafeBytes { i in k.withUnsafeBytes { kk in iv.withUnsafeBytes { v in CCCrypt(CCOperation(enc ? kCCEncrypt : kCCDecrypt), CCAlgorithm(alg), 0, kk.baseAddress, k.count, v.baseAddress, i.baseAddress, d.count, o.baseAddress, cap, &n) } } } }
        guard s == kCCSuccess else { throw Bad() }; return out.prefix(n)
    }
    /// Сети iPhone теми же словами, что и команда ifconfig
    static func networks() -> String {
        var first: UnsafeMutablePointer<ifaddrs>?; guard getifaddrs(&first) == 0 else { return "" }; defer { freeifaddrs(first) }
        var order: [String] = [], head: [String: String] = [:], rows: [String: [String]] = [:]
        func text(_ p: UnsafeMutablePointer<sockaddr>?) -> String? { guard let p else { return nil }; var h = [CChar](repeating: 0, count: Int(NI_MAXHOST)); return getnameinfo(p, socklen_t(p.pointee.sa_len), &h, socklen_t(h.count), nil, 0, NI_NUMERICHOST) == 0 ? String(cString: h) : nil }
        for p in sequence(first: first, next: { $0?.pointee.ifa_next }) {
            guard let i = p?.pointee else { break }; let n = String(cString: i.ifa_name), f = Int32(bitPattern: i.ifa_flags)
            if head[n] == nil { order.append(n); head[n] = "\(n): flags=\(String(f, radix: 16))<" + [(IFF_UP, "UP"), (IFF_RUNNING, "RUNNING"), (IFF_POINTOPOINT, "POINTOPOINT"), (IFF_LOOPBACK, "LOOPBACK")].filter { f & $0.0 != 0 }.map(\.1).joined(separator: ",") + "> mtu 1500" }
            guard let a = i.ifa_addr else { continue }
            if a.pointee.sa_family == UInt8(AF_INET), let s = text(a) { var r = "\tinet \(s)"; if f & IFF_POINTOPOINT != 0, let d = text(i.ifa_dstaddr) { r += " --> \(d)" }; if let m = i.ifa_netmask { let v = m.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { UInt32(bigEndian: $0.pointee.sin_addr.s_addr) }; r += String(format: " netmask 0x%08x", v) }; if f & IFF_BROADCAST != 0, let b = text(i.ifa_dstaddr) { r += " broadcast \(b)" }; rows[n, default: []].append(r) }
            else if a.pointee.sa_family == UInt8(AF_INET6), let s = text(a) { rows[n, default: []].append("\tinet6 \(s) prefixlen 64") }
        }
        return order.map { ([head[$0]!] + (rows[$0] ?? [])).joined(separator: "\n") }.joined(separator: "\n") + "\n"
    }
}
