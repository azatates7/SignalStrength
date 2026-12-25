import Foundation

/// HTTP ve DNS gecikme ölçümleri. Süreler native tarafta tutulur (React Native köprüsünün gecikmesi eklenmesin).
final class Latency: @unchecked Sendable {
  private let session: URLSession = {
    let config = URLSessionConfiguration.ephemeral
    config.urlCache = nil
    config.requestCachePolicy = .reloadIgnoringLocalCacheData
    config.waitsForConnectivity = false
    return URLSession(configuration: config)
  }()

  /// Tek ping (ms): isteğin gönderilmesinden yanıtın ilk baytına kadar geçen süre, sunucunun işleme süresi düşülür.
  /// Bağlantı kurulumu (DNS, TCP, TLS) sayılmaz. Zaman aşımı / hata → nil.
  func ping(_ url: String, referer: String?, timeoutMs: Int, head: Bool = false) async -> Double? {
    guard let target = URL(string: url) else { return nil }
    var request = URLRequest(url: target)
    request.timeoutInterval = Double(timeoutMs) / 1000
    if head { request.httpMethod = "HEAD" }
    if let referer { request.setValue(referer, forHTTPHeaderField: "Referer") }
    let collector = MetricsCollector()
    let started = DispatchTime.now().uptimeNanoseconds
    guard let (_, response) = try? await session.data(for: request, delegate: collector),
      let http = response as? HTTPURLResponse
    else { return nil }
    let wall = Double(DispatchTime.now().uptimeNanoseconds - started) / 1_000_000
    // Hız testi sunucusu 2xx dönmeli; web servislerinde (HEAD) 500'ün altındaki her yanıt sayılır
    guard head ? http.statusCode < 500 : (200..<300).contains(http.statusCode) else { return nil }
    let ms = collector.requestMs ?? wall
    guard ms <= Double(timeoutMs) else { return nil }
    return max(0, ms - Self.serverMs(http.value(forHTTPHeaderField: "server-timing")))
  }

  /// Hız testi pingi: ilk istek bağlantıyı kurar, sayılmaz. En az 3 örnek yoksa nil (JS yedek yönteme döner).
  func samples(_ url: String, count: Int, referer: String) async -> [Double]? {
    _ = await ping(url, referer: referer, timeoutMs: 5000)
    var out: [Double] = []
    for _ in 0..<max(0, count) {
      guard let ms = await ping(url, referer: referer, timeoutMs: 5000) else { break }
      out.append(ms)
    }
    return out.count >= 3 ? out : nil
  }

  /// Web servisine gecikme (ms, kayıp → nil); ilk istek bağlantıyı kurar, sayılmaz
  func http(_ url: String, count: Int, timeoutMs: Int) async -> [Double?] {
    _ = await ping(url, referer: nil, timeoutMs: timeoutMs, head: true)
    var out: [Double?] = []
    for _ in 0..<max(0, count) {
      out.append(await ping(url, referer: nil, timeoutMs: timeoutMs, head: true))
    }
    return out
  }

  /// "cfRequestDuration;dur=12.3" → 12.3
  private static func serverMs(_ header: String?) -> Double {
    guard let header,
      let regex = try? NSRegularExpression(
        pattern: #"(?:^|,\s*)cfReq(?:uest)?Dur(?:ation)?;\s*dur=([0-9.]+)"#, options: .caseInsensitive),
      let match = regex.firstMatch(in: header, range: NSRange(header.startIndex..., in: header)),
      let range = Range(match.range(at: 1), in: header)
    else { return 0 }
    return Double(header[range]) ?? 0
  }

  /// DNS sunucusunun yanıt süresi (ms): 53. porta tek bir UDP sorgusu (A kaydı). Zaman aşımı / hata → nil.
  static func dns(server: String, host: String, timeoutMs: Int) -> Double? {
    let id = UInt16.random(in: 0...UInt16.max)
    // Başlık: kimlik, özyineleme istenir (RD), 1 soru
    var query: [UInt8] = [UInt8(id >> 8), UInt8(id & 0xff), 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0]
    for label in host.split(separator: ".") {
      query.append(UInt8(label.utf8.count))
      query.append(contentsOf: label.utf8)
    }
    query.append(contentsOf: [0, 0, 1, 0, 1])  // tür A, sınıf IN

    var hints = addrinfo()
    hints.ai_family = AF_UNSPEC
    hints.ai_socktype = SOCK_DGRAM
    hints.ai_flags = AI_NUMERICHOST  // IP verildiği için ağa çıkmaz
    var info: UnsafeMutablePointer<addrinfo>?
    guard getaddrinfo(server, "53", &hints, &info) == 0, let address = info else { return nil }
    defer { freeaddrinfo(info) }

    let fd = Darwin.socket(address.pointee.ai_family, SOCK_DGRAM, 0)
    guard fd >= 0 else { return nil }
    defer { Darwin.close(fd) }
    var timeout = timeval(tv_sec: timeoutMs / 1000, tv_usec: Int32(timeoutMs % 1000) * 1000)
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &timeout, socklen_t(MemoryLayout<timeval>.size))
    guard Darwin.connect(fd, address.pointee.ai_addr, address.pointee.ai_addrlen) == 0 else { return nil }

    var reply = [UInt8](repeating: 0, count: 512)
    let started = DispatchTime.now().uptimeNanoseconds
    guard Darwin.send(fd, query, query.count, 0) == query.count else { return nil }
    let received = Darwin.recv(fd, &reply, reply.count, 0)
    let ms = Double(DispatchTime.now().uptimeNanoseconds - started) / 1_000_000
    guard received >= 12, reply[0] == query[0], reply[1] == query[1], reply[2] & 0x80 != 0 else { return nil }
    return ms
  }
}

/// Tek isteğin zaman ölçümleri; yönlendirme izlenmez
private final class MetricsCollector: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
  private let lock = NSLock()
  private var value: Double?

  var requestMs: Double? {
    lock.lock()
    defer { lock.unlock() }
    return value
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didFinishCollecting metrics: URLSessionTaskMetrics) {
    guard let last = metrics.transactionMetrics.last,
      let sent = last.requestStartDate, let received = last.responseStartDate
    else { return }
    lock.lock()
    value = received.timeIntervalSince(sent) * 1000
    lock.unlock()
  }

  func urlSession(
    _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void
  ) {
    completionHandler(nil)
  }
}
