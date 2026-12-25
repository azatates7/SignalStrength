import type { HistoryEntry } from '../History';
import { isComparable, parseMbps, parsePlan, planAverage, planLevel, planPct } from '../Plan';

const entry = (over: Partial<HistoryEntry>): HistoryEntry => ({ at: 1, type: 'wifi', pingMs: 10, downloadMbps: 80, ...over });

describe('paket hızı', () => {
  it('yazılan hız: virgül ve nokta kabul, sınır dışı ve metin reddedilir', () => {
    expect(parseMbps(' 100 ')).toBe(100);
    expect(parseMbps('7,5')).toBe(7.5);
    expect(parseMbps('7.5')).toBe(7.5);
    for (const bad of ['', '0', '10001', '-5', 'abc', '1e3', '1.000,5']) expect(parseMbps(bad)).toBeUndefined();
  });

  it('saklanan değer: bozuksa yok sayılır', () => {
    expect(parsePlan('{"down":100,"up":20}')).toEqual({ down: 100, up: 20 });
    expect(parsePlan('{"down":100,"up":0}')).toEqual({ down: 100 });
    for (const bad of [null, undefined, '', '{', 'null', '{"down":"100"}', '{"up":20}']) expect(parsePlan(bad)).toBeUndefined();
  });

  it('yüzde ve düzey sınırları', () => {
    expect(planPct(86, 100)).toBe(86);
    expect([90, 89, 60, 59].map(planLevel)).toEqual(['good', 'fair', 'fair', 'poor']);
  });

  it('mobil veri ve VPN karşılaştırılmaz', () => {
    expect(isComparable(entry({}))).toBe(true);
    expect(isComparable(entry({ type: 'ethernet' }))).toBe(true);
    expect(isComparable(entry({ type: 'cellular' }))).toBe(false);
    expect(isComparable(entry({ vpn: true }))).toBe(false);
  });

  it('ortalama: son 10 uygun test; 2 testten azsa yok', () => {
    const plan = { down: 100 };
    expect(planAverage([entry({}), entry({ type: 'cellular', downloadMbps: 5 })], plan)).toBeUndefined();
    expect(planAverage([entry({ downloadMbps: 90 }), entry({ vpn: true, downloadMbps: 1 }), entry({ downloadMbps: 70 })], plan)).toEqual({ count: 2, pct: 80 });
    const old = Array.from({ length: 5 }, () => entry({ downloadMbps: 1 }));
    expect(planAverage([...Array.from({ length: 10 }, () => entry({})), ...old], plan)).toEqual({ count: 10, pct: 80 });
  });
});
