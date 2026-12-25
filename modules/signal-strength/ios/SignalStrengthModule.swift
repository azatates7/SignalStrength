import CoreLocation
import ExpoModulesCore
import NetworkExtension
import StoreKit
import UIKit

/// iOS tarafı. Android'deki SignalStrengthModule.kt ile aynı JS arayüzü; iOS'un vermediği bilgiler
/// (sinyal gücü, baz istasyonu, Wi-Fi sinyali, çevredeki Wi-Fi ağları) burada yoktur ve ekranda gösterilmez.
public final class SignalStrengthModule: Module {
  private let network = NetworkState()
  private let cellular = CellularState()
  private let latency = Latency()
  private let location = LocationPermission()
  private let work = DispatchQueue(label: "signalstrength.work", attributes: .concurrent)
  private var statusBarHeight = 0.0

  private var prefs: UserDefaults { UserDefaults.standard }

  private func save(_ value: Any?, _ key: String) {
    if let value { prefs.set(value, forKey: key) } else { prefs.removeObject(forKey: key) }
  }

  public func definition() -> ModuleDefinition {
    Name("SignalStrength")
    Events("onSignalChange", "onNetworkChange")

    OnCreate { self.network.start() }
    OnDestroy {
      self.cellular.stop()
      self.network.stop()
    }

    // Mobil ağ teknolojisi (dBm yok)
    Function("getCurrent") { self.cellular.reading() }
    Function("startListening") {
      self.cellular.start { [weak self] in self?.sendEvent("onSignalChange", $0) }
    }
    Function("stopListening") { self.cellular.stop() }

    Function("getNetworkInfo") { self.network.networkInfo() }
    Function("startNetworkListening") {
      self.network.setListener { [weak self] in self?.sendEvent("onNetworkChange", $0) }
    }
    Function("stopNetworkListening") { self.network.setListener(nil) }
    Function("getIpInfo") { self.network.ipInfo() }

    // Ayarlar ve kayıtlar (yalnızca telefonda)
    Function("getThemePreference") { self.prefs.string(forKey: "ss_theme") }
    Function("setThemePreference") { (mode: String) in self.save(mode, "ss_theme") }
    Function("getLanguagePreference") { self.prefs.string(forKey: "ss_language") }
    Function("setLanguagePreference") { (lang: String) in self.save(lang, "ss_language") }
    Function("getPrivacyNoticeDismissed") { self.prefs.bool(forKey: "ss_privacy_dismissed") }
    Function("setPrivacyNoticeDismissed") { (value: Bool) in self.save(value, "ss_privacy_dismissed") }
    Function("getSpeedHistory") { self.prefs.string(forKey: "ss_speed_history") }
    Function("setSpeedHistory") { (json: String?) in self.save(json, "ss_speed_history") }
    Function("getStoredString") { (key: String) in self.prefs.string(forKey: "ss_kv_\(key)") }
    Function("setStoredString") { (key: String, value: String?) in self.save(value, "ss_kv_\(key)") }

    // App Store değerlendirme penceresi; gösterilip gösterilmeyeceğine iOS karar verir ve bildirmez
    Function("getReviewState") { self.prefs.string(forKey: "ss_review_state") }
    Function("setReviewState") { (json: String) in self.save(json, "ss_review_state") }
    AsyncFunction("requestReview") { (promise: Promise) in
      DispatchQueue.main.async {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        guard let scene = scenes.first(where: { $0.activationState == .foregroundActive }) else {
          promise.resolve(false)
          return
        }
        SKStoreReviewController.requestReview(in: scene)
        promise.resolve(true)
      }
    }

    // Wi-Fi adı: konum izni + "Access Wi-Fi Information" yetkisi (app.json → ios.entitlements) gerekir
    AsyncFunction("getWifiName") { (promise: Promise) in
      NEHotspotNetwork.fetchCurrent { network in
        promise.resolve(network.map { $0.ssid as Any })
      }
    }
    Function("isLocationEnabled") { CLLocationManager.locationServicesEnabled() }
    Function("getLocationPermission") { LocationPermission.current() }
    AsyncFunction("requestLocationPermission") { (promise: Promise) in
      DispatchQueue.main.async { self.location.request { promise.resolve($0) } }
    }

    // iOS yalnızca uygulamanın kendi ayar sayfasını açmaya izin verir
    Function("openLocationSettings") { () -> Bool in self.openAppSettings() }
    Function("openSystemSettings") { (_: String) -> Bool in self.openAppSettings() }

    // Çentik / Dynamic Island dahil üst boşluk (pt). Ana iş parçacığı kısa süre beklenir; kilitlenme olmaz.
    Function("getStatusBarHeight") { () -> Double in
      if self.statusBarHeight > 0 { return self.statusBarHeight }
      let done = DispatchSemaphore(value: 0)
      DispatchQueue.main.async {
        let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap { $0.windows }
        self.statusBarHeight = Double(windows.map { $0.safeAreaInsets.top }.max() ?? 0)
        done.signal()
      }
      _ = done.wait(timeout: .now() + 0.1)
      return self.statusBarHeight
    }

    Function("haptic") { (kind: String) -> Bool in
      DispatchQueue.main.async {
        switch kind {
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "error": UINotificationFeedbackGenerator().notificationOccurred(.error)
        default: UISelectionFeedbackGenerator().selectionChanged()
        }
      }
      return true
    }

    Function("setKeepScreenOn") { (on: Bool) -> Bool in
      DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = on }
      return true
    }

    // Ölçümler; kayıp / hata → null
    AsyncFunction("measurePing") { (url: String, count: Int, referer: String, promise: Promise) in
      Task { promise.resolve(await self.latency.samples(url, count: count, referer: referer).map { $0 as Any }) }
    }
    AsyncFunction("pingOnce") { (url: String, referer: String, timeoutMs: Int, promise: Promise) in
      Task { promise.resolve(Self.orNull(await self.latency.ping(url, referer: referer, timeoutMs: timeoutMs))) }
    }
    AsyncFunction("httpLatency") { (url: String, count: Int, timeoutMs: Int, promise: Promise) in
      Task {
        let samples = await self.latency.http(url, count: count, timeoutMs: timeoutMs)
        promise.resolve(samples.map(Self.orNull) as Any)
      }
    }
    AsyncFunction("dnsLatency") { (server: String, host: String, count: Int, timeoutMs: Int, promise: Promise) in
      self.work.async {
        let samples = (0..<max(0, count)).map { _ in
          Self.orNull(Latency.dns(server: server, host: host, timeoutMs: timeoutMs))
        }
        promise.resolve(samples as Any)
      }
    }
    AsyncFunction("scanLan") { (promise: Promise) in
      self.work.async { promise.resolve(LanScanner.scan(gateway: self.network.wifiGateway()) as Any) }
    }
  }

  private static func orNull(_ value: Double?) -> Any {
    if let value { return value }
    return NSNull()
  }

  private func openAppSettings() -> Bool {
    DispatchQueue.main.async {
      if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
    }
    return true
  }
}
