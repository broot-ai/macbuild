import Foundation
// Логика инструментов без экранов: swiftc ios/App/Kit.swift ios/App/Inspect.swift test/kit/main.swift
struct Oops: LocalizedError { let text: String; let code: Int; var errorDescription: String? { text } }
var bad = 0
func ok(_ n: String, _ v: Bool, _ got: @autoclosure () -> Any = "") { if !v { bad += 1; print("ПЛОХО", n, got()) } }
func fails(_ s: String) -> JSON.Bad? { do { _ = try JSON.parse(s); return nil } catch { return error as? JSON.Bad } }
// JSON
let j = try JSON.parse(#"{"id":1,"user_name":"Аня \u0041\ud83d\ude00","tags":["a",null],"price":2.5,"items":[{"id":1,"class":"x"},{"id":2}],"ok":true,"no":null}"#)
let again = try JSON.parse(j.pretty()); ok("круг", again == j); ok("эмодзи", j.pretty().contains("Аня A😀"), j.pretty())
let e1 = fails("{\n  \"a\": 1,\n}"); ok("запятая", e1?.line == 3 && e1!.what.contains("запятая"), e1 as Any)
let e2 = fails("{\"a\": 1 \"b\": 2}"); ok("нет запятой", e2?.line == 1 && e2?.col == 9, e2 as Any)
ok("одинарные", fails("['a']")?.what.contains("двойные") == true); ok("хвост", fails("{} x") != nil); ok("пусто", fails("") != nil); ok("обрыв", fails("{\"a\":[1,2") != nil); ok("01", fails("01") != nil)
let m = try Make.models(j, root: "Response"); print(m)
ok("модели", m.contains("struct Response: Codable, Identifiable") && m.contains("let userName: String") && m.contains("case userName = \"user_name\"") && m.contains("let tags: [String?]") && m.contains("let items: [Item]") && m.contains("let `class`: String?") && m.contains("let price: Double") && m.contains("let no: String?"))
ok("разные виды", (try? Make.models(JSON.parse(#"{"a":[1,"b"]}"#))) == nil); ok("порядок", m.range(of: "let id")!.lowerBound < m.range(of: "let userName")!.lowerBound)
// заготовки
let y = Make.project(.init(name: "Имя \"к\"", bundle: "a.b", icon: true), Make.chosen(["camera": ""])); print(y)
ok("yml", y.contains("INFOPLIST_KEY_CFBundleDisplayName: \"Имя \\\"к\\\"\"") && y.contains("\n      ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon\n      MARKETING_VERSION") && y.contains("INFOPLIST_KEY_NSCameraUsageDescription: \"Камера"))
ok("bundle", Make.badBundle("app") && Make.badBundle("com.я.x") && !Make.badBundle("com.ivan.app-1")); ok("версия", Make.badVersion("1.0b") && !Make.badVersion("1.0.2"))
ok("магазин", Make.store(name: "Демо Android", sub: "", keys: "a, b,a,демо", promo: "", desc: "").count == 5, Make.store(name: "Демо Android", sub: "", keys: "a, b,a,демо", promo: "", desc: "").map(\.title)); ok("магазин ок", Make.store(name: "Далия", sub: "", keys: "", promo: "", desc: "").first?.level == .pass)
let c = Make.compare("/* x */\n\"a\" = \"Hi %@\";\n\"b\" = \"Yes\";\n// z\n\"c\" = \"Long text\";", "\"a\" = \"Привет %d\";\nоой\n\"c\" = \"Long text\";\n\"d\"=\"q\";"); ok("перевод", c.count == 5 && c[0].text.contains("Строка 2"), c.map { "\($0.title) \($0.text)" })
let d = Make.diff("a\nb\nc", "a\nx\nc\nd"); ok("разница", d.plus == 2 && d.minus == 1 && d.rows.map { String($0.kind) }.joined() == " -+ +", d)
// код
let sw = Look.swift("struct A {\nvar x = \"{\" // {\nfunc f() {\nswitch x {\ncase 1:\nprint(1)\ndefault: break\n}\n}\n}"); print(sw)
ok("отступы", sw == "struct A {\n    var x = \"{\" // {\n    func f() {\n        switch x {\n        case 1:\n            print(1)\n        default: break\n        }\n    }\n}\n", sw)
ok("журнал", Look.why("/a/B.swift:3:4: error: cannot find 'X' in scope").title == "Код использует то, чего нет"); ok("ошибки", Look.errors("a\nerror: x\nterror").count == 1)
ok("все правила", Look.rules.allSatisfy { (try? NSRegularExpression(pattern: $0.1)) != nil })
let cr = Look.crash("{\"app_name\":\"Dalia\",\"app_version\":\"1.0\"}\n{\"osVersion\":{\"train\":\"iPhone OS 27.3\"},\"exception\":{\"type\":\"EXC_BREAKPOINT\",\"signal\":\"SIGTRAP\"},\"asi\":{\"libswiftCore.dylib\":[\"Fatal error: Index out of range\"]},\"faultingThread\":0,\"threads\":[{\"triggered\":true,\"frames\":[{\"imageIndex\":0,\"imageOffset\":255,\"symbol\":\"main\"},{\"imageIndex\":0,\"imageOffset\":255}]}],\"usedImages\":[{\"name\":\"Dalia\"}]}")
ok("сбой ips", cr?.title == "Выход за пределы списка" && cr?.frames == ["Dalia  main", "Dalia  0xff"], cr as Any)
ok("сбой текст", Look.crash("Process:  App [1]\nException Type:  EXC_BAD_ACCESS (SIGSEGV)\n\nThread 0 Crashed:\n0  App  main\n1  B\n\nThread 1:\n0 c")?.frames.count == 2); ok("не сбой", Look.crash("привет") == nil)
ok("доступность", Look.access("Button { } label: {\n Image(\"x\")\n}\nText(\"a\").onTapGesture { }\n.frame(width: 20, height: 20)").map(\.level) == [.fail, .warn, .warn]); ok("контраст", abs(Look.contrast([1, 1, 1], [0, 0, 0]) - 21) < 0.01)
// архив
let z = ZipBox.pack([("a/б.txt", Data("привет".utf8)), ("c.bin", Data(repeating: 7, count: 5000))]), u = URL(fileURLWithPath: "/tmp/kit.zip"); try z.write(to: u); let b = try ZipBox(u)
let back = try b.read(b.items[0]); ok("свой zip", b.items.count == 2 && back == Data("привет".utf8)); let t = Process(); t.executableURL = URL(fileURLWithPath: "/usr/bin/unzip"); t.arguments = ["-tq", u.path]; try t.run(); t.waitUntilExit(); ok("unzip", t.terminationStatus == 0); ok("не zip", (try? ZipBox(Data([1, 2, 3]))) == nil)
ok("приватность", Privacy.check(["NSPrivacyAccessedAPITypes": [["NSPrivacyAccessedAPIType": Privacy.all[0].key, "NSPrivacyAccessedAPITypeReasons": ["CA92.1"]] as Dict]] as Dict, uses: [Privacy.all[0].key, Privacy.all[1].key]).map(\.level) == [.pass, .fail, .warn])
if CommandLine.arguments.count > 1 { let s = Date(), r = try Report(URL(fileURLWithPath: CommandLine.arguments[1])); for x in r.checks { print(x.level, x.title, "|", x.text) }; print(r.name, r.version, r.build, r.score, r.slices.map { "\($0.arch) \($0.platform) \($0.minOS) \($0.sdk) \($0.signed)" }, r.frameworks, r.extensions, r.icon?.count ?? 0, r.weight, "сек", Date().timeIntervalSince(s)); ok("своё приложение", r.bundle == "app.verifure.coder" && r.main?.arch == "arm64" && r.extensions == ["CoderVerifureWidgets.appex"]) }
print("ПРОБЛЕМ \(bad)"); exit(bad == 0 ? 0 : 1)
