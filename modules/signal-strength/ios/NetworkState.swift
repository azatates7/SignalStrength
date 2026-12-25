import CFNetwork
import CoreTelephony
import Foundation
import Network

/// Etkin bağlantı (Wi-Fi / mobil veri / kablolu), VPN ve yerel IP bilgisi. İnternet kullanmaz, izin gerektirmez.
final class NetworkState: @unchecked Sendable {
  private let monitor = NWPathMonitor()
  private let queue = DispatchQueue(label: "signalstrength.path")
  private let lock = NSLock()
  private let firstPath = DispatchSemaphore(value: 0)
  private var path: NWPath?
  private var listener: (([String: Any]) -> Void)?

  func start() {
    monitor.pathUpdateHandler = { [weak self] path in
      guard let self else { return }
      self.lock.lock()
      let isFirst = self.path == nil
      self.path = path
      let listener = self.listener
      self.lock.unlock()
      if isFirst { self.firstPath.signal() }
      listener?(self.info(path))
    }
    monitor.start(queue: queue)
  }

  func stop() {
    setListener(nil)
    monitor.cancel()
  }

  func setListener(_ value: (([String: Any]) -> Void)?) {
    lock.lock()
    listener = value
    lock.unlock()
  }

  /// İlk yol bilgisi açılıştan birkaç ms sonra gelir; kısa süre beklenir ki ekranda "bağlantı yok" yanıp sönmesin
  private func currentPath() -> NWPath? {
    lock.lock()
    let known = path
    lock.unlock()
    if let known { return known }
    if firstPath.wait(timeout: .now() + 0.3) == .success { firstPath.signal() }
    lock.lock()
    defer { lock.unlock() }
    return path
  }

  func networkInfo() -> [String: Any] {
    guard let path = currentPath() else { return Self.none }
    return info(path)
  }

  private static let none: [String: Any] = [
    "connected": false, "validated": false, "type": "none", "metered": false, "vpn": false,
  ]

  private func info(_ path: NWPath) -> [String: Any] {
    guard path.status == .satisfied else { return Self.none }
    return [
      "connected": true,
      "validated": true,
      "type": Self.type(path),
      // Mobil veri, başka telefonun paylaştığı internet ya da "Düşük Veri Modu"
      "metered": path.isExpensive || path.isConstrained,
      "vpn": Self.vpnActive(),
    ]
  }

  /// VPN açıkken yol "other" görünür; bu durumda alttaki Wi-Fi / mobil bağlantı arayüz adreslerinden bulunur
  private static func type(_ path: NWPath) -> String {
    if path.usesInterfaceType(.wifi) { return "wifi" }
    if path.usesInterfaceType(.wiredEthernet) { return "ethernet" }
    if path.usesInterfaceType(.cellular) { return "cellular" }
    let interfaces = Interfaces.read()
    if interfaces["en0"]?.ipv4 != nil { return "wifi" }
    if let cell = interfaces["pdp_ip0"], cell.ipv4 != nil || cell.ipv6 != nil { return "cellular" }
    return "other"
  }

  /// Sistemin vekil ayarlarında VPN arayüzü (utun, ipsec…) varsa VPN açıktır
  static func vpnActive() -> Bool {
    guard let settings = CFNetworkCopySystemProxySettings()?.takeRetainedValue() as? [String: Any],
      let scoped = settings["__SCOPED__"] as? [String: Any]
    else { return false }
    return scoped.keys.contains { key in
      ["tap", "tun", "ppp", "ipsec", "utun"].contains { key.hasPrefix($0) }
    }
  }

  func ipInfo() -> [String: Any] {
    guard let path = currentPath(), path.status == .satisfied else { return ["available": false] }
    let type = Self.type(path)
    let name: String
    switch type {
    case "wifi": name = "en0"
    case "cellular": name = "pdp_ip0"
    default: name = path.availableInterfaces.first?.name ?? ""
    }
    let address = Interfaces.read()[name]
    var out: [String: Any] = [
      "available": true,
      "dns": SSDnsServers.current(),
      // iOS, Wi-Fi'de IP'nin elle mi (statik) otomatik mi verildiğini uygulamalara bildirmez
      "assignment": type == "cellular" ? "carrier" : "unknown",
    ]
    if let ipv4 = address?.ipv4 { out["ipv4"] = ipv4 }
    if let ipv6 = address?.ipv6 { out["ipv6"] = ipv6 }
    if type != "cellular", let gateway = gateway(path) { out["gateway"] = gateway }
    return out
  }

  func wifiGateway() -> String? {
    currentPath().flatMap { gateway($0) }
  }

