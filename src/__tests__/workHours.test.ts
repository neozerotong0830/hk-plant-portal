import { describe, expect, it } from 'vitest';
import { splitWorkHours, sumWorkSessions } from '../utils/workHours';

describe('workHours — 08:00–18:00 Regular vs Overtime Splitting', () => {
  it('computes pure regular hours within 08:00–18:00 on a single day', () => {
    const res = splitWorkHours('2026-12-31T08:30', '2026-12-31T17:30');
    expect(res.regularHours).toBe(9);
    expect(res.overtimeHours).toBe(0);
    expect(res.totalHours).toBe(9);
  });

  it('computes pure overtime hours outside 08:00–18:00', () => {
    const res = splitWorkHours('2026-12-30T19:00', '2026-12-30T23:30');
    expect(res.regularHours).toBe(0);
    expect(res.overtimeHours).toBe(4.5);
    expect(res.totalHours).toBe(4.5);
  });

  it('splits single-day shift straddling 18:00 boundary accurately', () => {
    const res = splitWorkHours('2026-12-31T08:30', '2026-12-31T19:30');
    // 08:30-18:00 = 9.5h regular, 18:00-19:30 = 1.5h overtime
    expect(res.regularHours).toBe(9.5);
    expect(res.overtimeHours).toBe(1.5);
    expect(res.totalHours).toBe(11);
  });

  it('splits cross-midnight overnight shift (22:00 → next day 09:30) accurately', () => {
    const res = splitWorkHours('2026-12-30T22:00', '2026-12-31T09:30');
    // Day 1: 22:00-24:00 = 2h OT; Day 2: 00:00-08:00 = 8h OT, 08:00-09:30 = 1.5h regular
    expect(res.regularHours).toBe(1.5);
    expect(res.overtimeHours).toBe(10);
    expect(res.totalHours).toBe(11.5);
  });

  it('splits multi-day continuous emergency shift (48 hours) accurately', () => {
    const res = splitWorkHours('2026-12-29T10:00', '2026-12-31T10:00');
    // 2 full days = 20h regular (10h/day) + 28h overtime (14h/day)
    expect(res.regularHours).toBe(20);
    expect(res.overtimeHours).toBe(28);
    expect(res.totalHours).toBe(48);
  });

  it('returns zeros for reversed or invalid timestamps', () => {
    expect(splitWorkHours('2026-12-31T14:00', '2026-12-31T09:00')).toEqual({
      regularHours: 0,
      overtimeHours: 0,
      totalHours: 0,
    });
    expect(splitWorkHours('invalid', '')).toEqual({
      regularHours: 0,
      overtimeHours: 0,
      totalHours: 0,
    });
  });

  it('sums multiple resumed ("續做") sessions cleanly', () => {
    const total = sumWorkSessions([
      { regularHours: 4.5, overtimeHours: 2.0 },
      { regularHours: 5.25, overtimeHours: 3.5 },
    ]);
    expect(total).toEqual({ regularHours: 9.75, overtimeHours: 5.5, totalHours: 15.25 });
  });
});
