# Sinyal Ölçer (Signal Strength)

Telefonun o anki mobil şebeke çekim gücünü **internet bağlantısı gerektirmeden** gösteren, bağlantı varsa **hız testi** de yapabilen Android uygulaması. React Native (Expo) ile yazıldı. Sinyal ve bağlantı bilgisi, Kotlin ile yazılmış yerel bir native modül üzerinden doğrudan Android'den okunuyor.

<p align="center">
  <img src="docs/screenshots/koyu-tema.png" width="280" alt="Koyu tema" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/acik-tema.png" width="280" alt="Açık tema" />
</p>

## Özellikler

- **Anlık sinyal gücü (dBm):** Sinyal değiştikçe ekran kendiliğinden güncellenir.
- **0–100 sinyal puanı:** Android'in 0–4 çubuk göstergesi yerine dBm değerinden hesaplanan, çok daha hassas bir puan. Ekranda 10 çubukla gösterilir.
- **Operatör ve bağlantı teknolojisi:** Örneğin `TURKCELL · 4G (LTE)`. 5G, 4G, 3G ve 2G desteklenir.
- **Herkesin anlayacağı detaylar:** RSRP, RSRQ ve SINR değerleri sade bir açıklama, ideal aralık ve renkli bir durum etiketiyle (Mükemmel / İyi / Orta / Zayıf) gösterilir.
- **Telefonun çubuk göstergesi:** Android'in 0–4 seviyesi, telefonun üst çubuğuna benzeyen küçük bir simgeyle gösterilir.
- **Hız testi:** Wi-Fi veya mobil veri bağlıysa ping, indirme ve yükleme hızını ölçer. Bağlantı tipi, servis sağlayıcı ve test sunucusunun konumu da gösterilir. Ölçüm Cloudflare sunucularıyla yapılır.
- **Otomatik başlayan test:** "Hız Testi" sekmesi açılınca test kendiliğinden başlar. Dakikada en fazla 3 test yapılabilir.
- **Üç sekme:** "Mobil Hat Kontrol" (mobil sinyal), "Hız Testi" ve "Bağlantı Bilgisi". Sekmeler arasında sola / sağa kaydırarak geçilebilir.
- **Bağlantı değişince yeni test:** Wi-Fi ile mobil ağ arasında geçişte ve bağlantı geri geldiğinde hız testi kendiliğinden tekrarlanır. Bağlantı kopunca değerler temizlenir.
- **Türkçe / İngilizce:** Uygulama telefon dilinde açılır (Türkçe değilse İngilizce). Üst paneldeki dil butonu o anki dili gösterir (Türkçe → "TR", İngilizce → "EN"); dokununca bütün metinler anında diğer dile geçer ve seçim hatırlanır. Ana ekrandaki uygulama adı telefon diline göre "Sinyal Ölçer" / "Signal Strength" olur.
- **Son test zamanı:** "Tekrar Test Et" butonunun altında son testin tarihi ve saati görünür.
- **Tek dokunuşla tema:** Üst paneldeki buton o anki temayı gösterir (koyu temada 🌙, açık temada ☀️); dokununca açık ve koyu tema arasında geçiş yapar. Uzun basınca telefonun temasına döner. Seçim hatırlanır.
- **Gereksiz izin istemez:** Telefon izni gerekmez. Konum izni yalnızca Wi-Fi adını görmek için, kullanıcı "Göster"e dokunduğunda istenir (Android bunu zorunlu tutuyor). Sinyal sekmesi internet kullanmaz. İnternet yalnızca kullanıcı hız testini başlattığında kullanılır. Uygulama hiçbir veri toplamaz veya saklamaz.
- **Mobil veride veri koruması:** Hız testi mobil veride kendiliğinden başlamaz. Önce test boyutu seçilir: hafif test (en fazla yaklaşık 10 MB, varsayılan) ya da tam test (en fazla yaklaşık 100 MB). Hafif test çok hızlı hatlarda gerçek hızdan düşük gösterebilir. Wi-Fi'de test otomatik başlar.
- **Bağlantı Bilgisi sekmesi:** Cihazın yerel IP'si, IPv6, modem / ağ geçidi IP'si, dış (internet) IP, DNS ve statik IP var/yok bilgisi. Statik IP bilgisi telefonun yerel IP'si içindir; servis sağlayıcının sabit dış IP verip vermediği telefondan anlaşılamaz.
- **VPN kontrolü:** Bağlantı Bilgisi sekmesinde VPN'in açık olup olmadığı gösterilir. VPN açıkken dış IP'nin ve hız testinin VPN sunucusu üzerinden olduğu belirtilir; VPN açılıp kapanınca hız testi yenilenir.
- **Konum kapalıysa yönlendirme:** Wi-Fi adı için konum izni verilmiş ama telefonun konum servisi kapalıysa "Konumu aç" butonu konum ayarlarını açar; geri dönünce ad kendiliğinden okunur.
- **Wi-Fi sinyal gücü:** Wi-Fi'ye bağlıyken Bağlantı Bilgisi sekmesinde Wi-Fi sinyali (dBm ve durum etiketi), bant (2.4 / 5 / 6 GHz), kanal, bağlantı hızı ve Wi-Fi standardı (ör. Wi-Fi 6) gösterilir. Konum izni gerekmez.
- **Canlı sinyal grafiği:** Mobil ve Wi-Fi sinyalinin son 2 dakikası çizgi grafikle gösterilir; telefonla dolaşarak sinyalin en iyi olduğu yer bulunabilir. Hiçbir şey saklanmaz.
- **Hız testi geçmişi:** Son 20 test (tarih, bağlantı tipi, sağlayıcı, indirme, yükleme, ping) yalnızca telefonda saklanır; "Temizle" ile silinir.
- **Sonucu paylaş:** Test sonucu bir resim kartı olarak (indirme, yükleme, ping, sağlayıcı, tarih) WhatsApp vb. ile paylaşılır. "Metin olarak paylaş" ile aynı bilgi metin olarak da gönderilebilir.
- **Sesli sinyal modu:** Sinyal güçlendikçe bipler sıklaşır; ekrana bakmadan anten / modem için en iyi yeri bulmak için.
- **Ölçüm oturumu:** 1 / 5 / 10 dakika boyunca sinyal saniye saniye kaydedilir; bulunulan yer not olarak eklenir (ör. Salon), sonunda noktalar iyiden kötüye sıralanır ve kayıt Excel / CSV olarak paylaşılabilir. Konum kaydedilmez.
- **Baz istasyonu bilgisi:** Bağlı hücre ve çevredeki hücreler: operatör, bant ve frekans (ör. B3 · 1815 MHz), kanal, PCI, eNB / sektör, TAC, RSRP/RSRQ/SINR ve yaklaşık uzaklık. Android bunu yalnızca konum izni olan uygulamalara verdiği için izin "Göster"e dokununca istenir.
- **Sinyal kötü mü?:** Mobil ağ ayarları ve uçak modu kısayolları (uçak modunu aç-kapa şebekeyi yeniden aratır).
- **DNS hız karşılaştırması:** Kullanılan DNS ile Cloudflare, Google, Quad9 ve OpenDNS karşılaştırılır; belirgin şekilde daha hızlısı varsa Özel DNS ayarı önerilir.
- **Servislere gecikme:** Google, YouTube, WhatsApp, Instagram, Netflix ve Steam'e gecikme; sorunun sizde mi serviste mi olduğunu anlamak için.
- **İbreli hız göstergesi:** Speedtest tarzı, renk geçişli dolan yay ve ibre (indirme mavi-yeşil, yükleme mor). Test sırasında anlık hızı gösterir (0–1 Gbps, düşük hızlarda da okunaklı ölçek); test bitince indirme hızında durur. Telefonda "Animasyonları kaldır" açıksa animasyonsuz hareket eder.
- **Yük altında gecikme (bufferbloat):** Hız testi sürerken ping de ölçülür ve A+…F arası not verilir; görüntülü görüşme ve oyundaki takılmaların asıl nedenini gösterir.
- **Taahhüt edilen hız:** Ev internetinizin paket hızını bir kez girin; Wi-Fi / kablolu sonuçlar paketin yüzdesi ve son 10 testin ortalaması olarak gösterilir.
- **Sürekli ping izleme:** Kararlılık testinin "Sürekli" modu durdurana kadar (en fazla 60 dk) ölçer, ekran açık kalır; oyun konsolu, bilgisayar ya da TV aynı Wi-Fi'deyken bağlantıyı izlemek için.
- **Bağlantı kopmaları:** Uygulama açıkken internet gidip gelirse zamanı ve süresi listelenir (Wi-Fi → mobil veri geçişleri dahil).
- **Wi-Fi kanal analizi:** Çevredeki ağları tarar; kanalınızı kaç ağın paylaştığını ve daha boş kanalı gösterir (konum izni, yalnızca dokununca).
- **Ev Wi-Fi haritası:** Oda oda dolaşıp her odada Wi-Fi sinyali, hız ve ping ölçülür; odalar renkli kutucuklarla gösterilir, zayıf odalar için öneri verilir (modemi taşı, mesh, 2,4 / 5 GHz).
- **Ağdaki cihazlar:** Wi-Fi ağındaki cihazlar (modem, TV, yazıcı, telefonlar…) bulunur; önceki taramada olmayanlar "Yeni" olarak işaretlenir.
- **5G türü:** 5G SA / 5G NSA ve 4.5G (LTE-A) ayrımı (Android 12+, ek izin gerekmez).
- **Uygulama içi değerlendirme:** 3. başarılı ve iyi sonuçlu (≥ 10 Mbps) testten sonra Google Play'in puan penceresi uygulamadan çıkmadan açılır; en erken 120 gün sonra tekrar sorulur.
- **Titreşimle bildirim:** Hız testi, kararlılık testi ya da ölçüm oturumu bitince kısa bir titreşim; başarısız testte farklı bir titreşim. İzin gerektirmez, telefonun dokunmatik titreşim ayarına uyar.
- **İkon kısayolları:** Uygulama ikonuna uzun basınca "Hız testi" (testi hemen başlatır), "Mobil sinyal" ve "Bağlantı bilgisi" kısayolları çıkar.
- **Erişilebilirlik:** TalkBack sonuç kutucuklarını tek parça okur (ör. "İndirme: 85 Mbps, Çok iyi"); büyük yazı tipi ayarında büyük sayılar ve sekme adları taşmaz.
- **Canlı hız grafiği:** İndirme ve yükleme sırasında hız saniye saniye çizilir; test bitince iki çizgi de görünür.
- **Bu hız neye yeter?:** Sonuca göre web, HD/4K video, görüntülü görüşme ve online oyun için "Rahat / Sınırda / Yetersiz" ve 1 GB dosyanın indirme/yükleme süresi.
- **Bağlantı kararlılığı testi:** 30 saniye boyunca sürekli ping; gecikme grafiği, dalgalanma (jitter), kayıp istek ve yorum. Görüntülü görüşmede donma gibi sorunları hız testinden iyi gösterir. Birkaç on KB veri kullanır.
- **Geçmiş özeti ve dışa aktarma:** İndirme hızı trendi, Wi-Fi / mobil ortalamaları; geçmiş Excel (XLSX) veya CSV olarak paylaşılabilir (ör. servis sağlayıcıya şikâyet için).
- **Hızlı Ayarlar kutucuğu:** Bildirim panelinde "−81 dBm · Turkcell 4G". Eklemek için paneli aşağı çekin → kalem (düzenle) simgesi → *Mobil sinyal* kutucuğunu sürükleyin.
- **Ana ekran widget'ları:** Eklemek için ana ekranda boş bir yere uzun basın → *Widget'lar* → *Sinyal Ölçer*.
  - *Mobil sinyal:* dBm, 0–100 puan, operatör ve teknoloji. Android en sık 30 dakikada bir günceller; ⟳ anında yeniler, uygulama açıkken kendiliğinden güncellenir.
  - *Hız testi:* Son test sonucu ve **Başlat** butonu; Başlat uygulamayı Hız Testi sekmesinde açıp testi başlatır.
  - Her iki widget'ta ☀️ / 🌙 butonu açık ve koyu tema arasında geçiş yapar (seçilmediyse uygulamanın temasını izler).
