import { describe, expect, it } from 'vitest';
import { MACHINE_CATALOG, formatMachineCode } from '../data/machineCatalog';
import { generateFullSeedDataset } from '../data/seedGenerator';
import { parseMapBackup, safeArray } from '../services/storage';

describe('seedGenerator & storage guards — Full Data Scale & Numbering Rules', () => {
  const ds = generateFullSeedDataset();

  it('covers all 35 machine types across BP (13), DTH (9), SI (11), and General (2)', () => {
    expect(MACHINE_CATALOG).toHaveLength(35);
    expect(MACHINE_CATALOG.filter((t) => t.category === 'BP')).toHaveLength(13);
    expect(MACHINE_CATALOG.filter((t) => t.category === 'DTH')).toHaveLength(9);
    expect(MACHINE_CATALOG.filter((t) => t.category === 'SI')).toHaveLength(11);
    expect(MACHINE_CATALOG.filter((t) => t.category === 'General')).toHaveLength(2);

    const presentTypeIds = new Set(ds.machines.map((m) => m.typeId));
    expect(presentTypeIds.size).toBe(35);
  });

  it('enforces hyphenated numbering ONLY for SI machines (SD-01) and non-hyphenated for others (AC01, TD01)', () => {
    const ac = MACHINE_CATALOG.find((t) => t.code === 'AC')!;
    const td = MACHINE_CATALOG.find((t) => t.code === 'TD')!;
    const sd = MACHINE_CATALOG.find((t) => t.code === 'SD')!;
    const hdc = MACHINE_CATALOG.find((t) => t.code === 'HDC')!;

    expect(formatMachineCode(ac, 1)).toBe('AC01');
    expect(formatMachineCode(td, 1)).toBe('TD01');
    expect(formatMachineCode(sd, 1)).toBe('SD-01');
    expect(formatMachineCode(hdc, 1)).toBe('HDC-01');

    for (const m of ds.machines) {
      if (m.category === 'SI') {
        expect(m.code).toContain('-');
      } else {
        expect(m.code).not.toContain('-');
      }
    }
  });

  it('meets full target enterprise data scale across all entities', () => {
    expect(ds.machines.length).toBeGreaterThanOrEqual(600);
    const siteTools = ds.auxiliaryAssets.filter((a) => a.kind === '地盤工具');
    expect(siteTools.length).toBeGreaterThanOrEqual(1300);
    expect(ds.certificates.length).toBeGreaterThanOrEqual(700);
    expect(ds.maintenanceRecords.length).toBeGreaterThanOrEqual(5500);
    expect(ds.staff.length).toBeGreaterThanOrEqual(50);

    // Covers all 3 companies
    const companies = new Set(ds.machines.map((m) => m.company));
    expect(companies.has('建榮')).toBe(true);
    expect(companies.has('鑽達')).toBe(true);
    expect(companies.has('永峰')).toBe(true);
  });

  it('protects against null/corrupt persisted arrays and invalid backup JSON', () => {
    expect(safeArray(null)).toEqual([]);
    expect(safeArray(undefined, ['ok'])).toEqual(['ok']);
    expect(safeArray({ not: 'array' })).toEqual([]);
    expect(safeArray([1, null, 2, undefined, 3])).toEqual([1, 2, 3]);

    expect(parseMapBackup('not-json')).toBeNull();
    expect(parseMapBackup('{}')).toBeNull();
    expect(
      parseMapBackup(
        JSON.stringify({
          sites: [{ id: 's1', code: 'P4001', polygon: [[22.3, 114.2], [22.31, 114.2], [22.31, 114.21]] }],
          customPins: null,
          trackers: null,
        })
      )?.sites
    ).toHaveLength(1);
  });
});
