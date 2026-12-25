// "Taahhüt edilen hız" kartı: paket hızı girişi ve son testin bu hıza oranı.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import SignalStrength, { type NetworkInfo } from '../../modules/signal-strength';
import { useI18n } from '../i18n';
import { useTheme } from '../Theme';
import { Button, Card, Note, Row } from '../ui/UI';
import { formatMbps } from './Format';
import type { HistoryEntry } from './History';
import { PLAN_KEY, isComparable, parseMbps, parsePlan, planAverage, planLevel, planPct, type Plan } from './Plan';

const COLOR = { good: '#22c55e', fair: '#f59e0b', poor: '#ef4444' } as const;

function load(): Plan | undefined {
  try {
    return parsePlan(SignalStrength?.getStoredString(PLAN_KEY));
  } catch {
    return undefined;
  }
}

function store(plan?: Plan) {
  try {
    SignalStrength?.setStoredString(PLAN_KEY, plan ? JSON.stringify(plan) : null);
  } catch {
    // saklanamazsa yalnızca bu oturumda geçerli olur
  }
}

/** result: bu oturumdaki son başarılı test (yoksa yalnızca paket hızı ve ortalama görünür) */
export function PlanCard({ info, result, history }: { info: NetworkInfo; result?: HistoryEntry; history: HistoryEntry[] }) {
  const { colors: c, tone } = useTheme();
  const { t, lang } = useI18n();
  const [plan, setPlan] = useState<Plan | undefined>(load);
  const [editing, setEditing] = useState(false);
  const [down, setDown] = useState('');
  const [up, setUp] = useState('');
  const [invalid, setInvalid] = useState(false);

  // Paket hızı ev internetine ait: mobil verideyken henüz girilmemişse sorulmaz
  if (!plan && info.type === 'cellular') return null;

  const mbps = (v: number) => formatMbps(v, lang);
  const text = (v?: number) => (v === undefined ? '' : String(v).replace('.', lang === 'tr' ? ',' : '.'));

  const save = () => {
    const d = parseMbps(down);
    const u = up.trim() ? parseMbps(up) : undefined;
    if (d === undefined || (up.trim() && u === undefined)) {
      setInvalid(true);
      return;
    }
    const next: Plan = u === undefined ? { down: d } : { down: d, up: u };
    store(next);
    setPlan(next);
    setEditing(false);
    setInvalid(false);
  };

  if (!plan || editing) {
    const input = (value: string, set: (s: string) => void, placeholder: string) => (
      <TextInput
        value={value}
        onChangeText={(s) => {
          set(s);
          setInvalid(false);
        }}
        placeholder={placeholder}
        placeholderTextColor={c.textFaint}
        keyboardType="decimal-pad"
        maxLength={7}
        style={[styles.input, { color: c.text, backgroundColor: c.background, borderColor: c.barOff }]}
        accessibilityLabel={placeholder}
      />
    );
    return (
      <Card title={t.plan.title} desc={t.plan.desc}>
        {input(down, setDown, t.plan.downPlaceholder)}
        {input(up, setUp, t.plan.upPlaceholder)}
        {invalid ? <Text style={[styles.message, { color: tone(COLOR.poor) }]}>{t.plan.invalid}</Text> : null}
        <View style={styles.buttons}>
          <Button primary label={t.plan.save} onPress={save} />
          {plan ? (
            <>
              <Button
                label={t.plan.cancel}
                onPress={() => {
                  setEditing(false);
                  setInvalid(false);
                }}
              />
              <Button
                label={t.plan.remove}
                onPress={() => {
                  store();
                  setPlan(undefined);
                  setEditing(false);
                  setInvalid(false);
                  setDown('');
                  setUp('');
                }}
              />
            </>
          ) : null}
        </View>
      </Card>
    );
  }

  const bar = (label: string, measured: number | undefined, target: number | undefined) => {
    if (measured === undefined || target === undefined) return null;
    const pct = planPct(measured, target);
    const color = tone(COLOR[planLevel(pct)]);
    return (
      <View style={styles.bar} accessible accessibilityLabel={`${label}: ${t.plan.ofPlan(mbps(measured), mbps(target))}, ${t.plan.pct(pct)}`}>
        <View style={styles.barHeader}>
          <Text style={[styles.label, { color: c.textMuted }]}>{label}</Text>
          <Text style={[styles.value, { color: c.text }]}>
            {t.plan.ofPlan(mbps(measured), mbps(target))} · <Text style={{ color }}>{t.plan.pct(pct)}</Text>
          </Text>
        </View>
        <View style={[styles.track, { backgroundColor: c.barOff }]}>
          <View style={[styles.fill, { width: `${Math.min(100, pct)}%`, backgroundColor: color }]} />
        </View>
      </View>
    );
  };

  const comparable = result && isComparable(result) ? result : undefined;
  const level = comparable ? planLevel(planPct(comparable.downloadMbps, plan.down)) : undefined;
  const average = planAverage(history, plan);
  return (
    <Card title={t.plan.title}>
      <Row label={t.plan.plan} value={t.plan.planValue(mbps(plan.down), plan.up === undefined ? undefined : mbps(plan.up))} last />
      {bar(t.plan.download, comparable?.downloadMbps, plan.down)}
      {bar(t.plan.upload, comparable?.uploadMbps, plan.up)}
      {level ? <Text style={[styles.message, { color: tone(COLOR[level]) }]}>{t.plan[level]}</Text> : null}
      {average ? <Row label={t.plan.average(average.count)} value={t.plan.pct(average.pct)} last /> : null}
      {info.type === 'cellular' ? (
        <Note>{t.plan.mobileNote}</Note>
      ) : info.vpn ? (
        <Note>{t.plan.vpnNote}</Note>
      ) : comparable?.type === 'wifi' && level !== 'good' ? (
        <Note>{t.plan.wifiNote}</Note>
      ) : null}
      <View style={styles.buttons}>
        <Button
          label={t.plan.edit}
          onPress={() => {
            setDown(text(plan.down));
            setUp(text(plan.up));
            setEditing(true);
          }}
        />
      </View>
    </Card>
  );
}

// Yalnızca yerleşim; renkler temadan geliyor
const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, marginTop: 8 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  message: { fontSize: 14, fontWeight: '700', marginTop: 10 },
  bar: { marginTop: 8, gap: 6 },
  barHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 14 },
  value: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
