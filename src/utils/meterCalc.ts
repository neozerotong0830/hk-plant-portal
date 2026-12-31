import type { EngineAsset } from '../types/domain';

export interface MeterCalcInput {
  prevGauge: number;
  currentTotalHours: number;
  newGauge: number;
  /** Optional residual hours accrued on the old gauge before replacement */
  oldGaugeFinalResidual?: number;
}

export interface MeterCalcResult {
  valid: boolean;
  error?: string;
  isGaugeReplaced: boolean;
  deltaHours: number;
  totalHoursAfter: number;
  newGaugeNormalized: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Compute hour-meter delta and new cumulative hours.
 * When newGauge < prevGauge, automatically flags "換新錶" (isGaugeReplaced = true)
 * and accumulates total hours safely from 0 (plus optional residual on the old gauge)
 * instead of subtracting or resetting lifetime hours.
 */
export function calculateMeterUpdate(input: MeterCalcInput): MeterCalcResult {
  const prevGauge = Number(input.prevGauge) || 0;
  const currentTotalHours = Math.max(0, Number(input.currentTotalHours) || 0);
  const newGauge = Number(input.newGauge);
  const residual = Math.max(0, Number(input.oldGaugeFinalResidual) || 0);

  if (!Number.isFinite(newGauge) || newGauge < 0) {
    return {
      valid: false,
      error: '新錶讀數必須為非負數值',
      isGaugeReplaced: false,
      deltaHours: 0,
      totalHoursAfter: currentTotalHours,
      newGaugeNormalized: prevGauge,
    };
  }

  const isGaugeReplaced = newGauge < prevGauge;
  const deltaHours = isGaugeReplaced
    ? round2(newGauge + residual)
    : round2(newGauge - prevGauge);
  const totalHoursAfter = round2(currentTotalHours + deltaHours);

  return {
    valid: true,
    isGaugeReplaced,
    deltaHours,
    totalHoursAfter,
    newGaugeNormalized: round2(newGauge),
  };
}

/**
 * Synchronize host machine meter increment onto its mounted engine,
 * updating totalHours, lastSyncDate and prepending a history audit log.
 */
export function applyEngineMeterSync(
  engine: EngineAsset,
  deltaHours: number,
  hostMachineCode: string,
  date: string,
  operator: string,
  note?: string
): EngineAsset {
  const safeDelta = Math.max(0, round2(Number(deltaHours) || 0));
  const nextHours = round2((Number(engine.totalHours) || 0) + safeDelta);
  const history = Array.isArray(engine.history) ? engine.history : [];

  return {
    ...engine,
    totalHours: nextHours,
    lastSyncDate: date,
    history: [
      {
        id: `eh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date,
        action: '同步機鐘',
        hostMachineCode,
        hoursAdded: safeDelta,
        note: note || `隨宿主機械 ${hostMachineCode} 機鐘打卡自動同步 (+${safeDelta} hr)`,
        operator,
      },
      ...history,
    ],
  };
}
