import Foundation
import Security

struct Oops: LocalizedError { let text: String; let code: Int; var errorDescription: String? { text } }

/// Ключ устройства лежит в связке ключей и не уходит в резервную копию
enum Vault {
    private static func base(_ k: String) -> [String: Any] { [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "coder-verifure", kSecAttrAccount as String: k] }
    static func read(_ k: String = "token") -> String? {
        #if DEBUG
        if k == "token", let t = ProcessInfo.processInfo.environment["CV_TOKEN"], !t.isEmpty { return t }
        #endif
        var q = base(k); q[kSecReturnData as String] = true; var r: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
    @discardableResult static func write(_ t: String?, _ k: String = "token") -> Bool {
        SecItemDelete(base(k) as CFDictionary); guard let t else { return true }
        var q = base(k); q[kSecValueData as String] = Data(t.utf8); q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }
}

enum API {
    static let site: URL = {
        #if DEBUG
        if let s = ProcessInfo.processInfo.environment["CV_SITE"], let u = URL(string: s) { return u }
        #endif
        return URL(string: "https://vibemac.brootai.workers.dev")!
    }()
    static var token: String? = Vault.read()
    static let net: URLSession = { let c = URLSessionConfiguration.default; c.httpCookieStorage = nil; c.httpShouldSetCookies = false; c.urlCache = nil; c.timeoutIntervalForRequest = 45; c.waitsForConnectivity = false; return URLSession(configuration: c) }()

    static func request(_ path: String) -> URLRequest {
        var r = URLRequest(url: URL(string: path, relativeTo: site)!.absoluteURL); if let token { r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }; return r
    }
    static func query(_ s: String) -> String { var ok = CharacterSet.alphanumerics; ok.insert(charactersIn: "-._~"); return s.addingPercentEncoding(withAllowedCharacters: ok) ?? "" }
    private static func check(_ d: Data?, _ r: URLResponse) throws {
        let code = (r as? HTTPURLResponse)?.statusCode ?? 0; if (200..<300).contains(code) { return }
        struct E: Decodable { let error: String? }
        throw Oops(text: d.flatMap { try? JSONDecoder().decode(E.self, from: $0) }?.error ?? "Сервис ответил ошибкой \(code). Попробуйте ещё раз.", code: code)
    }
    private static func send(_ r: URLRequest) async throws -> Data {
        do { let (d, x) = try await net.data(for: r); try check(d, x); return d }
        catch let e as URLError { if e.code == .cancelled { throw CancellationError() }; throw Oops(text: e.code == .timedOut ? "Сервис долго не отвечает. Попробуйте ещё раз." : "Нет связи с сервисом. Проверьте интернет. В России может понадобиться VPN.", code: 0) }
    }
    /// Списки помним на iPhone: с Loopback обычный VPN выключен, и сайт может не открыться
    private static let kept = ["/me", "/projects", "/builds", "/signs"]
    private static var shelf: URL { let d = URL.applicationSupportDirectory.appendingPathComponent("Saved"); try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true); return d }
    private static func slot(_ path: String) -> URL { shelf.appendingPathComponent(path.dropFirst() + ".json") }
    static func saved<T: Decodable>(_ path: String) -> T? { (try? Data(contentsOf: slot(path))).flatMap { try? JSONDecoder().decode(T.self, from: $0) } }
    static func forget() { try? FileManager.default.removeItem(at: shelf) }
    static func get<T: Decodable>(_ path: String) async throws -> T {
        var r = request("/api" + path); let keep = kept.contains(path); if keep { r.timeoutInterval = 20 }; let d = try await send(r), v: T = try decode(d)
        if keep, token != nil { try? d.write(to: slot(path), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]) }; return v
    }
    /// Включён ли Loopback: у него свой адрес внутри iPhone
    static var loopback: Bool { Native.networks().contains("inet 10.7.0.") }
    static func post<T: Decodable>(_ path: String, _ body: [String: Any?] = [:]) async throws -> T {
        var r = request("/api" + path); r.httpMethod = "POST"; r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try JSONSerialization.data(withJSONObject: body.mapValues { (v: Any?) -> Any in v ?? NSNull() }); return try decode(await send(r))
    }
    static func json<E: Encodable>(_ v: E) -> Any { (try? JSONSerialization.jsonObject(with: JSONEncoder().encode(v))) ?? NSNull() }
    static func upload<T: Decodable>(_ path: String, _ data: Data) async throws -> T {
        var r = request("/api" + path); r.httpMethod = "POST"; r.timeoutInterval = 180; r.setValue("application/zip", forHTTPHeaderField: "Content-Type"); r.httpBody = data; return try decode(await send(r))
    }
    static func data(_ path: String) async throws -> Data { var r = request("/api" + path); r.timeoutInterval = 180; return try await send(r) }
    private static func decode<T: Decodable>(_ d: Data) throws -> T {
        do { return try JSONDecoder().decode(T.self, from: d) } catch { print("decode", T.self, error); throw Oops(text: "Сервис ответил непонятно. Обновите приложение.", code: 0) }
    }
    /// Скачивает файл на диск и сообщает, сколько готово
    static func file(_ path: String, name: String, open: Bool = false, progress: @escaping @MainActor (Double) -> Void) async throws -> URL {
        let box = Loader(progress); let (url, r) = try await box.run(open ? URLRequest(url: URL(string: path)!) : request(path))
        if !(200..<300).contains((r as? HTTPURLResponse)?.statusCode ?? 0) { try check(try? Data(contentsOf: url), r) }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString); try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let clean = name.components(separatedBy: CharacterSet(charactersIn: "\\/:*?\"<>|")).joined(); let to = dir.appendingPathComponent(clean); try FileManager.default.moveItem(at: url, to: to); return to
    }
}
private final class Loader: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
    let tell: @MainActor (Double) -> Void; private var job: URLSessionDownloadTask?; var done: CheckedContinuation<(URL, URLResponse), Error>?
    init(_ t: @escaping @MainActor (Double) -> Void) { tell = t }
    func run(_ r: URLRequest) async throws -> (URL, URLResponse) {
        let s = URLSession(configuration: .ephemeral, delegate: self, delegateQueue: nil); defer { s.finishTasksAndInvalidate() }
        return try await withTaskCancellationHandler { try await withCheckedThrowingContinuation { done = $0; var q = r; q.timeoutInterval = 300; job = s.downloadTask(with: q); job?.resume(); if Task.isCancelled { job?.cancel() } } } onCancel: { job?.cancel() }
    }
    func urlSession(_ s: URLSession, downloadTask: URLSessionDownloadTask, didWriteData: Int64, totalBytesWritten n: Int64, totalBytesExpectedToWrite all: Int64) { if all > 0 { let v = Double(n) / Double(all), t = tell; Task { @MainActor in t(v) } } }
    func urlSession(_ s: URLSession, downloadTask t: URLSessionDownloadTask, didFinishDownloadingTo u: URL) {
        let keep = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        do { try FileManager.default.moveItem(at: u, to: keep); done?.resume(returning: (keep, t.response ?? URLResponse())) } catch { done?.resume(throwing: error) }; done = nil
    }
    func urlSession(_ s: URLSession, task: URLSessionTask, didCompleteWithError e: Error?) { if let e { done?.resume(throwing: (e as? URLError)?.code == .cancelled ? CancellationError() : Oops(text: "Файл не скачался. Проверьте интернет и попробуйте ещё раз.", code: 0)); done = nil } }
}
