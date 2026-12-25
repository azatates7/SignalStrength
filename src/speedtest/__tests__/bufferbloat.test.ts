import { bloatGrade, bloatLevel, bufferbloat } from '../Bufferbloat';
import { loadedLatency } from '../Cloudflare';

describe('bufferbloat (yük altında gecikme)', () => {
  it('not sınırları', () => {
    const cases = [[0, 'A+'], [4.9, 'A+'], [5, 'A'], [30, 'B'], [60, 'C'], [200, 'D'], [400, 'F']] as const;
    for (const [ms, grade] of cases) expect(bloatGrade(ms)).toBe(grade);
  });

  it('düzey: A iyi, B-C orta, D-F kötü', () => {
    expect((['A+', 'A', 'B', 'C', 'D', 'F'] as const).map(bloatLevel)).toEqual(['good', 'good', 'fair', 'fair', 'poor', 'poor']);
  });

  it('notu kötü olan yön belirler', () => {
    expect(bufferbloat({ pingMs: 14, loadedDownMs: 52, loadedUpMs: 96 })).toEqual({ grade: 'C', downIncreaseMs: 38, upIncreaseMs: 82 });
  });

  it('tek yön ölçüldüyse onu kullanır; ping düşerse artış 0 sayılır', () => {
    expect(bufferbloat({ pingMs: 20, loadedDownMs: 15 })).toEqual({ grade: 'A+', downIncreaseMs: 0, upIncreaseMs: undefined });
  });

  it('ölçüm yoksa sonuç yok (kart görünmez)', () => {
    expect(bufferbloat({})).toBeUndefined();
    expect(bufferbloat({ pingMs: 14 })).toBeUndefined();
    expect(bufferbloat({ loadedDownMs: 50 })).toBeUndefined();
  });

  it('yük altı ortanca: yanıtsız istek zaman aşımı sayılır, hiç yanıt yoksa ölçüm yok', () => {
    expect(loadedLatency([40, 50, 60])).toBe(50);
    expect(loadedLatency([40, null, null])).toBe(2000);
    expect(loadedLatency([null, null, null])).toBeUndefined();
    expect(loadedLatency([40, 50])).toBeUndefined();
  });
});
