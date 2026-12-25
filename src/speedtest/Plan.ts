// Taahhüt edilen (paket) hız: kullanıcı ev internetinin hızını bir kez girer; Wi-Fi / kablolu sonuçlar
// bu hızın yüzdesi olarak gösterilir. Mobil veri ve VPN'li testler karşılaştırılmaz. Yalnızca telefonda saklanır.
import type { HistoryEntry } from './History';

export const PLAN_KEY = 'plan';
export const PLAN_MIN = 1;
export const PLAN_MAX = 10_000;
const AVERAGE_TESTS = 10;

export type Plan = { down: number; up?: number };
export type PlanLevel = 'good' | 'fair' | 'poor';

const valid = (v: unknown): v is number => typeof v === 'number' && v >= PLAN_MIN && v <= PLAN_MAX;

/** Kullanıcının yazdığı hız ("100", "7,5"); geçersizse undefined */
export function parseMbps(text: string): number | undefined {
  const s = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return undefined;
  const v = Number(s);
  return valid(v) ? v : undefined;
}

/** Saklanan JSON; bozuksa undefined */
export function parsePlan(json: string | null | undefined): Plan | undefined {
  try {
    const v = json ? JSON.parse(json) : undefined;
    if (!v || !valid(v.down)) return undefined;
    return valid(v.up) ? { down: v.down, up: v.up } : { down: v.down };
  } catch {
    return undefined;
  }
}

export const planPct = (measured: number, plan: number) => Math.round((measured / plan) * 100);

export const planLevel = (pct: number): PlanLevel => (pct >= 90 ? 'good' : pct >= 60 ? 'fair' : 'poor');

/** Ev internetini ölçen test mi: Wi-Fi / ethernet ve VPN kapalı */
export const isComparable = (e: Pick<HistoryEntry, 'type' | 'vpn'>) => (e.type === 'wifi' || e.type === 'ethernet') && !e.vpn;

/** Son 10 karşılaştırılabilir testin indirme ortalaması (paketin yüzdesi); 2 testten azsa undefined */
export function planAverage(entries: HistoryEntry[], plan: Plan): { count: number; pct: number } | undefined {
  const xs = entries.filter(isComparable).slice(0, AVERAGE_TESTS);
  if (xs.length < 2) return undefined;
  return { count: xs.length, pct: planPct(xs.reduce((a, e) => a + e.downloadMbps, 0) / xs.length, plan.down) };
}
