import SafariServices
import SwiftUI
import UIKit
import WebKit

/// State shared by the web view and the SwiftUI screen around it.
final class WebModel: ObservableObject {
    @Published var loaded = false
    @Published var offline = false
    @Published var background = Color("Paper")
    @Published var colorScheme: ColorScheme? = nil
    /// Whether an employee is signed in to the web app (it keeps its session in localStorage); see `sessionJS`.
    /// Remembered between launches so signed-in people go straight past the welcome page.
    @Published var signedIn: Bool = UserDefaults.standard.bool(forKey: "usl.signedIn") {
        didSet { UserDefaults.standard.set(signedIn, forKey: "usl.signedIn") }
    }
    weak var webView: WKWebView?

    /// While the welcome page covers the web app, Face ID sign-in waits until the employee taps Sign in.
    var welcomeShowing = !UserDefaults.standard.bool(forKey: "usl.signedIn") {
        didSet { if !welcomeShowing { let run = afterWelcome; afterWelcome = []; run.forEach { $0() } } }
    }
    var afterWelcome: [() -> Void] = []
    private var pendingLang: String?

    /// Switches the web app to the language picked on the welcome page (again once the page has loaded).
    func setLanguage(_ lang: String) {
        let l = lang == "en" ? "en" : "ar"
        UserDefaults.standard.set(l, forKey: "usl.lang")
        pendingLang = loaded ? nil : l
        applyLanguage(l)
    }

    func pageLoaded() {
        if let l = pendingLang { pendingLang = nil; applyLanguage(l) }
    }

    private func applyLanguage(_ l: String) {
        webView?.evaluateJavaScript("""
        (function (l) { try { localStorage.setItem('usl.lang', l); } catch (e) {}
          if (window.I18N && window.I18N.set) window.I18N.set(l); })('\(l)');
        """, completionHandler: nil)
    }

    func reload() {
        offline = false
        if let web = webView {
            if web.url == nil { web.load(URLRequest(url: Config.appURL)) } else { web.reload() }
        }
    }
}

/// The employee web app in a WKWebView, plus `window.UslNative` (see `bridgeJS`) which the web code uses for
/// native location, Face ID sign-in, check-out reminders, haptics and the status-bar colour.
struct WebContainer: UIViewRepresentable {
    @ObservedObject var model: WebModel

