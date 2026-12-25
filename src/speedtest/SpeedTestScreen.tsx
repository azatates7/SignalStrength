// "Hız Testi" sekmesi: bağlantı bilgisi, ping / indirme / yükleme ölçümü.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import type { NetworkInfo } from '../../modules/signal-strength';
import { AppFooter } from '../AppFooter';
import { IS_IOS } from '../Permissions';
import { useI18n, type Lang, type Strings } from '../i18n';
import { cityName } from '../i18n/Strings';
import { techLabel } from '../signal/Levels';
import { rate, type Rating } from '../signal/Metrics';
import { useTheme } from '../Theme';
import {
  CancelToken,
  TestCancelled,
  fetchMeta,
  runSpeedTest,
  toErrorInfo,
  type ConnectionMeta,
  type Phase,
  type SpeedErrorInfo,
  type SpeedResult,
} from './Cloudflare';
import { formatDateTime, formatMbps } from './Format';
import { addEntry, loadHistory, saveHistory, type HistoryEntry } from './History';
import { MAX_TESTS, recordStart, waitMs } from './RateLimit';
import { buildShareText } from './Share';
import { ShareCard } from './ShareCard';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { useCellularName, useNetwork, useWifiName, type WifiNameState } from './UseNetwork';
import { BloatCard } from './BloatCard';
import { METERED_LIMITS, MeteredCard, type MeteredMode } from './MeteredCard';
import { PlanCard } from './PlanCard';
import { StabilityCard } from './StabilityCard';
import { UsageCard } from './UsageCard';
import { averagesByType, downloadTrend, type Average } from './Summary';
import { shareHistory } from './ExportHistory';
import { Sparkline } from '../ui/Sparkline';
import { SpeedGauge } from '../ui/SpeedGauge';
import { Card } from '../ui/UI';
import { haptic } from '../ui/Haptics';
import { onSuccessfulTest } from '../review/Review';

// Canlı grafik: en fazla 5 örnek/sn, yön başına en fazla 150 örnek
const SAMPLE_EVERY_MS = 200;
const MAX_SAMPLES = 150;
type Series = { download: number[]; upload: number[] };

// Yön başına veri sınırı; kotalı bağlantıda (mobil veri) sınırlar MeteredCard'da
const UNMETERED_LIMIT = 300e6;

// Durum etiketleri: [Mükemmel, İyi, Orta] alt sınırları; altı "Zayıf"
const rateDownload = (mbps: number) => rate(mbps, [100, 25, 5]);
const rateUpload = (mbps: number) => rate(mbps, [50, 10, 2]);
const ratePing = (ms: number) => rate(-ms, [-20, -50, -100]); // Ping'de düşük değer iyidir

type Status = 'idle' | 'running' | 'done' | 'error';

/**
 * active: sekme şu an görünür mü. Sekme açıldığında test kendiliğinden başlar;
 * sağlayıcı bilgisi de yalnızca sekme açıkken alınır.
 * startRequest: her artışında test başlatılır (ana ekrandaki hız testi widget'ının "Başlat" butonu).
 */
