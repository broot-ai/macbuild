import XCTest

final class Flow: XCTestCase {
    private var env: [String: String] { ProcessInfo.processInfo.environment }
    override func setUp() { continueAfterFailure = false; addUIInterruptionMonitor(withDescription: "система") { a in for t in ["Allow", "Разрешить", "OK"] where a.buttons[t].exists { a.buttons[t].tap(); return true }; return false } }
    private func start(_ more: [String: String]) -> XCUIApplication { let a = XCUIApplication(); a.launchEnvironment = ["CV_SITE": "http://localhost:8787", "CV_TOKEN": env["CV_TOKEN"] ?? ""].merging(more) { $1 }; a.launch(); return a }
    private func see(_ e: XCUIElement, _ s: TimeInterval = 20) { XCTAssertTrue(e.waitForExistence(timeout: s), "нет: \(e)") }

    func test1Code() {
        let a = start(["CV_PUSH": "code:\(env["CV_PROJECT"]!)"]); see(a.staticTexts["README.md"]); a.staticTexts["README.md"].tap()
        let t = a.textViews["Код"]; see(t); t.tap(); t.typeText("Правка из теста\n"); a.navigationBars.buttons.element(boundBy: 0).tap()
        let s = a.buttons["Сохранить и собрать"]; see(s); s.tap(); sleep(6); a.swipeDown(); see(a.buttons["Остановить"], 30)
    }
    func test2Settings() {
        let a = start(["CV_OPEN": "coderverifure://project/\(env["CV_PROJECT"]!)"]); let m = a.buttons["Ещё"]; see(m); m.tap(); a.buttons["Настройки"].tap()
        let f = a.textFields["Название"]; see(f); f.tap(); f.typeText("Ю"); a.buttons["Сохранить"].tap(); see(a.navigationBars.staticTexts.containing(NSPredicate(format: "label CONTAINS 'Ю'")).firstMatch)
    }
    func test3Tabs() {
        let a = start([:]); see(a.tabBars.buttons["Инструменты"]); a.tabBars.buttons["Инструменты"].tap(); see(a.staticTexts["Тексты доступов"]); a.staticTexts["Тексты доступов"].tap(); see(a.webViews.firstMatch); a.navigationBars.buttons.element(boundBy: 0).tap()
        a.tabBars.buttons["Профиль"].tap(); see(a.staticTexts["broot-ai"]); a.tabBars.buttons["Сборки"].tap(); see(a.navigationBars["Сборки"])
    }
    func test4Live() {
        let a = start(["CV_OPEN": "coderverifure://live/\(env["CV_LIVE"]!)"]); let h = a.buttons["Домой"]; see(h); let on = NSPredicate(format: "isEnabled == true"); wait(for: [expectation(for: on, evaluatedWith: h)], timeout: 25)
        let s = a.otherElements["Экран iPhone"].firstMatch; see(s); s.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).tap(); h.tap()
        a.buttons["Текст"].tap(); let f = a.textFields["Текст"]; see(f); f.tap(); f.typeText("Hi"); a.buttons["Вставить"].tap(); a.buttons["Ещё"].tap(); let d = a.switches["Тёмная тема"].firstMatch; see(d); d.switches.firstMatch.exists ? d.switches.firstMatch.tap() : d.tap(); sleep(1); a.swipeDown(velocity: .fast); sleep(1)
        // На весь экран: рамки и меню нет, жест от края остаётся у iPhone, кнопка возвращает обычный вид
        let w = a.buttons["Весь экран"]; if !w.isHittable { a.swipeDown(velocity: .fast); sleep(1) }; w.tap(); let k = a.buttons["Управление экраном"]; see(k); sleep(1); XCTAssertFalse(h.exists)
        XCTAssertGreaterThan(s.frame.height, a.frame.height - 2); XCTAssertGreaterThan(s.frame.width, a.frame.width - 2)
        s.coordinate(withNormalizedOffset: .init(dx: 0.01, dy: 0.4)).press(forDuration: 0.05, thenDragTo: s.coordinate(withNormalizedOffset: .init(dx: 0.9, dy: 0.4))); sleep(1); XCTAssertTrue(k.exists)
        s.coordinate(withNormalizedOffset: .init(dx: 0.25, dy: 0.25)).tap()
        let i = XCTAttachment(screenshot: a.screenshot()); i.lifetime = .keepAlways; add(i); k.tap(); let o = a.buttons["Обычный вид"]; see(o); o.tap(); see(h); XCTAssertFalse(k.exists)
    }
}
