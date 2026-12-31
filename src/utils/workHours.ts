import type { MaintenanceSession } from '../types/domain';

export interface WorkHoursSplit {
  regularHours: number;
  overtimeHours: number;
  totalHours: number;
}

const REGULAR_START_MIN = 8 * 60; // 08:00
const REGULAR_END_MIN = 18 * 60; // 18:00

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Parse local ISO datetime string (e.g. "2026-12-30T22:00" or "2026-12-30 22:00")
 * into a local Date without UTC offset surprises.
 */
export function parseLocalDateTime(input: string): Date | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim().replace(' ', 'T');
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (m) {
    const [, y, mo, d, h, mi, s] = m;
    const dt = new Date(
      Number(y),
      Number(mo) - 1,
      Number(d),
      Number(h),
      Number(mi),
      s ? Number(s) : 0,
      0
    );
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Automatically split work duration into regular hours (daily 08:00–18:00)
 * and overtime hours (daily 00:00–08:00 and 18:00–24:00), accurately handling
 * cross-midnight overnight shifts and multi-day continuous emergency repairs.
 */
export function splitWorkHours(startIso: string, endIso: string): WorkHoursSplit {
  const start = parseLocalDateTime(startIso);
  const end = parseLocalDateTime(endIso);
  if (!start || !end || end.getTime() <= start.getTime()) {
    return { regularHours: 0, overtimeHours: 0, totalHours: 0 };
  }

  let regularMins = 0;
  let totalMins = 0;

  // Iterate calendar day by calendar day in local time
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0, 0);
  const endMs = end.getTime();
  const startMs = start.getTime();

  while (cursor.getTime() < endMs) {
    const dayStartMs = cursor.getTime();
    const nextDay = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1, 0, 0, 0, 0);
    const dayEndMs = nextDay.getTime();

    const segStart = Math.max(startMs, dayStartMs);
    const segEnd = Math.min(endMs, dayEndMs);

    if (segEnd > segStart) {
      totalMins += (segEnd - segStart) / 60000;

      const regStart = dayStartMs + REGULAR_START_MIN * 60000;
      const regEnd = dayStartMs + REGULAR_END_MIN * 60000;
      const overlapStart = Math.max(segStart, regStart);
      const overlapEnd = Math.min(segEnd, regEnd);
      if (overlapEnd > overlapStart) {
        regularMins += (overlapEnd - overlapStart) / 60000;
      }
    }

    cursor.setDate(cursor.getDate() + 1);
  }

  const overtimeMins = Math.max(0, totalMins - regularMins);
  const regularHours = round2(regularMins / 60);
  const overtimeHours = round2(overtimeMins / 60);
  const totalHours = round2(totalMins / 60);

  return { regularHours, overtimeHours, totalHours };
}

export function sumWorkSessions(sessions: Pick<MaintenanceSession, 'regularHours' | 'overtimeHours'>[]): WorkHoursSplit {
  if (!Array.isArray(sessions) || sessions.length === 0) {
    return { regularHours: 0, overtimeHours: 0, totalHours: 0 };
  }
  const regularHours = round2(sessions.reduce((acc, s) => acc + (Number(s?.regularHours) || 0), 0));
  const overtimeHours = round2(sessions.reduce((acc, s) => acc + (Number(s?.overtimeHours) || 0), 0));
  return {
    regularHours,
    overtimeHours,
    totalHours: round2(regularHours + overtimeHours),
  };
}
