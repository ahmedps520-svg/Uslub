import Foundation

/// The employee web app this shell loads (same site and server as the browser version).
enum Config {
    static let appURL = URL(string: "https://projects.mamar.site/Uslub/attendance/")!
    static let siteHost = "projects.mamar.site"
    // The old GitHub Pages address still forwards here, so treat it as ours too.
    static let siteHosts: Set<String> = ["projects.mamar.site", "ahmedps520-svg.github.io"]
    static let sitePath = "/Uslub/"
    static let apiHostSuffix = "workers.dev"   // signed links to photos / PDFs from the attendance server
    static let userAgentSuffix = "UslubApp/1.0"
}

/// The language the employee picked in the app (the web app tells us); falls back to the phone's language.
enum Lang {
    static var isArabic: Bool {
        if let l = UserDefaults.standard.string(forKey: "usl.lang") { return l != "en" }
        return (Locale.preferredLanguages.first ?? "ar").hasPrefix("ar")
    }
}

func L(_ ar: String, _ en: String) -> String { Lang.isArabic ? ar : en }