- **Çift SIM desteği:** Sinyal, teknoloji ve operatör, mobil verinin kullanıldığı SIM'den okunur. Veri SIM'i değiştirilince uygulama yeni SIM'e geçer.
- **Canlı bağlantı bilgisi:** Hız Testi kartındaki `Turkcell · 4G (LTE)` bilgisi sinyal değiştikçe güncellenir (ör. 4G → 5G geçişi hemen görünür).
- **Pil dostu:** Uygulama arka plandayken sinyal ve ağ dinleyicileri durur, öne gelince güncel değer okunup yeniden başlar.
- **Gizlilik politikası:** Uygulama ilk açılışta gizlilik politikasını bir pencere içinde gösterir. "Bir daha gösterme" işaretlenip kapatılırsa bir daha kendiliğinden açılmaz. Sayfa altındaki "Gizlilik politikası" bağlantısıyla her zaman açılabilir. İletişim e-posta ile.
- **Çökme yerine anlaşılır hata ekranı:** Beklenmedik bir hata olursa uygulama kapanmak yerine hatayı ekranda gösterir.

## Platform desteği

| Android sürümü | Durum |
|---|---|
| 10 ve üzeri (API 29+) | Tam destek: dBm, 0–100 puan, RSRP / RSRQ / SINR |
| 9 (API 28) | Çalışır. Sadece telefonun 0–4 seviyesi okunur, 0–100 puana ölçeklenir. dBm gösterilmez. |
| 7 – 8 (API 24–27) | Kurulur, açılınca "Android 9 ve üzeri gerekli" mesajı gösterilir |
| 6 ve altı | Kurulamaz (React Native'in alt sınırı API 24) |

**iOS (kısmi; derleniyor, henüz iPhone'da denenmedi).** Apple sinyal gücünü (dBm, çubuk sayısı), operatör adını, baz istasyonunu, Wi-Fi sinyalini ve çevredeki Wi-Fi ağlarını uygulamalara vermiyor. iPhone'da şunlar için kod var: hız testi, yük altında gecikme, kararlılık / sürekli izleme, paket hızı, bağlantı bilgisi, VPN, kopma kaydı, DNS ve servis gecikmesi, ağdaki cihazlar. İlk sekmede sinyal yerine ağ türü (5G SA / NSA, 4G…) gösterilir. Widget'lar ve ikon kısayolları yok.

Mac olmadan derlemek için (Expo hesabı yeterli, simülatör sürümü üretir):

```bash
npx eas-cli@latest build -p ios --profile ios-simulator
```

## Teknoloji

| | |
|---|---|
| Framework | Expo SDK 58, React Native 0.88, React 19 |
| Dil | TypeScript (arayüz), Kotlin (native modül) |
| Native API | `TelephonyManager`, `SignalStrength`, `TelephonyCallback` (Android 12+), `PhoneStateListener` (Android 9–11) |
| Hız testi | Cloudflare (`speed.cloudflare.com`), ölçüm yöntemi Cloudflare'in açık kaynak [`@cloudflare/speedtest`](https://github.com/cloudflare/speedtest) kütüphanesini izler |
| Ek bağımlılık | Yok. Sadece `expo`, `expo-status-bar`, `expo-splash-screen` ve `expo-system-ui` kullanılıyor. |

## Proje yapısı

```
├─ App.tsx                     Üst panel, tema butonu, sekmeler, sinyal ekranı, hata ekranı
├─ index.ts                    Giriş noktası (App.tsx'i başlatır)
├─ app.json                    Uygulama adı, sürüm, paket adı, ikon ve splash ayarları
├─ assets/images/              Uygulama ikonu ve splash görselleri
├─ locales/tr.json            Ana ekrandaki Türkçe uygulama adı
├─ scripts/build-privacy-page.mjs  policy.json → web sitesindeki gizlilik sayfası (azatates.com)
├─ src/
│  ├─ appInfo.ts              Sürüm ve politika tarihi (app.json'dan), alt bilgi yazısı
│  ├─ AppFooter.tsx           Sayfa altı: sürüm + gizlilik politikası bağlantısı
│  ├─ privacy/
│  │  ├─ policy.json           Gizlilik politikası metni (Türkçe / İngilizce, tek kaynak)
│  │  └─ PrivacyPolicy.tsx     Uygulama içi gizlilik politikası penceresi
│  ├─ i18n/
│  │  ├─ strings.ts            Bütün metinler (Türkçe / İngilizce)
│  │  └─ index.tsx             Dil seçimi (LanguageProvider, useI18n)
│  ├─ theme.tsx                Açık/koyu renk paletleri, tema tercihi (ThemeProvider)
│  ├─ info/
│  │  └─ ConnectionInfoScreen.tsx  Bağlantı Bilgisi sekmesi (IP, modem, DNS, statik IP, VPN)
│  ├─ speedtest/
│  │  ├─ history.ts            Hız testi geçmişi (son 20 test, telefonda)
│  │  ├─ share.ts              Paylaşılan sonuç metni
│  │  ├─ ShareCard.tsx         Paylaşılan sonuç resmi
│  │  ├─ UsageCard.tsx / usage.ts      "Bu hız neye yeter?"
│  │  ├─ StabilityCard.tsx / stability.ts  Bağlantı kararlılığı testi
│  │  ├─ summary.ts            Geçmiş özeti (trend, ortalamalar)
│  │  ├─ xlsx.ts / exportHistory.ts  XLSX / CSV dışa aktarma
│  │  ├─ format.ts             Hız ve tarih biçimi
│  │  ├─ cloudflare.ts         Hız testi motoru (ping, indirme, yükleme, sunucu bilgisi)
│  │  ├─ useNetwork.ts         Aktif bağlantıyı (Wi-Fi / mobil veri) izleyen hook
│  │  └─ SpeedTestScreen.tsx   Hız testi sekmesi
│  ├─ ui/
│  │  ├─ Sparkline.tsx         Kütüphanesiz çizgi grafik
│  │  ├─ SpeedGauge.tsx        Hız testi göstergesi, react-native-svg (ölçek: speedtest/gauge.ts)
│  │  ├─ haptics.ts            Test bitince kısa titreşim (izin gerektirmez)
│  │  └─ SignalChart.tsx       "Son 2 dakika" sinyal grafiği
│  └─ signal/
│     ├─ WifiCard.tsx          Wi-Fi sinyal kartı
│     ├─ useWifiSignal.ts      Wi-Fi sinyalini 2 sn'de bir okuyan hook
│     ├─ useSampleHistory.ts   Grafik için son 2 dakikanın örnekleri
│     ├─ wifi.ts               Frekans → bant / kanal, Wi-Fi standardı
│     ├─ useSignalStrength.ts  Native modülü dinleyen React hook'u
│     ├─ levels.ts             dBm → 0–100 puan hesabı, teknoloji etiketleri
│     └─ metrics.ts            RSRP/RSRQ/SINR açıklamaları, ideal aralıklar, durum eşikleri
└─ modules/signal-strength/    Yerel Expo native modülü
   ├─ expo-module.config.json
   ├─ index.ts                 Modülün TypeScript arayüzü
   └─ android/src/main/java/expo/modules/signalstrength/
      ├─ SignalStrengthModule.kt
      ├─ SignalWidgetProvider.kt   Mobil sinyal widget'ı
      ├─ SpeedWidgetProvider.kt    Hız testi widget'ı
      ├─ SignalTileService.kt      Hızlı Ayarlar kutucuğu
      ├─ AppShortcuts.kt           Uygulama ikonuna uzun basınca çıkan kısayollar
      ├─ CellInfoReader.kt         Baz istasyonu bilgisi
      ├─ NetTools.kt               DNS ve servis gecikmesi ölçümü
      └─ WidgetStyle.kt            Widget teması ve dili
```

`android/` klasörü `npx expo prebuild` ile her seferinde yeniden üretiliyor. Bu yüzden repoda tutulmuyor ve elle düzenlenmemeli.

## Kurulum

### Gereksinimler

- Node.js (LTS)
- JDK 17
- Android Studio (Android SDK ve Platform-Tools)
- `ANDROID_HOME` ortam değişkeni ve `platform-tools` klasörü PATH'te

### Projeyi çalıştırma

```bash
git clone https://github.com/azatates7/SignalStrength.git
cd SignalStrength
npm install
```

USB hata ayıklaması açık bir telefon bağlıyken geliştirme modunda çalıştırmak için:
```bash
npx expo run:android
```
JS değişiklikleri telefona anında yansır. Kotlin dosyası değiştiğinde komutu tekrar çalıştırın.

> Emülatör gerçek sinyal ölçemez. Sinyal değerleri emülatörün **Extended controls → Cellular** ekranından elle değiştirilebilir. Gerçek ölçüm için fiziksel bir cihaz gerekir.

## Testler

Birim testleri Jest (`jest-expo`) ile çalışır; testler kodun yanındaki `__tests__/` klasörlerindedir.

```bash
npm test
```

Kapsanan: sinyal puanı ve kalite seviyeleri (`levels`), RSRP/RSRQ/SINR/Wi-Fi değerlendirmesi (`metrics`), Wi-Fi bant/kanal/standart (`wifi`), test geçmişi (`history`), paylaşılan metin (`share`), dakikada 3 test sınırı (`rateLimit`), ping hesapları (`cloudflare`) ve gizlilik politikası metninin iki dilde aynı yapıda olması.

## APK oluşturma

```bash
npx expo prebuild --clean
cd android
./gradlew assembleRelease      # Windows: .\gradlew assembleRelease
```

APK şu konumda oluşur: `android/app/build/outputs/apk/release/app-release.apk`. Telefona kopyalanıp doğrudan kurulabilir.

`prebuild --clean` adımı şu durumlarda gerekli:
- `app.json` değiştiğinde (ad, sürüm, ikon)
- Native modül (Kotlin) değiştiğinde
- Paket eklenip çıkarıldığında

Sadece `.ts` / `.tsx` dosyaları değiştiyse doğrudan `gradlew assembleRelease` çalıştırmak yeterli.

> Bu yöntemle üretilen APK debug anahtarıyla imzalanır ve test için uygundur. Play Store için aşağıdaki EAS adımlarını kullanın.

## Uygulama boyutu (R8)

Release derlemede kod küçültme (R8) ve kullanılmayan kaynakların temizlenmesi açık (`app.json` → `expo-build-properties`). Sadece release derlemeyi etkiler; `expo run:android` ile alınan debug derleme değişmez. Native kod değiştikten sonra uygulamayı mutlaka **release** derlemeyle telefonda deneyin.

## Play Store'a yayınlama

```bash
npm i -g eas-cli
eas login
eas build:configure
eas build -p android --profile production
```

Sonuç olarak imzalı bir `.aab` dosyası üretilir. Bu dosya Play Console'a yüklenir. EAS imza anahtarını (keystore) kendisi yönetir.

**Gizlilik politikası:** Uygulama konum izni istediği için Play Console herkese açık bir gizlilik politikası adresi istiyor. Sayfa kişisel web sitesinde (BasicSpringBootWebApp projesi) statik dosya olarak yayınlanır: `https://azatates.com/privacy/signal-strength` (dil: `?lang=tr` / `?lang=en`). Play Console → *Uygulama içeriği → Gizlilik politikası* alanına bu adres girilir. Uygulama politikayı kendi içinde gösterir; web sayfası yalnızca mağazanın istediği herkese açık adres içindir. Metin `src/privacy/policy.json` dosyasında; değiştirince `node scripts/build-privacy-page.mjs` çalıştırın — dosya, bu projeyle aynı klasördeki web sitesi reposuna `src/main/resources/static/privacy/signal-strength.html` olarak yazılır (repo başka yerdeyse çıktı yolunu argüman olarak verin). Sonra web sitesini commit edip yeniden yayınlayın. İzin, sunucu veya veri saklama eklenirse *Veri güvenliği* formu da güncellenmeli.

## Sürüm ve gizlilik politikası tarihi

İkisi de **tek yerde**, `app.json` içinde tutulur; başka hiçbir dosyada yazılmaz:

```json
"version": "10.0.0",
"android": { "versionCode": 10 },
"extra": { "privacyPolicyDate": "2026-11" }
```

| Alan | Açıklama |
|---|---|
| `version` | Kullanıcının gördüğü sürüm. Ekranın altındaki `Sinyal Ölçer v10.0` yazısı buradan okunur. |
| `versionCode` | Play Store'un iç sürüm numarası. **Her yüklemede en az 1 artmalı.** |
| `extra.privacyPolicyDate` | Gizlilik politikasının yürürlük tarihi (YIL-AY). Uygulamada ve web sayfasında "Kasım 2026" / "November 2026" olarak gösterilir. |

Politika metni (`src/privacy/policy.json`) tarihi içermez, yerine `{date}` yazar. Politika değişince tarihi `app.json`'da güncelleyip `node scripts/build-privacy-page.mjs` çalıştırın. `package.json` içinde sürüm alanı yoktur. Değişiklikten sonra `npx expo prebuild --clean` çalıştırın.

## Nasıl çalışır

### Sinyal okuma

Native modül (`SignalStrengthModule.kt`) JS tarafına şu fonksiyonları sağlar:

| Fonksiyon / olay | Açıklama |
|---|---|
| `getCurrent()` | Anlık tek okuma |
| `startListening()` / `stopListening()` | Sinyal değiştikçe `onSignalChange` olayı gönderir |
| `getNetworkInfo()` / `startNetworkListening()` | Aktif bağlantının tipi (Wi-Fi, mobil veri…) ve değişiklikleri |
| `getThemePreference()` / `setThemePreference()` | Tema tercihini Android SharedPreferences'ta saklar |

5G NSA bağlantılarında LTE ve NR birlikte raporlanır. Bu durumda en yeni teknoloji (NR) seçilir.

Çift SIM'li telefonlarda okuma, `SubscriptionManager.getDefaultDataSubscriptionId()` ile bulunan mobil veri SIM'i üzerinden yapılır. Uygulama arka plana geçince dinleyiciler durdurulur, öne gelince yeniden başlatılır.

### 0–100 puan hesabı

Puan, dBm değerinin bağlantı teknolojisine göre belirlenen aralıktaki yerinden hesaplanır (`src/signal/levels.ts`):

| Teknoloji | 0 puan | 100 puan |
|---|---|---|
| 5G / 4G (RSRP) | −125 dBm | −75 dBm |
| 3G (RSCP) | −115 dBm | −65 dBm |
| 2G (RSSI) | −110 dBm | −60 dBm |

| Puan | Etiket |
|---|---|
| 0 | Sinyal yok |
| 1–20 | Çok zayıf |
| 21–40 | Zayıf |
| 41–60 | Orta |
| 61–80 | İyi |
| 81–100 | Mükemmel |

### Detay değerleri ve ideal aralıklar

| Ekrandaki ad | Teknik ad | Mükemmel | İyi | Orta | Zayıf |
|---|---|---|---|---|---|
| Sinyal gücü | RSRP | ≥ −80 dBm | −80 … −90 | −90 … −100 | < −100 dBm |
| Sinyal kalitesi | RSRQ | ≥ −10 dB | −10 … −15 | −15 … −20 | < −20 dB |
| Parazit oranı | SINR | ≥ 20 dB | 13 … 20 | 0 … 13 | < 0 dB |
| Telefonun çubuk göstergesi | Android seviyesi | 4 | 3 | 2 | 0–1 |

RSRP, RSRQ ve SINR sadece 4G ve 5G bağlantılarda ölçülür. 3G ve 2G'de bu kartlar gizlenir. Açıklama metinleri ve eşikler `src/signal/metrics.ts` dosyasından değiştirilebilir.

### Hız testi

1. **Sunucu bilgisi:** `speed.cloudflare.com/meta` adresinden servis sağlayıcı adı ve en yakın Cloudflare sunucusunun konumu alınır.
2. **Ping:** 11 küçük istek gönderilir. İlki bağlantı kurulumunu içerdiği için sayılmaz. Kalanların medyanı ping, ardışık farkların ortalaması dalgalanma (jitter) olarak gösterilir. Sunucunun işlem süresi `Server-Timing` başlığından okunup düşülür.
3. **İndirme / yükleme:** 100 KB'tan başlayarak büyüyen dosyalar aktarılır. Bir aktarım yaklaşık 1 saniyeyi geçince daha büyük boyuta geçilmez. Her yön en fazla yaklaşık 10 saniye sürer. Sonuç, anlamlı uzunluktaki ölçümlerin 90. yüzdelik değeridir.

| | Mükemmel | İyi | Orta | Zayıf |
|---|---|---|---|---|
| Ping | ≤ 20 ms | ≤ 50 ms | ≤ 100 ms | > 100 ms |
| İndirme | ≥ 100 Mbps | ≥ 25 Mbps | ≥ 5 Mbps | < 5 Mbps |
| Yükleme | ≥ 50 Mbps | ≥ 10 Mbps | ≥ 2 Mbps | < 2 Mbps |

### dBm nedir?

dBm, telefona ulaşan sinyalin gücünü 1 miliwatt'a göre ölçen bir birimdir. Değerler her zaman eksidir ve **sıfıra ne kadar yakınsa sinyal o kadar güçlüdür.** Ölçek logaritmik: her 10 dBm'lik fark, sinyal gücünde 10 kat fark demektir. Örneğin −80 dBm, −90 dBm'den 10 kat güçlüdür.

## Bilinen kısıtlar

- **Çift SIM:** Aynı anda yalnızca mobil veri SIM'inin sinyali gösterilir; diğer SIM gösterilmez.
- **Android 9:** dBm ve detay değerleri gösterilmez. Bu sürümde izin istemeyen public API'lerde bu veriler bulunmuyor.
- **Splash ekranı:** Açılış ekranı her zaman koyu. Uygulama içinde açık tema seçilse de açılışta bir an koyu ekran görünür.
- **Operatör adı:** Ad, operatörün yayınladığı haliyle gösterilir. Büyük/küçük harf operatöre göre değişebilir.
- **Hız testi sonuçları:** Ölçüm tek bir Cloudflare sunucusuna yapılır. Speedtest.net gibi farklı sunucular kullanan uygulamalarla sonuçlar birebir aynı olmayabilir.
- **Wi-Fi adı (SSID):** Android bunun için konum izni ve açık konum servisi istiyor. İzin verilmezse ad gösterilmez, test yine çalışır. Konum kapalıysa uygulama konum ayarlarına yönlendirir.

## Lisans

MIT © 2026 Azat Ateş. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.