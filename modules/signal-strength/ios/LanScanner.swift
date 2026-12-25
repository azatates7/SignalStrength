import Foundation
import Network
import UIKit

/// Wi-Fi ağındaki cihazları bulur (Android'deki LanScanner.kt ile aynı yöntem): alt ağdaki adreslere kısa TCP
/// bağlantı denemeleri + Bonjour duyuruları + ters DNS. Yalnızca kullanıcı "Ağı tara"ya dokununca çalışır;
/// iOS ilk taramada "yerel ağ" iznini sorar. Arka plan kuyruğunda çağrılmalı (bekler).
enum LanScanner {
  private static let ports: [UInt16] = [80, 443, 62078, 445, 8008, 22, 554, 9100, 8080, 5000]
  private static let connectTimeoutMs = 250
  private static let batch = 64  // aynı anda açık soket (iOS'ta uygulama başına sınır var)

  static func scan(gateway: String?) -> [String: Any] {
    guard let wifi = Interfaces.read()["en0"], let selfIp = wifi.ipv4, let selfValue = ipValue(selfIp) else {
      return ["status": "noWifi"]
    }
    guard LocalNetworkPermission.wait() else { return ["status": "permission"] }

    let bonjour = DispatchQueue.main.sync { BonjourListener() }
    let started = Date()

    // Alt ağ /24'ten büyükse yalnızca telefonun bulunduğu /24
    let prefix = min(max(wifi.prefix, 24), 30)
    let net = selfValue & (UInt32.max << UInt32(32 - prefix))
    let count = (UInt32(1) << UInt32(32 - prefix)) - 2
    var pending = (1...count).map { ipText(net + $0) }.filter { $0 != selfIp }

    var found: [String: Set<UInt16>] = [:]
    for port in ports {
      for start in stride(from: 0, to: pending.count, by: batch) {
        let result = probe(Array(pending[start..<min(start + batch, pending.count)]), port: port)
        for host in result.alive { found[host, default: []].formUnion([]) }
        for host in result.open { found[host, default: []].insert(port) }
      }
      // Tür tahmini için iki açık port yeter
      pending.removeAll { (found[$0]?.count ?? 0) >= 2 }
    }

    // Duyurular için en az 5 sn dinlenmiş olsun
    let left = 5 - Date().timeIntervalSince(started)
    if left > 0 { Thread.sleep(forTimeInterval: left) }
    let services = DispatchQueue.main.sync { bonjour.finish() }
    for ip in services.keys where ip != selfIp && found[ip] == nil { found[ip] = [] }
    if let gateway, ipValue(gateway) != nil, found[gateway] == nil { found[gateway] = [] }

    let names = hostnames(Array(found.keys))
    var devices: [[String: Any]] = found.map { ip, open in
      [
        "ip": ip,
        "hostname": names[ip].map { $0 as Any } ?? NSNull(),
        "openPorts": open.sorted().map { Int($0) },
        "services": services[ip] ?? [[String: String]](),
        "isGateway": ip == gateway,
        "isSelf": false,
      ]
    }
    devices.append([
      "ip": selfIp,
      "hostname": DispatchQueue.main.sync { MainActor.assumeIsolated { UIDevice.current.model } },
      "openPorts": [Int](),
      "services": [[String: String]](),
      "isGateway": false,
      "isSelf": true,
    ])
    return [
      "status": "ok",
      "selfIp": selfIp,
      "prefix": wifi.prefix,
      "gateway": gateway.map { $0 as Any } ?? NSNull(),
      "truncated": wifi.prefix < 24,
      "devices": devices,
    ]
  }

  private static func ipValue(_ text: String) -> UInt32? {
    var address = in_addr()
    guard inet_pton(AF_INET, text, &address) == 1 else { return nil }
    return UInt32(bigEndian: address.s_addr)
  }

  private static func ipText(_ v: UInt32) -> String {
    "\(v >> 24 & 0xff).\(v >> 16 & 0xff).\(v >> 8 & 0xff).\(v & 0xff)"
  }

