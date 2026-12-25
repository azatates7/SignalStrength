import app from '../../../app.json';
import tr from '../../../locales/tr.json';

const { readFileSync } = require('fs');
const plist = app.expo.ios.infoPlist;

describe('iOS ayarları', () => {
  it('taranan Bonjour türleri Info.plist listesiyle aynı (eksikse iOS aramayı engeller)', () => {
    const swift = readFileSync('modules/signal-strength/ios/LanScanner.swift', 'utf8') as string;
    const types = [...new Set([...swift.matchAll(/"(_[\w-]+\._tcp)\."/g)].map((m) => m[1]))];
    expect(types.sort()).toEqual([...plist.NSBonjourServices].sort());
  });

  it('izin açıklamalarının Türkçesi var', () => {
    const keys = Object.keys(plist).filter((k) => k.endsWith('UsageDescription'));
    expect(keys).toHaveLength(2);
    for (const k of keys) expect(tr.ios).toHaveProperty(k);
  });
});
