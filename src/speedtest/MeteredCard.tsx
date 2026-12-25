// Mobil veri kartı: test başlamadan önce ne kadar veri harcanacağını kullanıcı seçer (hafif / tam).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { useTheme } from '../Theme';
import { Card } from '../ui/UI';

export type MeteredMode = 'light' | 'full';

// Yön başına en fazla veri (indirme ve yükleme ayrı ayrı)
export const METERED_LIMITS: Record<MeteredMode, number> = { light: 5e6, full: 50e6 };

export function MeteredCard({ mode, onChange }: { mode: MeteredMode; onChange: (m: MeteredMode) => void }) {
  const { colors: c } = useTheme();
  const { t } = useI18n();
  const option = (key: MeteredMode, title: string, note: string) => {
    const selected = key === mode;
    return (
      <Pressable
        onPress={() => onChange(key)}
        style={[styles.option, { borderColor: selected ? c.accent : c.barOff }]}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
      >
        <View style={[styles.radio, { borderColor: selected ? c.accent : c.textMuted, borderWidth: selected ? 6 : 2 }]} />
        <View style={styles.texts}>
          <Text style={[styles.title, { color: c.text }]}>{title}</Text>
          <Text style={[styles.note, { color: c.textMuted }]}>{note}</Text>
        </View>
      </Pressable>
    );
  };
  const mb = (m: MeteredMode) => Math.round((METERED_LIMITS[m] * 2) / 1e6);
  return (
    <Card title={t.speed.meteredTitle} desc={t.speed.meteredBody}>
      {option('light', t.speed.lightTest(mb('light')), t.speed.lightNote)}
      {option('full', t.speed.fullTest(mb('full')), t.speed.fullNote)}
    </Card>
  );
}

// Yalnızca yerleşim; renkler temadan geliyor
const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderRadius: 12, padding: 12, marginTop: 8 },
  radio: { width: 18, height: 18, borderRadius: 9 },
  texts: { flex: 1 },
  title: { fontSize: 14, fontWeight: '700' },
  note: { fontSize: 12, marginTop: 2 },
});
