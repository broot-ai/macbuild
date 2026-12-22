import UIKit
import WebKit
import UniformTypeIdentifiers

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool { true }

    func application(_ application: UIApplication,
                     configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: nil, sessionRole: session.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = WebController()
        window.makeKeyAndVisible()
        self.window = window
    }
}

/// Отдаёт файлы сайта, которые лежат внутри приложения.
final class LocalFiles: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.bundleURL.appendingPathComponent("www").standardizedFileURL

    private func file(_ path: String) -> URL? {
        let url = root.appendingPathComponent(path).standardizedFileURL
        guard url.path == root.path || url.path.hasPrefix(root.path + "/") else { return nil }
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDir) else { return nil }
        if !isDir.boolValue { return url }
        let index = url.appendingPathComponent("index.html")
        return FileManager.default.fileExists(atPath: index.path) ? index : nil
    }

    private func resolve(_ path: String) -> URL? {
        if let found = file(path) ?? file(path + ".html") { return found }
        // Сайт мог быть собран для адреса вида /имя-проекта/
        let parts = path.split(separator: "/")
        if parts.count > 1, let found = file(parts.dropFirst().joined(separator: "/")) { return found }
        // Адрес страницы внутри приложения, а не файл
        return (path as NSString).pathExtension.isEmpty ? file("index.html") : nil
    }

    private func mime(_ url: URL) -> String {
        switch url.pathExtension.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "map", "webmanifest": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "wasm": return "application/wasm"
        default: return UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        }
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let found = resolve(url.path)
        let data = found.flatMap { try? Data(contentsOf: $0) }
        let headers = ["Content-Type": found.map(mime) ?? "text/plain",
                       "Content-Length": String(data?.count ?? 0)]
        guard let response = HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200,
                                             httpVersion: "HTTP/1.1", headerFields: headers) else { return }
        task.didReceive(response)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

final class WebController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView!
    private let problem = UIStackView()
    private var toured = false
    private let start = URL(string: Bundle.main.object(forInfoDictionaryKey: "MBStartURL") as? String ?? "")
        ?? URL(string: "app://localhost/")!

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.setURLSchemeHandler(LocalFiles(), forURLScheme: "app")
        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        view.addSubview(web)
        setUpProblem()
        load()
    }

    private func setUpProblem() {
        let label = UILabel()
        label.text = "Не удалось открыть страницу. Проверьте интернет."
        label.numberOfLines = 0
        label.textAlignment = .center
        let button = UIButton(type: .system)
        button.setTitle("Повторить", for: .normal)
        button.addAction(UIAction { [weak self] _ in self?.load() }, for: .touchUpInside)
        problem.axis = .vertical
        problem.spacing = 16
        problem.isHidden = true
        problem.addArrangedSubview(label)
        problem.addArrangedSubview(button)
        problem.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(problem)
        NSLayoutConstraint.activate([
            problem.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            problem.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 32),
            problem.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -32)
        ])
    }

    private func load() {
        problem.isHidden = true
        web.isHidden = false
        web.load(URLRequest(url: start))
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let code = (error as NSError).code
        if code == NSURLErrorCancelled || code == 102 { return }
        web.isHidden = true
        problem.isHidden = false
    }

    /// Во время съёмки экрана приложение само прокручивает страницу.
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard !toured, ProcessInfo.processInfo.arguments.contains("-MBTour") else { return }
        toured = true
        let js = "setTimeout(function(){window.scrollTo({top:(document.documentElement.scrollHeight-innerHeight)/2,behavior:'smooth'})},9000);" +
                 "setTimeout(function(){window.scrollTo({top:document.documentElement.scrollHeight,behavior:'smooth'})},14000);0"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return decisionHandler(.allow) }
        let isWeb = ["http", "https"].contains(scheme)
        let isInner = ["app", "about", "blob", "data"].contains(scheme)
        let leaves = isWeb && action.navigationType == .linkActivated && url.host != start.host
        if leaves || (!isWeb && !isInner) {
            UIApplication.shared.open(url)
            return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if url.host == start.host { webView.load(action.request) } else { UIApplication.shared.open(url) }
        }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Отмена", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
}
