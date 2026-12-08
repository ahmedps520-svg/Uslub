import Foundation
import LocalAuthentication
import Security

/// Face ID / Touch ID sign-in: the employee's ID number and PIN are kept in the Keychain on this phone
/// only, readable only after a successful Face ID check (biometryCurrentSet: re-enrolling a face clears it).
enum Biometrics {
    private static let service = "com.uslubsa.attendance.signin"
    private static let account = "employee"
    private static let savedFlag = "usl.bio.saved"
    private static let declinedFlag = "usl.bio.declined"

    static func status() -> [String: Any] {
        let ctx = LAContext()
        var err: NSError?
        let ok = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err)
        let type: String
        switch ctx.biometryType {
        case .faceID: type = "faceID"
        case .touchID: type = "touchID"
        default: type = "none"
        }
        return ["available": ok, "type": type, "saved": UserDefaults.standard.bool(forKey: savedFlag),
                "declined": UserDefaults.standard.bool(forKey: declinedFlag)]
    }

    static var typeName: String {
        let ctx = LAContext()
        _ = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        return ctx.biometryType == .touchID ? "Touch ID" : "Face ID"
    }

    @discardableResult
    static func save(id: String, pin: String) -> Bool {
        clear(keepDecline: true)
        guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .biometryCurrentSet, nil),
              let data = try? JSONSerialization.data(withJSONObject: ["id": id, "pin": pin]) else { return false }
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecAttrAccessControl as String: access,
            kSecValueData as String: data,
        ]
        let ok = SecItemAdd(query as CFDictionary, nil) == errSecSuccess
        UserDefaults.standard.set(ok, forKey: savedFlag)
        if ok { UserDefaults.standard.set(false, forKey: declinedFlag) }
        return ok
    }

    /// Shows Face ID, then returns the saved sign-in. Runs off the main thread (the Keychain call blocks).
    static func load(completion: @escaping ([String: Any]) -> Void) {
        DispatchQueue.global(qos: .userInitiated).async {
            let ctx = LAContext()
            ctx.localizedReason = L("تسجيل الدخول إلى تطبيق الحضور", "Sign in to the attendance app")
            ctx.localizedCancelTitle = L("إلغاء", "Cancel")
            let query: [String: Any] = [
                kSecClass as String: kSecClassGenericPassword,
                kSecAttrService as String: service,
                kSecAttrAccount as String: account,
                kSecReturnData as String: true,
                kSecMatchLimit as String: kSecMatchLimitOne,
                kSecUseAuthenticationContext as String: ctx,
            ]
            var out: CFTypeRef?
            let status = SecItemCopyMatching(query as CFDictionary, &out)
            var result: [String: Any]
            if status == errSecSuccess, let data = out as? Data,
               let obj = try? JSONSerialization.jsonObject(with: data) as? [String: String] {
                result = ["ok": true, "id": obj["id"] ?? "", "pin": obj["pin"] ?? ""]
            } else if status == errSecUserCanceled || status == errSecAuthFailed {
                result = ["ok": false, "error": "cancelled"]
            } else {
                if status == errSecItemNotFound { UserDefaults.standard.set(false, forKey: savedFlag) }
                result = ["ok": false, "error": "unavailable"]
            }
            DispatchQueue.main.async { completion(result) }
        }
    }

    static func clear(keepDecline: Bool = false) {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service]
        SecItemDelete(query as CFDictionary)
        UserDefaults.standard.set(false, forKey: savedFlag)
        if !keepDecline { UserDefaults.standard.set(false, forKey: declinedFlag) }
    }

    static func markDeclined() { UserDefaults.standard.set(true, forKey: declinedFlag) }
}
