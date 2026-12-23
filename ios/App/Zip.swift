import Foundation
import Compression

/// Снимки экрана GitHub отдаёт одним ZIP. Читаем его сами, без сторонних библиотек
enum Zip {
    static func read(_ d: Data) throws -> [String: Data] {
        let b = [UInt8](d), bad = Oops(text: "Архив повреждён. Попробуйте ещё раз.", code: 0)
        func n(_ i: Int, _ k: Int) -> Int { guard i >= 0, i + k <= b.count else { return -1 }; return (0..<k).reduce(0) { $0 | Int(b[i + $1]) << (8 * $1) } }
        var e = b.count - 22; while e >= 0, n(e, 4) != 0x06054b50 { e -= 1 }; guard e >= 0 else { throw bad }
        var p = n(e + 16, 4), out: [String: Data] = [:]
        for _ in 0..<n(e + 10, 2) {
            guard n(p, 4) == 0x02014b50 else { throw bad }
            let how = n(p + 10, 2), packed = n(p + 20, 4), size = n(p + 24, 4), len = n(p + 28, 2), extra = n(p + 30, 2) + n(p + 32, 2), at = n(p + 42, 4)
            guard len >= 0, p + 46 + len <= b.count, size < 400_000_000 else { throw bad }
            let name = String(decoding: b[(p + 46)..<(p + 46 + len)], as: UTF8.self), from = at + 30 + n(at + 26, 2) + n(at + 28, 2); p += 46 + len + extra
            guard from >= 0, packed >= 0, from + packed <= b.count else { throw bad }; if name.hasSuffix("/") { continue }
            if how == 0 { out[name] = Data(b[from..<(from + packed)]); continue }
            var to = [UInt8](repeating: 0, count: max(size, 1))
            let got = b.withUnsafeBufferPointer { s in compression_decode_buffer(&to, size, s.baseAddress! + from, packed, nil, COMPRESSION_ZLIB) }
            guard got == size else { throw bad }; out[name] = Data(to.prefix(size))
        }
        return out
    }
}