    func makeCoordinator() -> Coordinator { Coordinator(model: model) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true                 // the selfie camera preview plays inline
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()                    // keeps the sign-in between launches
        config.applicationNameForUserAgent = Config.userAgentSuffix

        let ucc = config.userContentController
        ucc.add(WeakHandler(context.coordinator), name: "usl")
        ucc.addUserScript(WKUserScript(source: Self.bridgeJS, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        ucc.addUserScript(WKUserScript(source: Self.sessionJS, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.allowsBackForwardNavigationGestures = false
        web.allowsLinkPreview = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        context.coordinator.webView = web
        model.webView = web
        web.load(URLRequest(url: Config.appURL))
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    /// Runs before the page's own scripts: defines window.UslNative and serves navigator.geolocation natively.
    static let bridgeJS = """
    (function () {
      if (window.UslNative) return;
      var seq = 0, pending = {};
      function call(op, args) {
        return new Promise(function (resolve) {
          var id = ++seq; pending[id] = resolve;
          try { window.webkit.messageHandlers.usl.postMessage({ id: id, op: op, args: args || {} }); }
          catch (e) { delete pending[id]; resolve(null); }
        });
      }
      window.__uslReply = function (id, value) { var f = pending[id]; delete pending[id]; if (f) f(value); };
      var wseq = 0, watches = {};
      window.__uslGeo = function (wid, fix, err) {
        var w = watches[wid]; if (!w) return;
        if (w.once) { delete watches[wid]; clearTimeout(w.timer); }
        if (err) { if (w.error) w.error({ code: err.code, message: err.message, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }); return; }
        if (w.success) w.success({ coords: { latitude: fix.lat, longitude: fix.lng, accuracy: fix.acc, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: fix.ts });
      };
      function start(success, error, opts, once) {
        var wid = ++wseq, w = watches[wid] = { success: success, error: error, once: once };
        if (once && opts && isFinite(opts.timeout)) {
          w.timer = setTimeout(function () {
            if (!watches[wid]) return;
            delete watches[wid]; call('geo.stop', { wid: wid });
            if (error) error({ code: 3, message: 'Timeout expired', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
          }, opts.timeout);
        }
        call('geo.start', { wid: wid, once: once, maxAge: (opts && opts.maximumAge) || 0 });
        return wid;
      }
      var geo = {
        getCurrentPosition: function (s, e, o) { start(s, e, o, true); },
        watchPosition: function (s, e, o) { return start(s, e, o, false); },
        clearWatch: function (wid) { delete watches[wid]; call('geo.stop', { wid: wid }); }
      };
      try { Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true }); } catch (e) {}
      if (navigator.geolocation !== geo) {
        try { Object.defineProperty(Navigator.prototype, 'geolocation', { get: function () { return geo; }, configurable: true }); } catch (e) {}
      }
      window.UslNative = { platform: 'ios', version: '1.0', call: call, haptic: function (k) { call('haptic', { kind: k }); } };
    })();
    """

    /// Tells the app whether someone is signed in (the web app's session token in localStorage), on every page load
    /// and whenever the token is saved or removed, so the welcome page hides on sign-in and comes back on sign-out.
    static let sessionJS = """
    (function () {
      var K = 'usl.emp.token';
      function tell() {
        var on = false; try { on = !!localStorage.getItem(K); } catch (e) {}
        try { window.webkit.messageHandlers.usl.postMessage({ id: 0, op: 'session', args: { signedIn: on } }); } catch (e) {}
      }
      try {
        var set = Storage.prototype.setItem, del = Storage.prototype.removeItem;
        Storage.prototype.setItem = function (k) { var r = set.apply(this, arguments); if (k === K) tell(); return r; };
        Storage.prototype.removeItem = function (k) { var r = del.apply(this, arguments); if (k === K) tell(); return r; };
      } catch (e) {}
      tell();
    })();
    """

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
        weak var webView: WKWebView?
        let model: WebModel
        let location = LocationBridge()

        init(model: WebModel) {
            self.model = model
            super.init()
            location.onFix = { [weak self] wid, f in
                self?.js("window.__uslGeo(\(wid), {lat:\(f.lat),lng:\(f.lng),acc:\(f.acc),ts:\(f.ts)}, null)")
            }
            location.onError = { [weak self] wid, code, msg in
                self?.js("window.__uslGeo(\(wid), null, {code:\(code),message:\(Self.json(msg))})")
            }
        }

        // MARK: bridge
        func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let m = message.body as? [String: Any], let op = m["op"] as? String else { return }
            let id = (m["id"] as? NSNumber)?.intValue ?? 0
            let a = m["args"] as? [String: Any] ?? [:]
            switch op {
            case "geo.start":
                location.start(id: (a["wid"] as? NSNumber)?.intValue ?? 0, once: a["once"] as? Bool ?? true,
                               maxAge: (a["maxAge"] as? NSNumber)?.doubleValue ?? 0)
                reply(id, true)
            case "geo.stop":
                location.stop(id: (a["wid"] as? NSNumber)?.intValue ?? 0)
                reply(id, true)
            case "bio.status":
                reply(id, Biometrics.status())
            case "bio.login":
                let run = { [weak self] in Biometrics.load { r in self?.reply(id, r) } }
                if model.welcomeShowing { model.afterWelcome.append(run) } else { run() }
            case "bio.save":
                reply(id, ["ok": Biometrics.save(id: a["id"] as? String ?? "", pin: a["pin"] as? String ?? "")])
            case "bio.offer":
                offerBiometrics(id: id, empID: a["id"] as? String ?? "", pin: a["pin"] as? String ?? "")
            case "bio.clear":
                Biometrics.clear()
                reply(id, true)
            case "remind.checkout":
                if let at = (a["at"] as? NSNumber)?.doubleValue {
                    Reminders.scheduleCheckout(at: Date(timeIntervalSince1970: at / 1000),
                                               title: a["title"] as? String ?? "", body: a["body"] as? String ?? "")
                }
                reply(id, true)
            case "remind.cancel":
                Reminders.cancelCheckout()
                reply(id, true)
            case "haptic":
                haptic(a["kind"] as? String ?? "light")
                reply(id, true)
            case "theme":
                if let bg = a["bg"] as? String, let c = UIColor(hex: bg) { model.background = Color(c) }
                if let dark = a["dark"] as? Bool { model.colorScheme = dark ? .dark : .light }
                reply(id, true)
            case "lang":
                UserDefaults.standard.set(a["lang"] as? String ?? "ar", forKey: "usl.lang")
                reply(id, true)
            case "open":
                if let s = a["url"] as? String, let url = URL(string: s) { openInside(url) }
                reply(id, true)
            case "session":
                let on = a["signedIn"] as? Bool ?? false
                DispatchQueue.main.async { [weak self] in
                    guard let model = self?.model, model.signedIn != on else { return }
                    model.signedIn = on
                }
            default:
                reply(id, NSNull())
            }
        }

        private func offerBiometrics(id: Int, empID: String, pin: String) {
            let st = Biometrics.status()
            guard st["available"] as? Bool == true, st["saved"] as? Bool != true, st["declined"] as? Bool != true, !empID.isEmpty else {
                return reply(id, ["enabled": false])
            }
            let name = Biometrics.typeName
            let alert = UIAlertController(title: name,
                                          message: L("هل تريد تسجيل الدخول باستخدام \(name) في المرة القادمة؟", "Sign in with \(name) next time?"),
                                          preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: L("ليس الآن", "Not now"), style: .cancel) { [weak self] _ in
                Biometrics.markDeclined()
                self?.reply(id, ["enabled": false])
            })
            alert.addAction(UIAlertAction(title: L("تفعيل", "Turn on"), style: .default) { [weak self] _ in
                self?.reply(id, ["enabled": Biometrics.save(id: empID, pin: pin)])
            })
            present(alert) { [weak self] in self?.reply(id, ["enabled": false]) }
        }

        private func haptic(_ kind: String) {
            switch kind {
            case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
            case "error": UINotificationFeedbackGenerator().notificationOccurred(.error)
            case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
            case "select": UISelectionFeedbackGenerator().selectionChanged()
            default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
        }

        private func reply(_ id: Int, _ value: Any) {
            guard id > 0 else { return }
            js("window.__uslReply(\(id), \(Self.json(value)))")
        }

        private func js(_ code: String) {
            DispatchQueue.main.async { [weak self] in self?.webView?.evaluateJavaScript(code, completionHandler: nil) }
        }

        static func json(_ value: Any) -> String {
            if value is NSNull { return "null" }
            if let s = value as? String {
                let d = try? JSONSerialization.data(withJSONObject: [s])
                return d.flatMap { String(data: $0, encoding: .utf8) }.map { String($0.dropFirst().dropLast()) } ?? "null"
            }
            if let b = value as? Bool { return b ? "true" : "false" }
            if JSONSerialization.isValidJSONObject(value), let d = try? JSONSerialization.data(withJSONObject: value) {
                return String(data: d, encoding: .utf8) ?? "null"
            }
            return "null"
        }

        // MARK: navigation — the attendance site stays inside the app; everything else opens outside
        private func isOurs(_ url: URL) -> Bool {
            Config.siteHosts.contains(url.host ?? "") && url.path.hasPrefix(Config.sitePath)
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { return decisionHandler(.allow) }
            let scheme = url.scheme?.lowercased() ?? ""
            if ["about", "blob", "data"].contains(scheme) { return decisionHandler(.allow) }
            if (scheme == "https" || scheme == "http") && isOurs(url) { return decisionHandler(.allow) }
            if action.targetFrame?.isMainFrame == false && scheme == "https" { return decisionHandler(.allow) }  // embedded frames (maps)
            decisionHandler(.cancel)
            if scheme == "https" || scheme == "http" { openInside(url) } else { UIApplication.shared.open(url) }
        }

        // target="_blank" links (excuse PDFs, maps) → in-app browser
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url {
                let scheme = url.scheme?.lowercased() ?? ""
                if scheme == "https" || scheme == "http" { openInside(url) } else { UIApplication.shared.open(url) }
            }
            return nil
        }

        /// Our own signed file links and web pages open in an in-app Safari sheet; app links (WhatsApp, Maps…) open their app.
        private func openInside(_ url: URL) {
            let host = url.host ?? ""
            let appLink = host.hasSuffix("wa.me") || host.hasSuffix("whatsapp.com") || host.hasSuffix("apple.com") || host.contains("maps.")
            if appLink || !(url.scheme ?? "").hasPrefix("http") { UIApplication.shared.open(url); return }
            let safari = SFSafariViewController(url: url)
            safari.preferredControlTintColor = UIColor(named: "AccentColor")
            present(safari) { UIApplication.shared.open(url) }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            model.offline = false
            model.loaded = true
            model.pageLoaded()
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            handleLoadError(error)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            handleLoadError(error)
        }

        private func handleLoadError(_ error: Error) {
            let code = (error as NSError).code
            if (error as NSError).domain == NSURLErrorDomain && code != NSURLErrorCancelled {
                model.offline = true
            }
        }

        // Camera for the selfie and document photos (getUserMedia): the app's own permission is enough.
        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                     initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                     decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            decisionHandler(Config.siteHosts.contains(origin.host) ? .grant : .deny)
        }

        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: L("حسناً", "OK"), style: .default) { _ in completionHandler() })
            present(a, or: completionHandler)
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: L("إلغاء", "Cancel"), style: .cancel) { _ in completionHandler(false) })
            a.addAction(UIAlertAction(title: L("تأكيد", "Confirm"), style: .default) { _ in completionHandler(true) })
            present(a) { completionHandler(false) }
        }

        /// Reload if iOS stops the web content process (memory pressure) instead of leaving a blank screen.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

        private func present(_ vc: UIViewController, or fallback: @escaping () -> Void) {
            let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
            guard var top = scene?.windows.first(where: { $0.isKeyWindow })?.rootViewController else { return fallback() }
            while let next = top.presentedViewController { top = next }
            top.present(vc, animated: true)
        }
    }

    /// WKUserContentController keeps its handlers strongly; this breaks the retain cycle.
    final class WeakHandler: NSObject, WKScriptMessageHandler {
        weak var target: WKScriptMessageHandler?
        init(_ target: WKScriptMessageHandler) { self.target = target }
        func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
            target?.userContentController(ucc, didReceive: message)
        }
    }
}

extension UIColor {
    /// "#f6f5f1" / "f6f5f1" → UIColor
    convenience init?(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.hasPrefix("#") { s.removeFirst() }
        guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
        self.init(red: CGFloat((v >> 16) & 0xff) / 255, green: CGFloat((v >> 8) & 0xff) / 255, blue: CGFloat(v & 0xff) / 255, alpha: 1)
    }
}
