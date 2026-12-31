import { describe, expect, it } from 'vitest';
import type { EngineAsset } from '../types/domain';
import { applyEngineMeterSync, calculateMeterUpdate } from '../utils/meterCalc';

describe('meterCalc — Hour Meter Delta, New Gauge Detection & Engine Sync', () => {
  it('computes normal incremental hours when newGauge >= prevGauge', () => {
    const res = calculateMeterUpdate({
      prevGauge: 4200,
      currentTotalHours: 4200,
      newGauge: 4214.5,
    });
    expect(res.valid).toBe(true);
    expect(res.isGaugeReplaced).toBe(false);
    expect(res.deltaHours).toBe(14.5);
    expect(res.totalHoursAfter).toBe(4214.5);
  });

  it('auto-detects 換新錶 when newGauge < prevGauge and preserves lifetime cumulative hours', () => {
    const res = calculateMeterUpdate({
      prevGauge: 8540,
      currentTotalHours: 12540,
      newGauge: 42,
    });
    expect(res.valid).toBe(true);
    expect(res.isGaugeReplaced).toBe(true);
    expect(res.deltaHours).toBe(42);
    expect(res.totalHoursAfter).toBe(12582);
    expect(res.newGaugeNormalized).toBe(42);
  });

  it('includes optional old-gauge final residual when 換新錶 is triggered', () => {
    const res = calculateMeterUpdate({
      prevGauge: 5000,
      currentTotalHours: 5000,
      newGauge: 18,
      oldGaugeFinalResidual: 6.5,
    });
    expect(res.isGaugeReplaced).toBe(true);
    expect(res.deltaHours).toBe(24.5);
    expect(res.totalHoursAfter).toBe(5024.5);
  });

  it('rejects negative or NaN readings safely', () => {
    const neg = calculateMeterUpdate({ prevGauge: 100, currentTotalHours: 100, newGauge: -5 });
    expect(neg.valid).toBe(false);
    const nan = calculateMeterUpdate({ prevGauge: 100, currentTotalHours: 100, newGauge: Number.NaN });
    expect(nan.valid).toBe(false);
  });

  it('synchronizes host machine meter increment onto mounted engine and logs history', () => {
    const engine: EngineAsset = {
      id: 'eng-1',
      code: 'ENG-001',
      brand: 'Caterpillar',
      model: 'C13 ACERT',
      serialNo: 'CAT-99881',
      powerKw: 328,
      emissionTier: 'EU Stage V / NRMM 綠標',
      company: '建榮',
      status: '已掛載',
      hostMachineId: 'm-1',
      hostMachineCode: 'CC01',
      location: '啟德 4C',
      totalHours: 6100,
      lastSyncDate: '2026-12-20',
      specs: {},
      photos: [],
      history: [],
    };

    const synced = applyEngineMeterSync(engine, 16, 'CC01', '2026-12-31', '黃國強');
    expect(synced.totalHours).toBe(6116);
    expect(synced.lastSyncDate).toBe('2026-12-31');
    expect(synced.history.length).toBe(1);
    expect(synced.history[0].action).toBe('同步機鐘');
    expect(synced.history[0].hoursAdded).toBe(16);
    expect(synced.history[0].hostMachineCode).toBe('CC01');
  });
});