  private static func socketAddress(_ host: String, port: UInt16) -> sockaddr_in {
    var address = sockaddr_in()
    address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    address.sin_family = sa_family_t(AF_INET)
    address.sin_port = port.bigEndian
    inet_pton(AF_INET, host, &address.sin_addr)
    return address
  }

  /// Bir porta aynı anda bağlanmayı dener. open: bağlandı, alive: "reddedildi" yanıtı geldi (port kapalı, cihaz orada)
  private static func probe(_ hosts: [String], port: UInt16) -> (open: [String], alive: [String]) {
    var open: [String] = []
    var alive: [String] = []
    var waiting: [(host: String, fd: Int32)] = []
    var wifiIndex = if_nametoindex("en0")

    for host in hosts {
      let fd = Darwin.socket(AF_INET, SOCK_STREAM, 0)
      guard fd >= 0 else { continue }
      // VPN açıksa da Wi-Fi üzerinden
      setsockopt(fd, IPPROTO_IP, IP_BOUND_IF, &wifiIndex, socklen_t(MemoryLayout<UInt32>.size))
      _ = fcntl(fd, F_SETFL, fcntl(fd, F_GETFL, 0) | O_NONBLOCK)
      var address = socketAddress(host, port: port)
      let result = withUnsafePointer(to: &address) {
        $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
          Darwin.connect(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
        }
      }
      let code = errno
      if result != 0 && code == EINPROGRESS {
        waiting.append((host, fd))
        continue
      }
      if result == 0 { open.append(host) } else if code == ECONNREFUSED { alive.append(host) }
      Darwin.close(fd)
    }

    let deadline = Date().addingTimeInterval(Double(connectTimeoutMs) / 1000)
    while !waiting.isEmpty {
      let left = Int32(deadline.timeIntervalSinceNow * 1000)
      if left <= 0 { break }
      var polls = waiting.map { pollfd(fd: $0.fd, events: Int16(POLLOUT), revents: 0) }
      if poll(&polls, nfds_t(polls.count), left) <= 0 { break }
      var rest: [(host: String, fd: Int32)] = []
      for (item, state) in zip(waiting, polls) {
        if state.revents == 0 {
          rest.append(item)
          continue
        }
        var code: Int32 = 0
        var size = socklen_t(MemoryLayout<Int32>.size)
        getsockopt(item.fd, SOL_SOCKET, SO_ERROR, &code, &size)
        if code == 0 { open.append(item.host) } else if code == ECONNREFUSED { alive.append(item.host) }
        Darwin.close(item.fd)
      }
      waiting = rest
    }
    waiting.forEach { Darwin.close($0.fd) }
    return (open, alive)
  }

  /// Modemin DNS'inden adlar; en fazla 3 sn beklenir
  private static func hostnames(_ ips: [String]) -> [String: String] {
    let names = Locked<[String: String]>([:])
    let group = DispatchGroup()
    let queue = OperationQueue()
    queue.maxConcurrentOperationCount = 16
    for ip in ips {
      group.enter()
      queue.addOperation {
        defer { group.leave() }
        var address = socketAddress(ip, port: 0)
        var buffer = [CChar](repeating: 0, count: Int(NI_MAXHOST))
        let result = withUnsafePointer(to: &address) {
          $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            getnameinfo(
              $0, socklen_t(MemoryLayout<sockaddr_in>.size), &buffer, socklen_t(buffer.count), nil, 0, NI_NAMEREQD)
          }
        }
        guard result == 0 else { return }
        let name = String(cString: buffer)
        names.update { $0[ip] = name }
      }
    }
    _ = group.wait(timeout: .now() + 3)
    return names.value
  }
}

/// Birden çok iş parçacığından yazılan değer
private final class Locked<T>: @unchecked Sendable {
  private let lock = NSLock()
  private var stored: T
  init(_ value: T) { stored = value }

  var value: T {
    lock.lock()
    defer { lock.unlock() }
    return stored
  }