  private func gateway(_ path: NWPath) -> String? {
    var ipv6: String?
    for endpoint in path.gateways {
      guard case .hostPort(let host, _) = endpoint else { continue }
      switch host {
      case .ipv4(let address): return Self.withoutScope("\(address)")
      case .ipv6(let address): ipv6 = ipv6 ?? Self.withoutScope("\(address)")
      default: continue
      }
    }
    return ipv6
  }

  /// "192.168.1.1%en0" → "192.168.1.1"
  private static func withoutScope(_ text: String) -> String {
    text.split(separator: "%").first.map(String.init) ?? text
  }
}

/// Ağ arayüzlerinin IP adresleri (en0 = Wi-Fi, pdp_ip0 = mobil veri)
enum Interfaces {
  struct Address {
    var ipv4: String?
    var prefix = 24
    var ipv6: String?
  }

  static func read() -> [String: Address] {
    var head: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&head) == 0 else { return [:] }
    defer { freeifaddrs(head) }
    var out: [String: Address] = [:]
    var next = head
    while let item = next {
      next = item.pointee.ifa_next
      guard let socketAddress = item.pointee.ifa_addr else { continue }
      let name = String(cString: item.pointee.ifa_name)
      let family = Int32(socketAddress.pointee.sa_family)
      if family == AF_INET {
        guard let ip = numericHost(socketAddress) else { continue }
        // 192.0.0.x: yalnızca IPv6 veren operatörlerde telefonun içinde kullanılan sanal adres
        if ip.hasPrefix("192.0.0.") || out[name]?.ipv4 != nil { continue }
        out[name, default: Address()].ipv4 = ip
        if let mask = item.pointee.ifa_netmask {
          let bits = mask.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { $0.pointee.sin_addr.s_addr }
          out[name, default: Address()].prefix = bits.nonzeroBitCount
        }
      } else if family == AF_INET6 {
        guard let ip = numericHost(socketAddress), !ip.lowercased().hasPrefix("fe80") else { continue }
        if out[name]?.ipv6 == nil { out[name, default: Address()].ipv6 = ip }
      }
    }
    return out
  }

  private static func numericHost(_ address: UnsafeMutablePointer<sockaddr>) -> String? {
    var buffer = [CChar](repeating: 0, count: Int(NI_MAXHOST))
    let result = getnameinfo(
      address, socklen_t(address.pointee.sa_len), &buffer, socklen_t(buffer.count), nil, 0, NI_NUMERICHOST)
    guard result == 0 else { return nil }
    return String(cString: buffer).split(separator: "%").first.map(String.init)
  }
}

/// Mobil ağ teknolojisi (5G / 4G / 3G / 2G). iOS sinyal gücünü (dBm) uygulamalara vermez;
/// operatör adı da iOS 16.4'ten beri okunamıyor.
final class CellularState {
  private let telephony = CTTelephonyNetworkInfo()
  private var observer: NSObjectProtocol?

  func reading() -> [String: Any] {
    var out: [String: Any] = ["timestamp": Date().timeIntervalSince1970 * 1000]
    let all = telephony.serviceCurrentRadioAccessTechnology ?? [:]
    // Çift SIM: mobil verinin kullanıldığı hat
    let radio = telephony.dataServiceIdentifier.flatMap { all[$0] } ?? all.values.first
    guard let radio else {
      out["available"] = false
      out["reason"] = "no_service"
      return out
    }
    out["available"] = true
    switch radio {
    case CTRadioAccessTechnologyNR:
      out["technology"] = "NR"
      out["nrMode"] = "SA"
    case CTRadioAccessTechnologyNRNSA:
      out["technology"] = "NR"
      out["nrMode"] = "NSA"
    case CTRadioAccessTechnologyLTE:
      out["technology"] = "LTE"
    case CTRadioAccessTechnologyWCDMA, CTRadioAccessTechnologyHSDPA, CTRadioAccessTechnologyHSUPA:
      out["technology"] = "WCDMA"
    case CTRadioAccessTechnologyGPRS, CTRadioAccessTechnologyEdge:
      out["technology"] = "GSM"
    case CTRadioAccessTechnologyCDMA1x, CTRadioAccessTechnologyCDMAEVDORev0,
      CTRadioAccessTechnologyCDMAEVDORevA, CTRadioAccessTechnologyCDMAEVDORevB, CTRadioAccessTechnologyeHRPD:
      out["technology"] = "CDMA"
    default:
      out["technology"] = "UNKNOWN"
    }
    return out
  }

  func start(_ onChange: @escaping ([String: Any]) -> Void) {
    stop()
    observer = NotificationCenter.default.addObserver(
      forName: .CTServiceRadioAccessTechnologyDidChange, object: nil, queue: nil
    ) { [weak self] _ in
      guard let self else { return }
      onChange(self.reading())
    }
  }

  func stop() {
    if let observer { NotificationCenter.default.removeObserver(observer) }
    observer = nil
  }
}
