import SafariServices
import SwiftUI
import UIKit
import WebKit

/// The website-style welcome page ("mamar. attendance") shown before sign-in.
/// It is bundled in the app (`Welcome/index.html`), so it opens instantly and works offline.
/// Sign in hands over to the employee web app's own ID + PIN screen; people who are signed in never see it.
struct WelcomeView: UIViewRepresentable {
    var onSignIn: (_ lang: String) -> Void
    var onLanguage: (_ lang: String) -> Void

    static let background = UIColor(red: 0x0D / 255, green: 0x10 / 255, blue: 0x1B / 255, alpha: 1)

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let ucc = config.userContentController
        ucc.add(WebContainer.WeakHandler(context.coordinator), name: "welcome")
        let lang = Lang.isArabic ? "ar" : "en"
        ucc.addUserScript(WKUserScript(source: "window.__uslLang = '\(lang)';", injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.isOpaque = false
        web.backgroundColor = Self.background
        web.scrollView.backgroundColor = Self.background
        web.scrollView.contentInsetAdjustmentBehavior = .never   // the page pads itself with env(safe-area-inset-*)
        web.scrollView.showsHorizontalScrollIndicator = false
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = false
        if let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Welcome") {
            web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        }
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) { context.coordinator.parent = self }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        var parent: WelcomeView
        init(_ parent: WelcomeView) { self.parent = parent }

        func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let m = message.body as? [String: Any], let op = m["op"] as? String else { return }
            let a = m["args"] as? [String: Any] ?? [:]
            let lang = (a["lang"] as? String) == "en" ? "en" : "ar"
            switch op {
            case "signin":
                UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                parent.onSignIn(lang)
            case "lang":
                parent.onLanguage(lang)
            case "open":
                if let s = a["url"] as? String, let url = URL(string: s), url.scheme == "https" { open(url) }
            case "haptic":
                if (a["kind"] as? String) == "select" { UISelectionFeedbackGenerator().selectionChanged() }
                else { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
            default: break
            }
        }

        // Only the bundled page loads here; any web link opens in an in-app Safari sheet.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { return decisionHandler(.cancel) }
            if url.isFileURL || url.scheme == "about" { return decisionHandler(.allow) }
            decisionHandler(.cancel)
            if url.scheme == "https" { open(url) }
        }

        private func open(_ url: URL) {
            let safari = SFSafariViewController(url: url)
            safari.preferredControlTintColor = UIColor(red: 1, green: 0x5B / 255, blue: 0x35 / 255, alpha: 1)
            let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
            guard var top = scene?.windows.first(where: { $0.isKeyWindow })?.rootViewController else {
                UIApplication.shared.open(url); return
            }
            while let next = top.presentedViewController { top = next }
            top.present(safari, animated: true)
        }
    }
}
