import SwiftUI
import UserNotifications

@main
struct UslubApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup { RootView() }
    }
}

/// Shows the "did you forget to check out?" reminder even while the app is open.
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }
}

/// The web app, with a branded splash while it loads and a calm offline screen when there is no connection.
struct RootView: View {
    @StateObject private var model = WebModel()

    var body: some View {
        ZStack {
            model.background.ignoresSafeArea()
            WebContainer(model: model)
                .ignoresSafeArea(.container, edges: .bottom)
                .opacity(model.loaded ? 1 : 0)
            if !model.loaded && !model.offline { SplashView().transition(.opacity) }
            if model.offline { OfflineView { model.reload() }.transition(.opacity) }
        }
        .animation(.easeOut(duration: 0.35), value: model.loaded)
        .animation(.easeOut(duration: 0.25), value: model.offline)
        .preferredColorScheme(model.colorScheme)
    }
}

struct SplashView: View {
    @State private var sweep = false

    var body: some View {
        VStack(spacing: 28) {
            Image("Mark").resizable().scaledToFit().frame(width: 132)
            ZStack(alignment: .leading) {
                Capsule().fill(Color.accentColor.opacity(0.18)).frame(width: 120, height: 2)
                Capsule().fill(Color.accentColor).frame(width: 36, height: 2)
                    .offset(x: sweep ? 84 : 0)
            }
            .frame(width: 120, alignment: .leading)
            .environment(\.layoutDirection, .leftToRight)
        }
        .onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever(autoreverses: true)) { sweep = true } }
    }
}

struct OfflineView: View {
    var retry: () -> Void

    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "wifi.slash").font(.system(size: 34, weight: .light)).foregroundColor(.accentColor)
            Text(L("لا يوجد اتصال بالإنترنت", "You're offline")).font(.system(size: 19, weight: .semibold))
            Text(L("تحقق من الاتصال ثم أعد المحاولة.", "Check your connection and try again."))
                .font(.system(size: 15)).foregroundColor(.secondary).multilineTextAlignment(.center)
            Button(action: retry) {
                Text(L("إعادة المحاولة", "Try again")).font(.system(size: 16, weight: .semibold))
                    .padding(.horizontal, 28).padding(.vertical, 12)
                    .background(Capsule().fill(Color.primary)).foregroundColor(Color("Paper"))
            }
            .padding(.top, 8)
        }
        .padding(32)
        .environment(\.layoutDirection, Lang.isArabic ? .rightToLeft : .leftToRight)
    }
}