  func update(_ change: (inout T) -> Void) {
    lock.lock()
    defer { lock.unlock() }
    change(&stored)
  }
}

/// iOS "yerel ağ" izninin durumunu doğrudan vermez. Bir Bonjour araması başlatılır: izin yoksa arama
/// "PolicyDenied" ile bekler (ilk seferde sistem penceresi açılır), izin verilince devam eder.
private enum LocalNetworkPermission {
  private static let policyDenied: Int32 = -65570

  static func wait() -> Bool {
    let denied = Locked(false)
    let browser = NWBrowser(for: .bonjour(type: "_http._tcp", domain: nil), using: .tcp)
    browser.stateUpdateHandler = { state in
      if case .waiting(let error) = state, case .dns(let code) = error, code == policyDenied {
        denied.update { $0 = true }
      } else if case .ready = state {
        denied.update { $0 = false }
      }
    }
    browser.start(queue: DispatchQueue(label: "signalstrength.permission"))
    defer { browser.cancel() }

    // İzin penceresi açıkken uygulama "active" değildir; pencere kapandıktan ~1,5 sn sonra hâlâ engelliyse izin yok
    var blockedWhileActive = 0.0
    let deadline = Date().addingTimeInterval(60)
    Thread.sleep(forTimeInterval: 0.7)
    while Date() < deadline {
      if !denied.value { return true }
      let active = DispatchQueue.main.sync {
        MainActor.assumeIsolated { UIApplication.shared.applicationState == .active }
      }
      blockedWhileActive = active ? blockedWhileActive + 0.25 : 0
      if blockedWhileActive >= 1.5 { return false }
      Thread.sleep(forTimeInterval: 0.25)
    }
    return false
  }
}

/// Ağdaki duyurular (AirPlay, Chromecast, yazıcı…): IP → [{type, name}]. Ana iş parçacığında kullanılır.
/// Türler app.json → ios.infoPlist.NSBonjourServices listesinde de bulunmalı, yoksa iOS aramayı engeller.
private final class BonjourListener: NSObject, NetServiceBrowserDelegate, NetServiceDelegate {
  private static let types = [
    "_googlecast._tcp.", "_airplay._tcp.", "_raop._tcp.", "_spotify-connect._tcp.",
    "_ipp._tcp.", "_printer._tcp.", "_pdl-datastream._tcp.", "_hap._tcp.",
    "_smb._tcp.", "_companion-link._tcp.", "_androidtvremote2._tcp.", "_http._tcp.",
  ]
  private var browsers: [NetServiceBrowser] = []
  private var resolving: [NetService] = []
  private var found: [String: [[String: String]]] = [:]

  override init() {
    super.init()
    for type in Self.types {
      let browser = NetServiceBrowser()
      browser.delegate = self
      browser.searchForServices(ofType: type, inDomain: "local.")
      browsers.append(browser)
    }
  }

  func finish() -> [String: [[String: String]]] {
    browsers.forEach { $0.stop() }
    resolving.forEach { $0.stop() }
    browsers = []
    resolving = []
    return found
  }

  func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
    service.delegate = self
    resolving.append(service)
    service.resolve(withTimeout: 3)
  }

  func netServiceDidResolveAddress(_ sender: NetService) {
    for data in sender.addresses ?? [] {
      let ip: String? = data.withUnsafeBytes { raw in
        guard raw.count >= MemoryLayout<sockaddr_in>.size else { return nil }
        var address = raw.loadUnaligned(as: sockaddr_in.self)
        guard Int32(address.sin_family) == AF_INET else { return nil }
        var text = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
        guard inet_ntop(AF_INET, &address.sin_addr, &text, socklen_t(text.count)) != nil else { return nil }
        return String(cString: text)
      }
      guard let ip else { continue }
      let entry = ["type": sender.type, "name": sender.name]
      if found[ip]?.contains(entry) != true { found[ip, default: []].append(entry) }
    }
  }
}
