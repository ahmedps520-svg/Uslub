import UserNotifications

/// A local reminder if the employee is still checked in some time after their shift ends.
/// Scheduled at check-in, removed at check-out. Nothing leaves the phone.
enum Reminders {
    private static let checkoutID = "usl.checkout"

    static func scheduleCheckout(at date: Date, title: String, body: String) {
        guard date.timeIntervalSinceNow > 60 else { return }
        let center = UNUserNotificationCenter.current()
        center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
            guard granted else { return }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: date.timeIntervalSinceNow, repeats: false)
            center.removePendingNotificationRequests(withIdentifiers: [checkoutID])
            center.add(UNNotificationRequest(identifier: checkoutID, content: content, trigger: trigger))
        }
    }

    static func cancelCheckout() {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [checkoutID])
    }
}
