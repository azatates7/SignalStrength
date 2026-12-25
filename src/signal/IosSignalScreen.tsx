// iPhone'da "Mobil Ağ" sekmesi. Apple sinyal gücünü (dBm) uygulamalara vermez; bu yüzden puan ve grafik yerine
// ağ teknolojisi, bağlantı durumu ve iPhone'un kendi "Alan Testi" ekranına nasıl girileceği gösterilir.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SignalReading } from '../../modules/signal-strength';
import { AppFooter } from '../AppFooter';
import { useI18n } from '../i18n';
import { useNetwork } from '../speedtest/UseNetwork';
import { useTheme } from '../Theme';
import { Card, Row } from '../ui/UI';
import { networkTechLabel } from './Levels';

export function IosSignalScreen({ reading }: { reading: SignalReading }) {
  const { colors: c } = useTheme();
  const { t } = useI18n();
  const { info } = useNetwork();
  const s = t.ios;
  const key =
    reading.technology === 'NR' ? (reading.nrMode === 'SA' ? 'sa' : 'nsa') : reading.technology === 'LTE' ? 'lte' : 'old';
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={[styles.label, { color: c.textMuted }]}>{s.networkType}</Text>
        <Text style={[styles.tech, { color: c.text }]} maxFontSizeMultiplier={1.3}>
          {reading.available ? networkTechLabel(reading, t.common.unknown) : '—'}
        </Text>
        <Text style={[styles.text, { color: c.textSoft }]}>
          {reading.available ? (reading.technology === 'UNKNOWN' ? '' : s.tech[key]) : t.signal.noService}
        </Text>
      </View>
      <Card title={s.connectionTitle}>
        <Row label={s.internetOver} value={t.net[info.type]} />
        <Row label={s.metered} value={info.connected ? (info.metered ? s.yes : s.no) : undefined} last />
      </Card>
      <Card title={s.noDbmTitle} desc={s.noDbm} />
      <Card title={s.fieldTestTitle} desc={s.fieldTest}>
        <Text style={[styles.code, { color: c.text }]} selectable>
          *3001#12345#*
        </Text>
      </Card>
      <AppFooter />
    </ScrollView>
  );
}

// Yalnızca yerleşim; renkler temadan geliyor
const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 16, paddingBottom: 32 },
  hero: { alignItems: 'center', marginVertical: 28 },
  label: { fontSize: 16 },
  tech: { fontSize: 44, fontWeight: '700', textAlign: 'center', marginVertical: 8 },
  text: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  code: { fontSize: 20, fontWeight: '700', textAlign: 'center', marginTop: 4 },
});