export function SpeedTestScreen({ active, startRequest = 0 }: { active: boolean; startRequest?: number }) {
  const { colors: c, tone } = useTheme();
  const { t, lang, locale } = useI18n();
  const { info } = useNetwork();
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<SpeedErrorInfo>();
  const [lastTestAt, setLastTestAt] = useState<number>(); // Son tamamlanan testin zamanı
  const [meta, setMeta] = useState<ConnectionMeta>();
  const [metaFailed, setMetaFailed] = useState(false);
  const [phase, setPhase] = useState<Phase>();
  const [liveMbps, setLiveMbps] = useState<number>();
  const [series, setSeries] = useState<Series>({ download: [], upload: [] });
  const lastSampleAt = useRef(0);
  // Kararlılık testi sürerken hız testi başlamaz (ikisi aynı anda ölçüm yapmasın)
  const [stabilityRunning, setStabilityRunning] = useState(false);
  const [values, setValues] = useState<Partial<SpeedResult>>({});
  const tokenRef = useRef<CancelToken | undefined>(undefined);
  const [waitSec, setWaitSec] = useState(0); // Deneme sınırı dolduysa kalan süre
  // Mobil veride test boyutu; uygulama her açıldığında hafif testle başlar
  const [meteredMode, setMeteredMode] = useState<MeteredMode>('light');
  const autoPending = useRef(false);
  // Son 20 test (telefonda saklanır) ve bu oturumdaki son başarılı test (paylaşmak için)
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const [lastEntry, setLastEntry] = useState<HistoryEntry>();
  const shareRef = useRef<ViewInstance>(null);
  const [sharing, setSharing] = useState(false);

  const shareText = (e: HistoryEntry) => Share.share({ message: buildShareText(e, t, lang, locale) }).catch(() => {});

  // Sonuç kartı PNG'ye çevrilip paylaşılır; resim oluşturulamazsa metin olarak paylaşılır
  async function shareImage(e: HistoryEntry) {
    if (sharing) return;
    setSharing(true);
    try {
      const uri = await captureRef(shareRef, { format: 'png', quality: 1, result: 'tmpfile' });
      if (!(await Sharing.isAvailableAsync())) throw new Error('sharing unavailable');
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: t.speed.share });
    } catch {
      await shareText(e);
    } finally {
      setSharing(false);
    }
  }
  // Bağlantı anahtarı: tip + VPN. VPN açılıp kapanınca da yeni bağlantı sayılır (ölçüm yolu değişir)
  const connKey = `${info.type}${info.vpn ? '+vpn' : ''}`;
  const prevConn = useRef(connKey);

  // Ekrandan çıkılırsa / uygulama kapanırsa devam eden testi durdur
  useEffect(() => () => tokenRef.current?.cancel(), []);

  const online = info.connected;

  // Sekme açıkken servis sağlayıcı ve sunucu bilgisini al (tek küçük istek, ~1 KB).
  // Bağlantı değişince (Wi-Fi ↔ mobil) yeniden alınır.
  useEffect(() => {
    setMeta(undefined);
    setMetaFailed(false);
  }, [connKey]);
  useEffect(() => {
    if (!active || !online || meta || status === 'running') return;
    let alive = true;
    fetchMeta()
      .then((m) => alive && (setMeta(m), setMetaFailed(false)))
      .catch(() => alive && setMetaFailed(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, online, connKey, meta]);

  // Deneme sınırı dolduysa geri sayım
  useEffect(() => {
    if (waitSec <= 0) return;
    const id = setInterval(() => setWaitSec(Math.ceil(waitMs() / 1000)), 1000);
    return () => clearInterval(id);
  }, [waitSec > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Otomatik test: sekme açılınca, bağlantı tipi değişince (Wi-Fi ↔ mobil) ve bağlantı geri
  // gelince test kendiliğinden başlar. "autoPending" bekleyen bir otomatik test olduğunu tutar;
  // bağlantı hazır olunca (internet var, test sürmüyor, deneme sınırı dolmamış) çalıştırılır.
  useEffect(() => {
    if (active) autoPending.current = true;
  }, [active]);

  // Widget'taki "Başlat": kullanıcı istediği için mobil veride de başlar. Test zaten sürüyorsa yok sayılır.
  const manualPending = useRef(false);
  useEffect(() => {
    if (startRequest > 0 && status !== 'running') manualPending.current = true;
  }, [startRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bağlantı tipi (veya VPN) değişince eski test geçersiz olur: durdur. Bağlantı koptuysa değerleri temizle;
  // yeni bir bağlantı geldiyse (bağlantı yok → Wi-Fi da dahil) otomatik testi beklemeye al.
  useEffect(() => {
    const prev = prevConn.current;
    prevConn.current = connKey;
    if (prev === connKey) return;
    tokenRef.current?.cancel();
    tokenRef.current = undefined; // Durdurulan testin geç gelen sonuçları ekrana yazılmasın
    setPhase(undefined);
    setLiveMbps(undefined);
    if (info.type === 'none') {
      setValues({});
      setError(undefined);
      setStatus('idle');
      return;
    }
    setStatus((s) => (s === 'running' ? 'idle' : s));
    autoPending.current = true;
  }, [connKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bekleyen otomatik testi koşullar uygun olduğunda başlat. Bağlantı geri gelirken Android önce
  // "ağ var, internet yok" sonra "internet var" bildirebildiği için internetin gelmesi de beklenir.
  useEffect(() => {
    if (!active || !online || status === 'running' || stabilityRunning) return;
    // Widget'tan gelen istek: hemen (deneme sınırı doluysa start() bekleme süresini gösterir)
    if (manualPending.current) {
      manualPending.current = false;
      autoPending.current = false;
      start();
      return;
    }
    if (!autoPending.current || waitSec > 0) return;
    autoPending.current = false;
    // Mobil veride (kotalı bağlantı) test kendiliğinden başlamaz; kullanıcı uyarıyı görüp kendisi başlatır
    if (info.metered) return;
    start(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, online, connKey, status, waitSec, startRequest, stabilityRunning]);

  async function start(auto = false) {
    // 1 dakikada en fazla 3 test. Otomatik testse süre dolunca kendiliğinden başlar.
    const wait = waitMs();
    if (wait > 0) {
      if (auto) autoPending.current = true;
      setWaitSec(Math.ceil(wait / 1000));
      return;
    }
    recordStart();
    setWaitSec(0);
    tokenRef.current?.cancel(); // Önceki test sürüyorsa durdur
    const token = new CancelToken();
    tokenRef.current = token;
    // Bu test yerine yenisi başlatıldıysa eski testin sonuçları ekrana yazılmaz
    const current = () => tokenRef.current === token;
    setStatus('running');
    setError(undefined);
    setValues({});
    setLastEntry(undefined);
    setLiveMbps(undefined);
    setSeries({ download: [], upload: [] });
    setPhase('meta');
    try {
      // Servis sağlayıcı ve sunucu bilgisi; alınamazsa test yine de yapılır
      const m = await fetchMeta().catch(() => undefined);
      if (!current()) return;
      setMeta(m);
      setMetaFailed(!m);
      const result = await runSpeedTest(
        token,
        (p) => {
          if (!current()) return;
          setPhase(p.phase);
          if (p.mbps !== undefined) {
            setLiveMbps(p.mbps);
            const dir = p.phase === 'upload' ? 'upload' : p.phase === 'download' ? 'download' : undefined;
            const now = Date.now();
            if (dir && now - lastSampleAt.current >= SAMPLE_EVERY_MS) {
              lastSampleAt.current = now;
              const mbps = p.mbps;
              setSeries((sr) => ({ ...sr, [dir]: [...sr[dir], mbps].slice(-MAX_SAMPLES) }));
            }
          }
          if (p.pingMs !== undefined) setValues((v) => ({ ...v, pingMs: p.pingMs }));
          if (p.partial) {
            setValues((v) => ({ ...v, ...p.partial }));
            setLiveMbps(undefined);
          }
        },
        info.metered ? METERED_LIMITS[meteredMode] : UNMETERED_LIMIT,
      );
      if (!current()) return;
      setValues(result);
      setStatus('done');
      haptic('success');
      onSuccessfulTest(result.downloadMbps);
      const at = Date.now();
      setLastTestAt(at);
      const entry: HistoryEntry = {
        at,
        type: info.type,
        vpn: info.vpn || undefined,
        isp: m?.isp,
        pingMs: result.pingMs,
        jitterMs: result.jitterMs,
        downloadMbps: result.downloadMbps,
        uploadMbps: result.uploadMbps,
      };
      setLastEntry(entry);
      setHistory((h) => {
        const next = addEntry(h, entry);
        saveHistory(next);
        return next;
      });
    } catch (e) {
      if (!current()) return;
      if (e instanceof TestCancelled) {
        setStatus('idle');
      } else {
        setError(toErrorInfo(e));
        setStatus('error');
        haptic('error');
        setLastTestAt(Date.now());
      }
    } finally {
      if (current()) {
        setPhase(undefined);
        setLiveMbps(undefined);
      }
    }
  }

  const running = status === 'running';
  const measuring = running && (phase === 'download' || phase === 'upload');
  // İbre: ölçüm sırasında anlık hız, bitince indirme hızı; ping sırasında ve boşta 0
  const gaugeMbps = measuring ? liveMbps : !running && status === 'done' ? values.downloadMbps : undefined;
  const pinging = running && (phase === 'ping' || phase === 'meta');
  const uploading = running && phase === 'upload';

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <ConnectionCard info={info} meta={meta} metaFailed={metaFailed} />

      {/* Ana gösterge: test sırasında canlı hız, bitince indirme hızı */}
      <View style={[styles.gauge, { backgroundColor: c.card }]}>
        <Text style={[styles.gaugeLabel, { color: c.textMuted }]}>
          {running && phase
            ? t.phase[phase]
            : status === 'done'
              ? t.speed.gaugeDownload
              : status === 'error'
                ? t.speed.gaugeFailed
                : !online
                  ? t.speed.noInternet
                  : waitSec > 0
                    ? t.speed.waitGauge(waitSec)
                    : t.speed.tapToStart}
        </Text>
        <SpeedGauge mbps={gaugeMbps} direction={uploading ? 'upload' : 'download'}>
          <Text style={[styles.gaugeValue, { color: c.text }]} maxFontSizeMultiplier={1.2}>
            {running
              ? pinging
                ? formatMs(values.pingMs)
                : formatMbps(liveMbps, lang)
              : formatMbps(values.downloadMbps, lang)}
          </Text>
          <Text style={[styles.gaugeUnit, { color: c.textMuted }]} maxFontSizeMultiplier={1.2}>
            {pinging ? 'ms' : `${uploading ? '↑' : '↓'} Mbps`}
          </Text>
        </SpeedGauge>
        {running && !measuring ? <ActivityIndicator color={c.textMuted} style={styles.spinner} /> : null}
        <LiveChart series={series} phase={running ? phase : undefined} done={status === 'done'} />
      </View>

      <View style={styles.tiles}>
        <ResultTile
          title={t.speed.ping}
          value={formatMs(values.pingMs)}
          unit="ms"
          rating={status === 'done' && values.pingMs !== undefined ? ratePing(values.pingMs) : undefined}
          active={running && phase === 'ping'}
          sub={values.jitterMs !== undefined ? `±${formatMs(values.jitterMs)} ms` : undefined}
        />
        <ResultTile
          title={t.speed.download}
          value={formatMbps(values.downloadMbps, lang)}
          unit="Mbps"
          rating={status === 'done' && values.downloadMbps !== undefined ? rateDownload(values.downloadMbps) : undefined}
          active={running && phase === 'download'}
        />
        <ResultTile
          title={t.speed.upload}
          value={formatMbps(values.uploadMbps, lang)}
          unit="Mbps"
          rating={status === 'done' && values.uploadMbps !== undefined ? rateUpload(values.uploadMbps) : undefined}
          active={running && phase === 'upload'}
          sub={values.uploadError ? t.speed.notMeasured : undefined}
        />
      </View>

      {/* Mobil veri: hafif / tam test seçimi (test sürerken gizli) */}
      {online && info.metered && !running ? <MeteredCard mode={meteredMode} onChange={setMeteredMode} /> : null}

      <Pressable
        onPress={running ? () => tokenRef.current?.cancel() : () => start()}
        disabled={!running && (!online || waitSec > 0 || stabilityRunning)}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: running || !online || waitSec > 0 ? c.segment : c.accent, opacity: pressed ? 0.8 : 1 },
        ]}
        accessibilityRole="button"
      >
        <Text style={[styles.buttonText, { color: running || !online || waitSec > 0 ? c.textMuted : c.onAccent }]}>
          {running
            ? t.speed.stop
            : waitSec > 0
              ? t.speed.wait(waitSec)
              : status === 'done' || status === 'error'
                ? t.speed.retest
                : info.metered && meteredMode === 'light'
                  ? t.speed.startLight
                  : t.speed.start}
        </Text>
      </Pressable>
      {status === 'done' && lastEntry ? (
        <>
          <Pressable
            onPress={() => shareImage(lastEntry)}
            disabled={sharing}
            style={({ pressed }) => [styles.button, styles.secondaryButton, { backgroundColor: c.segment, opacity: pressed || sharing ? 0.7 : 1 }]}
            accessibilityRole="button"
          >
            <Text style={[styles.secondaryText, { color: c.text }]}>{t.speed.share}</Text>
          </Pressable>
          <Pressable onPress={() => shareText(lastEntry)} hitSlop={8} style={styles.textShare} accessibilityRole="button">
            <Text style={[styles.historyAction, { color: c.accent }]}>{t.speed.shareAsText}</Text>
          </Pressable>
          <ShareCard entry={lastEntry} viewRef={shareRef} />
        </>
      ) : null}
      {lastTestAt && !running ? (
        <Text style={[styles.note, { color: c.textMuted }]}>{t.speed.lastTest(formatDateTime(lastTestAt, locale))}</Text>
      ) : null}
      {waitSec > 0 && !running ? (
        <Text style={[styles.note, { color: c.textMuted }]}>{t.speed.rateLimit(MAX_TESTS)}</Text>
      ) : null}

      {status === 'error' && error ? (
        <Text style={[styles.note, { color: c.textSoft }]}>{t.speed.failed(formatError(error, t))}</Text>
      ) : null}
      {values.uploadError ? (
        <Text style={[styles.note, { color: c.textSoft }]}>{t.speed.uploadFailed(formatError(values.uploadError, t))}</Text>
      ) : null}
      {status === 'done' && values.bytesUsed ? (
        <Text style={[styles.note, { color: c.textMuted }]}>{t.speed.dataUsed(Math.round(values.bytesUsed / 1e6))}</Text>
      ) : null}

      {status === 'done' ? <BloatCard result={values} /> : null}

      <PlanCard info={info} result={lastEntry} history={history} />

      {status === 'done' && values.downloadMbps !== undefined ? <UsageCard result={values} /> : null}

      <StabilityCard online={online} disabled={running} onRunningChange={setStabilityRunning} />


      <HistoryCard
        entries={history}
        onClear={() => {
          setHistory([]);
          saveHistory([]);
        }}
      />

      <ExplainCard />

      <Text style={[styles.source, { color: c.textFaint }]}>{t.speed.source}</Text>
      <AppFooter style={styles.version} />
    </ScrollView>
  );
}

function ConnectionCard({
  info,
  meta,
  metaFailed,
}: {
  info: NetworkInfo;
  meta?: ConnectionMeta;
  metaFailed: boolean;
}) {
  const { colors: c, tone } = useTheme();
  const { t, lang } = useI18n();
  const wifi = useWifiName(info);
  const cell = useCellularName(info);
  // Durum yalnızca iki türlü: internete bağlı / bağlantı yok
  const hasInternet = info.connected && info.validated;
  const dot = hasInternet ? '#22c55e' : '#ef4444';
  const statusText = hasInternet ? t.conn.connected : t.net.none;
  // Mobil ağda operatör adı SIM'den gelir ve teknolojiyle yazılır (ör. "Turkcell · 4G (LTE)");
  // Wi-Fi'de Cloudflare'in verdiği ağ bilgisinden
  const operator = cell.operator ?? meta?.isp;
  const isp =
    info.type === 'cellular'
      ? operator && [operator, cell.technology && techLabel(cell.technology, t.common.unknown)].filter(Boolean).join(' · ')
      : meta?.isp;
  const ispDetail = meta?.asn ? `AS${meta.asn}${meta.ispRaw && meta.ispRaw !== isp ? ` · ${meta.ispRaw}` : ''}` : undefined;
  const pending = metaFailed ? t.conn.failed : info.connected ? t.conn.loading : '—';
  const server = meta?.serverCode
    ? `Cloudflare · ${cityName(meta.serverCode, lang) ?? meta.serverCity ?? meta.serverCode} (${meta.serverCode})`
    : undefined;

  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>
      <View style={styles.connHeader}>
        <View style={[styles.dot, { backgroundColor: tone(dot) }]} />
        <Text style={[styles.connType, { color: c.text }]} numberOfLines={1}>
          {statusText}
        </Text>
      </View>
      <Row label={t.conn.type} value={t.net[info.type]} />
      {info.type === 'wifi' ? <WifiNameRow {...wifi} /> : null}
      <Row label={t.conn.isp} value={isp} sub={ispDetail} placeholder={pending} />
      <Row label={t.conn.server} value={server} placeholder={pending} last />
    </View>
  );
}

const wifiStateText = (state: WifiNameState, t: Strings) => (state === 'loading' ? t.conn.reading : undefined);

// Android, Wi-Fi adını yalnızca konum izni varsa veriyor; izin ancak kullanıcı isterse sorulur
function WifiNameRow({
  ssid,
  state,
  requestPermission,
  retry,
  openSettings,
  openLocationSettings,
}: ReturnType<typeof useWifiName>) {
  const { colors: c } = useTheme();
  const { t } = useI18n();
  const action =
    state === 'needPermission' || state === 'denied'
      ? { label: t.conn.show, onPress: requestPermission, hint: IS_IOS ? t.ios.locationHint : t.conn.locationHint }
      : state === 'blocked'
        ? { label: t.conn.openSettings, onPress: openSettings, hint: IS_IOS ? t.ios.locationHint : t.conn.locationHint }
        : state === 'locationOff'
          ? // İzin var ama telefonun konum servisi kapalı: konum ayarlarına yönlendir
            { label: t.conn.turnOnLocation, onPress: openLocationSettings, hint: t.conn.locationOffHint }
          : state === 'unavailable'
            ? { label: t.conn.retry, onPress: retry, hint: t.conn.unavailableHint }
            : undefined;

  return (
    <View style={[styles.row, { borderBottomColor: c.barOff, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Text style={[styles.rowLabel, { color: c.textMuted }]}>{t.conn.wifiName}</Text>
      {action ? (
        <View style={styles.wifiAction}>
          <Pressable onPress={action.onPress} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.rowValue, { color: c.accent }]}>{action.label}</Text>
          </Pressable>
          <Text style={[styles.wifiHint, { color: c.textFaint }]}>{action.hint}</Text>
        </View>
      ) : (
        <Text style={[styles.rowValue, { color: ssid ? c.text : c.textFaint }]} numberOfLines={2}>
          {ssid ?? wifiStateText(state, t) ?? '—'}
        </Text>
      )}
    </View>
  );
}

function Row({
  label,
  value,
  sub,
  placeholder,
  last,
}: {
  label: string;
  value?: string;
  sub?: string; // Değerin altında küçük ek bilgi
  placeholder?: string;
  last?: boolean;
}) {
  const { colors: c } = useTheme();
  return (
    <View style={[styles.row, !last && { borderBottomColor: c.barOff, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Text style={[styles.rowLabel, { color: c.textMuted }]}>{label}</Text>
      <View style={styles.rowRight}>
        <Text style={[styles.rowValue, { color: value ? c.text : c.textFaint }]} numberOfLines={2}>
          {value ?? placeholder ?? '—'}
        </Text>
        {value && sub ? (
          <Text style={[styles.wifiHint, { color: c.textFaint }]} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function ResultTile({
  title,
  value,
  unit,
  rating,
  active,
  sub,
}: {
  title: string;
  value: string;
  unit: string;
  rating?: Rating;
  active?: boolean;
  sub?: string;
}) {
  const { colors: c, tone } = useTheme();
  const { t } = useI18n();
  const color = rating ? tone(rating.color) : undefined;
  return (
    <View
      style={[styles.tile, { backgroundColor: c.card, borderColor: active ? c.textMuted : 'transparent' }]}
      // Ekran okuyucu kutucuğu tek parça okur: "İndirme: 85 Mbps, Çok iyi"
      accessible
      accessibilityLabel={[`${title}: ${value} ${unit}`, rating ? t.rating[rating.key] : undefined, sub].filter(Boolean).join(', ')}
    >
      {/* Dar ekranlarda uzun kelimeler (Download, Excellent) bölünmesin: tek satır, gerekirse küçülür */}
      <Text style={[styles.tileTitle, { color: c.textMuted }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {title}
      </Text>
      <Text style={[styles.tileValue, { color: c.text }]} maxFontSizeMultiplier={1.3}>
        {value}
      </Text>
      <Text style={[styles.tileUnit, { color: c.textMuted }]}>{unit}</Text>
      {rating && color ? (
        <Text
          style={[styles.badge, { color, borderColor: color }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {t.rating[rating.key]}
        </Text>
      ) : null}
      {sub ? <Text style={[styles.tileSub, { color: c.textFaint }]}>{sub}</Text> : null}
    </View>
  );
}

// Ping / indirme / yükleme açıklamaları; satıra dokununca açılır
function ExplainCard() {
  const { colors: c } = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState<string>();
  const items = [
    { key: 'ping', title: t.speed.ping, text: t.speed.explainPing },
    { key: 'download', title: t.speed.download, text: t.speed.explainDownload },
    { key: 'upload', title: t.speed.upload, text: t.speed.explainUpload },
  ];
  return (
    <Card title={t.speed.explainTitle}>
      {items.map(({ key, title, text }, i) => (
        <Pressable
          key={key}
          onPress={() => setOpen((o) => (o === key ? undefined : key))}
          style={[styles.explain, i < items.length - 1 && { borderBottomColor: c.barOff, borderBottomWidth: StyleSheet.hairlineWidth }]}
          accessibilityRole="button"
          accessibilityState={{ expanded: open === key }}
        >
          <View style={styles.explainHeader}>
            <Text style={[styles.explainTitle, { color: c.text }]}>{title}</Text>
            <Text style={[styles.explainTitle, { color: c.textMuted }]}>{open === key ? '−' : '+'}</Text>
          </View>
          {open === key ? <Text style={[styles.explainText, { color: c.textSoft }]}>{text}</Text> : null}
        </Pressable>
      ))}
    </Card>
  );
}

// 10'un altındaki hızlarda bir ondalık basamak; Türkçede ondalık ayırıcı virgül
function HistoryCard({ entries, onClear }: { entries: HistoryEntry[]; onClear: () => void }) {
  const { colors: c } = useTheme();
  const { t, lang, locale } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [exportError, setExportError] = useState(false);
  if (!entries.length) return null;
  const shown = expanded ? entries : entries.slice(0, 5);
  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>
      <View style={styles.historyHeader}>
        <View style={styles.historyTitleBox}>
          <Text style={[styles.historyTitle, { color: c.text }]}>{t.history.title}</Text>
          <Text style={[styles.wifiHint, styles.historyNote, { color: c.textFaint }]}>{t.history.note}</Text>
        </View>
        <Pressable onPress={onClear} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.historyAction, { color: c.accent }]}>{t.history.clear}</Text>
        </Pressable>
      </View>
      {shown.map((e, i) => (
        <View
          key={e.at}
          style={[styles.historyRow, i < shown.length - 1 && { borderBottomColor: c.barOff, borderBottomWidth: StyleSheet.hairlineWidth }]}
        >
          <View style={styles.historyLeft}>
            <Text style={[styles.historyWhen, { color: c.text }]} numberOfLines={1}>
              {formatDateTime(e.at, locale)}
            </Text>
            <Text style={[styles.wifiHint, styles.historyNote, { color: c.textMuted }]} numberOfLines={1}>
              {[t.net[e.type] + (e.vpn ? ' (VPN)' : ''), e.isp].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <View style={styles.historyRight}>
            <Text style={[styles.historyValue, { color: c.text }]} numberOfLines={1}>
              ↓ {formatMbps(e.downloadMbps, lang)} · ↑ {formatMbps(e.uploadMbps, lang)}
              <Text style={{ color: c.textMuted }}> Mbps</Text>
            </Text>
            <Text style={[styles.wifiHint, { color: c.textMuted }]} numberOfLines={1}>
              {t.speed.ping} {Math.round(e.pingMs)} ms
            </Text>
          </View>
        </View>
      ))}
      {entries.length > 5 ? (
        <Pressable onPress={() => setExpanded((v) => !v)} hitSlop={8} style={styles.historyMore} accessibilityRole="button">
          <Text style={[styles.historyAction, { color: c.accent }]}>
            {expanded ? t.history.showLess : t.history.showAll(entries.length)}
          </Text>
        </Pressable>
      ) : null}

      <HistorySummary entries={entries} />

      <View style={styles.exportRow}>
        <Text style={[styles.historyNote, styles.wifiHint, { color: c.textMuted }]}>{t.history.export}:</Text>
        {(['xlsx', 'csv'] as const).map((format) => (
          <Pressable
            key={format}
            onPress={() => {
              setExportError(false);
              shareHistory(entries, format, t, locale).catch(() => setExportError(true));
            }}
            hitSlop={8}
            style={[styles.exportButton, { backgroundColor: c.background }]}
            accessibilityRole="button"
          >
            <Text style={[styles.historyAction, { color: c.text }]}>
              {format === 'xlsx' ? t.history.exportXlsx : t.history.exportCsv}
            </Text>
          </Pressable>
        ))}
      </View>
      {exportError ? <Text style={[styles.wifiHint, styles.historyNote, { color: c.textSoft }]}>{t.history.exportFailed}</Text> : null}
    </View>
  );
}

// Geçmiş özeti: indirme hızı trendi ve Wi-Fi / mobil ortalamaları
function HistorySummary({ entries }: { entries: HistoryEntry[] }) {
  const { colors: c } = useTheme();
  const { t, lang } = useI18n();
  const trend = downloadTrend(entries);
  const avg = averagesByType(entries);
  const line = (label: string, a?: Average) =>
    a ? (
      <View key={label} style={styles.avgRow}>
        <Text style={[styles.historyWhen, { color: c.text }]}>
          {label} <Text style={[styles.wifiHint, { color: c.textMuted }]}>({t.history.avgCount(a.count)})</Text>
        </Text>
        <Text style={[styles.historyValue, { color: c.text }]}>
          ↓ {formatMbps(a.downloadMbps, lang)} · ↑ {formatMbps(a.uploadMbps, lang)}
          <Text style={{ color: c.textMuted }}> · {Math.round(a.pingMs)} ms</Text>
        </Text>
      </View>
    ) : null;
  if (trend.length < 2 && !avg.wifi && !avg.cellular) return null;
  return (
    <View style={[styles.summary, { borderTopColor: c.barOff }]}>
      {trend.length >= 2 ? (
        <>
          <Text style={[styles.wifiHint, styles.historyNote, { color: c.textMuted }]}>{t.history.trend}</Text>
          <Sparkline values={trend} color={c.accent} gridColor={c.barOff} floor={0} minSpan={1} height={48} />
        </>
      ) : null}
      <Text style={[styles.wifiHint, styles.historyNote, styles.avgTitle, { color: c.textMuted }]}>{t.history.averages}</Text>
      {line(t.net.wifi, avg.wifi)}
      {line(t.net.cellular, avg.cellular)}
    </View>
  );
}

// Test sırasında: o anki yönün canlı hız çizgisi. Test bitince: indirme ve yükleme çizgileri.
function LiveChart({ series, phase, done }: { series: Series; phase?: Phase; done: boolean }) {
  const { colors: c, tone } = useTheme();
  const { t } = useI18n();
  const blue = tone('#3b82f6');
  if (phase === 'download' || phase === 'upload') {
    return (
      <View style={styles.liveChart}>
        <Sparkline values={series[phase]} color={phase === 'download' ? c.accent : blue} gridColor={c.barOff} floor={0} minSpan={1} height={56} />
      </View>
    );
  }
  if (!done || (series.download.length < 2 && series.upload.length < 2)) return null;
  return (
    <View style={styles.liveChart}>
      {series.download.length >= 2 ? (
        <>
          <Text style={[styles.chartLabel, { color: c.textMuted }]}>↓ {t.speed.download}</Text>
          <Sparkline values={series.download} color={c.accent} gridColor={c.barOff} floor={0} minSpan={1} height={40} />
        </>
      ) : null}
      {series.upload.length >= 2 ? (
        <>
          <Text style={[styles.chartLabel, { color: c.textMuted }]}>↑ {t.speed.upload}</Text>
          <Sparkline values={series.upload} color={blue} gridColor={c.barOff} floor={0} minSpan={1} height={40} />
        </>
      ) : null}
    </View>
  );
}

function formatError(e: SpeedErrorInfo, t: Strings) {
  switch (e.code) {
    case 'connection':
      return t.errors.connection;
    case 'timeout':
      return t.errors.timeout;
    case 'rejected': {
      const size = !e.bytes ? '?' : e.bytes >= 1e6 ? `${e.bytes / 1e6} MB` : `${e.bytes / 1e3} KB`;
      return t.errors.rejected(e.phase === 'upload' ? t.speed.upload : t.speed.download, size, e.status ?? 0);
    }
    default:
      return e.message ?? t.common.error;
  }
}

function formatMs(v?: number) {
  if (v === undefined || !Number.isFinite(v)) return '—';
  return String(Math.round(v));
}

// Yalnızca yerleşim; renkler temadan geliyor
const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 8, paddingBottom: 32 },
  card: { borderRadius: 14, padding: 16, marginBottom: 12 },
  connHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  connType: { fontSize: 18, fontWeight: '700', flexShrink: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10 },
  rowLabel: { fontSize: 14 },
  rowRight: { alignItems: 'flex-end', flexShrink: 1 },
  wifiAction: { alignItems: 'flex-end', flexShrink: 1 },
  wifiHint: { fontSize: 11, marginTop: 2, textAlign: 'right' },
  rowValue: { fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  gauge: { borderRadius: 14, paddingVertical: 20, alignItems: 'center', marginBottom: 12 },
  gaugeLabel: { fontSize: 14, marginBottom: 8 },
  gaugeValue: { fontSize: 40, fontWeight: '300', fontVariant: ['tabular-nums'] },
  gaugeUnit: { fontSize: 14, marginTop: 2 },
  spinner: { marginTop: 8 },
  tiles: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tile: { flex: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', borderWidth: 1.5 },
  tileTitle: { fontSize: 13, fontWeight: '600' },
  tileValue: { fontSize: 24, fontWeight: '700', marginTop: 6, fontVariant: ['tabular-nums'] },
  tileUnit: { fontSize: 12 },
  tileSub: { fontSize: 11, marginTop: 6, textAlign: 'center' },
  badge: { fontSize: 12, fontWeight: '600', borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 8, overflow: 'hidden', maxWidth: '100%' },
  button: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginBottom: 8 },
  buttonText: { fontSize: 17, fontWeight: '700' },
  note: { fontSize: 13, textAlign: 'center', marginBottom: 8, lineHeight: 18 },
  secondaryButton: { paddingVertical: 12 },
  textShare: { alignItems: 'center', marginBottom: 10 },
  secondaryText: { fontSize: 15, fontWeight: '700' },
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 4 },
  historyTitleBox: { flexShrink: 1 },
  historyTitle: { fontSize: 16, fontWeight: '700' },
  historyNote: { textAlign: 'left' },
  historyAction: { fontSize: 14, fontWeight: '600' },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10 },
  historyLeft: { flexShrink: 1 },
  historyWhen: { fontSize: 14, fontWeight: '600' },
  historyRight: { alignItems: 'flex-end' },
  historyValue: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  historyMore: { alignItems: 'center', paddingTop: 10 },
  summary: { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, gap: 4 },
  avgTitle: { marginTop: 8 },
  avgRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 4, flexWrap: 'wrap' },
  exportRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, flexWrap: 'wrap' },
  exportButton: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  liveChart: { alignSelf: 'stretch', paddingHorizontal: 16, marginTop: 12, gap: 2 },
  chartLabel: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  explain: { paddingVertical: 11 },
  explainHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  explainTitle: { fontSize: 14, fontWeight: '600' },
  explainText: { fontSize: 13, lineHeight: 19, marginTop: 2 },
  source: { fontSize: 12, textAlign: 'center', marginTop: 4 },
  version: { marginTop: 8 },
});