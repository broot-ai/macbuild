import XCTest

/// Проходит сценарий из JSON: нажимает, печатает, проверяет текст и снимает экран.
final class FlowTests: XCTestCase {
    private let env = ProcessInfo.processInfo.environment
    private var app: XCUIApplication!
    private var folder: URL { URL(fileURLWithPath: env["VM_OUT"]!) }
    private var results: [[String: Any]] = []
    private var shots = 1

    private func find(_ text: String) -> XCUIElement {
        let exact = NSPredicate(format: "label ==[c] %@ OR identifier == %@ OR placeholderValue ==[c] %@ OR title ==[c] %@", text, text, text, text)
        let part = NSPredicate(format: "label CONTAINS[c] %@ OR placeholderValue CONTAINS[c] %@", text, text)
        let all = app.descendants(matching: .any)
        for query in [app.buttons.matching(exact), all.matching(exact), all.matching(part)] {
            let hit = query.allElementsBoundByIndex.prefix(8).first { $0.exists && $0.isHittable }
            if let hit { return hit }
        }
        return all.matching(part).firstMatch
    }

    private func wait(_ text: String, seconds: TimeInterval = 8) -> XCUIElement? {
        let end = Date().addingTimeInterval(seconds)
        repeat {
            let element = find(text)
            if element.exists { return element }
            Thread.sleep(forTimeInterval: 0.4)
        } while Date() < end
        return nil
    }

    private func shot() -> String {
        shots += 1
        let name = "\(shots).png"
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: folder.appendingPathComponent(name))
        return name
    }

    private func run(_ step: [String: Any]) -> String? {
        if let text = step["tap"] as? String {
            guard let element = wait(text) else { return "Не нашли на экране «\(text)»" }
            if element.isHittable { element.tap() } else { element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
        } else if let text = step["type"] as? String {
            let focused = app.descendants(matching: .any).matching(NSPredicate(format: "hasKeyboardFocus == true")).firstMatch
            if !focused.waitForExistence(timeout: 2) {
                let field = app.descendants(matching: .any).matching(NSPredicate(format: "elementType IN %@", [49, 50, 52, 45])).firstMatch
                guard field.exists else { return "Нет поля для ввода текста" }
                field.tap()
            }
            app.typeText(text)
        } else if let text = step["see"] as? String {
            if wait(text) == nil { return "На экране нет «\(text)»" }
        } else if let text = step["gone"] as? String {
            Thread.sleep(forTimeInterval: 1)
            if find(text).exists { return "«\(text)» всё ещё на экране" }
        } else if let side = step["swipe"] as? String {
            switch side { case "down": app.swipeDown(); case "left": app.swipeLeft(); case "right": app.swipeRight(); default: app.swipeUp() }
        } else if let seconds = step["wait"] as? Double {
            Thread.sleep(forTimeInterval: min(max(seconds, 0), 15))
        } else if step["back"] != nil {
            let button = app.navigationBars.buttons.firstMatch
            guard button.exists else { return "Кнопки «Назад» нет" }
            button.tap()
        }
        return app.state == .notRunning ? "Приложение закрылось" : nil
    }

    private func screenText() -> String {
        var lines: [String] = []
        for element in app.descendants(matching: .any).allElementsBoundByIndex.prefix(400) {
            let label = element.label, value = (element.value as? String) ?? ""
            if label.isEmpty && value.isEmpty { continue }
            let kind: String
            switch element.elementType {
            case .button: kind = "кнопка"; case .staticText: kind = "текст"; case .textField, .secureTextField, .searchField, .textView: kind = "поле"
            case .switch, .toggle: kind = "переключатель"; case .image: kind = "картинка"; case .link: kind = "ссылка"; case .navigationBar: kind = "заголовок"; case .tab: kind = "вкладка"
            default: continue
            }
            let line = "\(kind): \(label)\(value.isEmpty || value == label ? "" : " = \(value)")"
            if !lines.contains(line) { lines.append(line) }
        }
        return lines.joined(separator: "\n")
    }

    func testFlow() throws {
        continueAfterFailure = true
        app = XCUIApplication(bundleIdentifier: env["VM_BUNDLE"]!)
        addUIInterruptionMonitor(withDescription: "system") { alert in
            for name in ["Allow", "OK", "Разрешить", "Allow While Using App"] where alert.buttons[name].exists { alert.buttons[name].tap(); return true }
            return false
        }
        app.launch()
        _ = app.wait(for: .runningForeground, timeout: 20)
        Thread.sleep(forTimeInterval: 1.5)
        let steps = (try? JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: env["VM_FLOW"]!)))) as? [[String: Any]] ?? []
        for step in steps {
            if step["shot"] != nil { Thread.sleep(forTimeInterval: 0.7); results.append(["ok": true, "shot": shot()]); continue }
            let problem = run(step)
            Thread.sleep(forTimeInterval: 0.5)
            if let problem { results.append(["ok": false, "error": problem, "shot": shot()]); break }
            results.append(["ok": true])
        }
        if app.state != .notRunning {
            if (results.last?["shot"] as? String) == nil { results.append(["ok": true, "end": true, "shot": shot()]) }
            try? screenText().write(to: folder.appendingPathComponent("screen.txt"), atomically: true, encoding: .utf8)
        }
        try JSONSerialization.data(withJSONObject: results).write(to: folder.appendingPathComponent("flow.json"))
    }
}
