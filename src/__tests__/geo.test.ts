import { describe, expect, it } from 'vitest';
import {
  buildFlespiDeviceSelector,
  generateBsjActivationCommands,
  normalizeFlespiToken,
} from '../services/eg01gTracker';
import {
  calculateRouteSegments,
  exportRowsToCsv,
  haversineDistanceKm,
  isPointInPolygon,
} from '../utils/geo';

describe('geo & eg01gTracker — Geofences, Distance, flespi & BSJ Activation Commands', () => {
  const kaiTakFence: [number, number][] = [
    [22.316, 114.202],
    [22.316, 114.209],
    [22.311, 114.209],
    [22.311, 114.202],
  ];

  it('detects point inside and outside polygon geofence accurately', () => {
    expect(isPointInPolygon(22.3135, 114.2055, kaiTakFence)).toBe(true);
    expect(isPointInPolygon(22.325, 114.22, kaiTakFence)).toBe(false);
    expect(isPointInPolygon(22.3135, 114.2055, [])).toBe(false);
  });

  it('calculates multi-segment Haversine transport distance accurately', () => {
    // Kai Tak -> Tuen Mun Depot (~24-26 km straight line)
    const d = haversineDistanceKm(22.3135, 114.2055, 22.4196, 113.9845);
    expect(d).toBeGreaterThan(22);
    expect(d).toBeLessThan(28);

    const route = calculateRouteSegments([
      [22.3135, 114.2055],
      [22.3036, 114.1652],
      [22.4196, 113.9845],
    ]);
    expect(route.segmentsKm).toHaveLength(2);
    expect(route.totalKm).toBeCloseTo(route.segmentsKm[0] + route.segmentsKm[1], 3);
  });

  it('normalizes flespi tokens by stripping FlespiToken prefix and # symbols', () => {
    expect(normalizeFlespiToken('FlespiToken #abc123XYZ#')).toBe('abc123XYZ');
    expect(normalizeFlespiToken('  flespitoken   mySecret999  ')).toBe('mySecret999');
    expect(normalizeFlespiToken('#plainToken#')).toBe('plainToken');
  });

  it('builds flespi device selector for both numeric Device ID and 12–15 digit configuration.ident', () => {
    expect(buildFlespiDeviceSelector('5432198')).toBe('5432198');
    expect(buildFlespiDeviceSelector('868728061234567')).toBe('configuration.ident=868728061234567');
    expect(buildFlespiDeviceSelector('configuration.ident=86429005120001')).toBe('configuration.ident=86429005120001');
  });

  it('generates BSJ HW-EG01G SMS activation commands for HK/Macau APNs', () => {
    const cmds = generateBsjActivationCommands({
      uri: '193.193.165.165',
      port: '20332',
      apn: 'cmhk',
    });
    expect(cmds.configCmd).toBe('<SPBSJ*P:BSJGPS*Q:193.193.165.165:20332*A:cmhk>');
    expect(cmds.checkCmd).toBe('<CKBSJ>');

    const macau = generateBsjActivationCommands({
      uri: 'gw.hkplant.hk',
      port: 6688,
      apn: 'ctm-mobile',
    });
    expect(macau.configCmd).toBe('<SPBSJ*P:BSJGPS*Q:gw.hkplant.hk:6688*A:ctm-mobile>');
  });

  it('exports RFC4180 escaped UTF-8 BOM CSV', () => {
    const csv = exportRowsToCsv(['機號', '備註'], [['CC01', '正常, "已驗機"']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"正常, ""已驗機"""');
  });
});
