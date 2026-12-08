import CoreLocation

/// navigator.geolocation for the web app, served by Core Location. One permission prompt (the app's),
/// precise location requested when the phone only allows approximate, and the GPS runs only while the
/// web app is asking for a position (check-in screen open) — never in the background.
final class LocationBridge: NSObject, CLLocationManagerDelegate {
    struct Fix { let lat: Double; let lng: Double; let acc: Double; let ts: Double }

    var onFix: ((Int, Fix) -> Void)?
    var onError: ((Int, Int, String) -> Void)?

    private let manager = CLLocationManager()
    private var watchers: [Int: Bool] = [:]   // watch id → one-shot?
    private var askedPrecise = false

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.distanceFilter = kCLDistanceFilterNone
    }

    func start(id: Int, once: Bool, maxAge: Double) {
        watchers[id] = once
        switch manager.authorizationStatus {
        case .notDetermined:
            manager.requestWhenInUseAuthorization()
            return   // continues in locationManagerDidChangeAuthorization
        case .denied, .restricted:
            failAll(code: 1, message: "User denied Geolocation")
            return
        default:
            break
        }
        askPreciseIfNeeded()
        if let last = manager.location, maxAge > 0, -last.timestamp.timeIntervalSinceNow * 1000 <= maxAge {
            deliver(last)
            if watchers.isEmpty { return }
        }
        manager.startUpdatingLocation()
    }

    func stop(id: Int) {
        watchers[id] = nil
        if watchers.isEmpty { manager.stopUpdatingLocation() }
    }

    /// iOS "Precise Location" off gives a position kilometres wide, which can never prove someone is in the
    /// office. Ask once per launch for temporary full accuracy (purpose key "CheckIn" in Info.plist).
    private func askPreciseIfNeeded() {
        guard !askedPrecise, manager.accuracyAuthorization == .reducedAccuracy else { return }
        askedPrecise = true
        manager.requestTemporaryFullAccuracyAuthorization(withPurposeKey: "CheckIn")
    }

    private func deliver(_ loc: CLLocation) {
        let fix = Fix(lat: loc.coordinate.latitude, lng: loc.coordinate.longitude,
                      acc: loc.horizontalAccuracy, ts: loc.timestamp.timeIntervalSince1970 * 1000)
        for (id, once) in watchers {
            onFix?(id, fix)
            if once { watchers[id] = nil }
        }
        if watchers.isEmpty { manager.stopUpdatingLocation() }
    }

    private func failAll(code: Int, message: String) {
        let ids = Array(watchers.keys)
        watchers.removeAll()
        manager.stopUpdatingLocation()
        ids.forEach { onError?($0, code, message) }
    }

    // MARK: CLLocationManagerDelegate
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        switch manager.authorizationStatus {
        case .denied, .restricted:
            failAll(code: 1, message: "User denied Geolocation")
        case .authorizedWhenInUse, .authorizedAlways:
            if !watchers.isEmpty {
                askPreciseIfNeeded()
                manager.startUpdatingLocation()
            }
        default:
            break
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.last, loc.horizontalAccuracy >= 0 else { return }
        deliver(loc)
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        if let e = error as? CLError, e.code == .denied { return failAll(code: 1, message: "User denied Geolocation") }
        // kCLErrorLocationUnknown and friends are temporary: Core Location keeps trying, and the web app has its own timeout.
    }
}
