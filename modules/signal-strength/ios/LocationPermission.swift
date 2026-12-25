import CoreLocation
import Foundation

/// Konum izni yalnızca Wi-Fi adını okumak için, kullanıcı "Göster"e dokununca istenir (Apple'ın kuralı).
/// Konumun kendisi hiç okunmaz. Ana iş parçacığında kullanılır.
final class LocationPermission: NSObject, CLLocationManagerDelegate {
  private var manager: CLLocationManager?
  private var waiting: [(String) -> Void] = []

  func request(_ done: @escaping (String) -> Void) {
    let manager = self.manager ?? CLLocationManager()
    self.manager = manager
    guard manager.authorizationStatus == .notDetermined else {
      done(Self.text(manager.authorizationStatus))
      return
    }
    waiting.append(done)
    manager.delegate = self
    manager.requestWhenInUseAuthorization()
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    // Temsilci atanınca da çağrılır; kullanıcı henüz seçmediyse beklenir
    guard manager.authorizationStatus != .notDetermined else { return }
    let result = Self.text(manager.authorizationStatus)
    let callbacks = waiting
    waiting = []
    callbacks.forEach { $0(result) }
  }

  static func current() -> String { text(CLLocationManager().authorizationStatus) }

  // iOS izni bir kez sorar; reddedildiyse yalnızca Ayarlar'dan açılabilir → "blocked"
  private static func text(_ status: CLAuthorizationStatus) -> String {
    switch status {
    case .authorizedAlways, .authorizedWhenInUse: return "granted"
    case .notDetermined: return "undetermined"
    default: return "blocked"
    }
  }
}
