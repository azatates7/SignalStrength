import SignalStrength from '../../../modules/signal-strength';
import { MONITOR_MAX_MS, STABILITY_DURATION_MS, runStabilityTest, stabilityStats } from '../Stability';

jest.mock('../../../modules/signal-strength', () => ({ __esModule: true, default: { pingOnce: jest.fn(async () => 20) } }));

describe('stabilityStats', () => {
  it('kararlı bağlantı', () => {
    const s = stabilityStats([20, 22, 21, 20, 23, 21]);
    expect(s.lost).toBe(0);
    expect(s.medianMs).toBe(21);
    expect(s.maxMs).toBe(23);
    expect(s.jitterMs).toBeCloseTo((2 + 1 + 1 + 3 + 2) / 5);
    expect(s.verdict).toBe('good');
  });

  it('kayıp istekler sayılır, istatistiklere katılmaz', () => {
    const s = stabilityStats([20, null, 22, null, 21]);
    expect(s.sent).toBe(5);
    expect(s.lost).toBe(2);
    expect(s.lossPct).toBe(40);
    expect(s.verdict).toBe('poor');
  });

  it('dalgalanma orta düzeydeyse "fair"', () => {
    const s = stabilityStats([20, 45, 20, 45, 20, 45]);
    expect(s.jitterMs).toBe(25);
    expect(s.verdict).toBe('fair');
  });

  it('hiç yanıt yoksa "poor", değerler boş', () => {
    const s = stabilityStats([null, null]);
    expect(s.medianMs).toBeUndefined();
    expect(s.verdict).toBe('poor');
  });
});

describe('kayıp eşikleri', () => {
  it('30 istekte 1 kayıp "fair", 2 kayıp "poor"', () => {
    const base = Array.from({ length: 30 }, () => 20);
    expect(stabilityStats([...base.slice(1), null]).verdict).toBe('fair');
    expect(stabilityStats([...base.slice(2), null, null]).verdict).toBe('poor');
  });
});

describe('runStabilityTest', () => {
  beforeEach(() => void jest.useFakeTimers());
  afterEach(() => void jest.useRealTimers());
  const count = async (ms: number, duration?: number, isCancelled = () => false) => {
    let n = 0;
    const run = runStabilityTest(() => void n++, isCancelled, duration);
    await jest.advanceTimersByTimeAsync(ms);
    await run;
    return n;
  };

  it('varsayılan 30 sn: yarım saniyede bir örnek', async () => {
    expect(await count(STABILITY_DURATION_MS + 1000)).toBe(60);
    expect(SignalStrength?.pingOnce).toHaveBeenCalledTimes(61); // ilk istek sayılmaz
  });

  it('sürekli izleme en fazla 60 dk sürer, durdurulunca biter', async () => {
    expect(await count(MONITOR_MAX_MS + 1000, MONITOR_MAX_MS)).toBe(7200);
    const stopAt = Date.now() + 5000;
    expect(await count(6000, MONITOR_MAX_MS, () => Date.now() >= stopAt)).toBe(10);
  });
});
