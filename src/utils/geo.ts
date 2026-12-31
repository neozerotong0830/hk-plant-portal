import type { SiteLocation } from '../types/domain';

export const HK_DISTRICT_VIEWS: Record<string, { label: string; lat: number; lng: number; zoom: number }> = {
  ALL: { label: '全港總覽', lat: 22.352, lng: 114.122, zoom: 11 },
  港島: { label: '港島', lat: 22.266, lng: 114.185, zoom: 13 },
  九龍: { label: '九龍', lat: 22.316, lng: 114.192, zoom: 13 },
  新界東: { label: '新界東', lat: 22.448, lng: 114.172, zoom: 12 },
  新界西: { label: '新界西', lat: 22.412, lng: 114.032, zoom: 12 },
  大嶼山及機場: { label: '大嶼山及機場', lat: 22.306, lng: 113.94, zoom: 13 },
};

/**
 * Ray-casting point-in-polygon check for [lat, lng] coordinates.
 */
export function isPointInPolygon(lat: number, lng: number, polygon: [number, number][]): boolean {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0];
    const yi = polygon[i][1];
    const xj = polygon[j][0];
    const yj = polygon[j][1];
    const intersect = yi > lng !== yj > lng && lat < ((xj - xi) * (lng - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function findContainingSite(lat: number, lng: number, sites: SiteLocation[]): SiteLocation | null {
  if (!Array.isArray(sites)) return null;
  for (const s of sites) {
    if (Array.isArray(s.polygon) && s.polygon.length >= 3 && isPointInPolygon(lat, lng, s.polygon)) {
      return s;
    }
  }
  return null;
}

/**
 * Compute polygon centroid [lat, lng].
 */
export function getPolygonCentroid(polygon: [number, number][]): [number, number] {
  if (!Array.isArray(polygon) || polygon.length === 0) return [22.352, 114.122];
  const lat = polygon.reduce((sum, pt) => sum + pt[0], 0) / polygon.length;
  const lng = polygon.reduce((sum, pt) => sum + pt[1], 0) / polygon.length;
  return [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
}

/**
 * Haversine great-circle distance in kilometers.
 */
export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 1000) / 1000;
}

export function calculateRouteSegments(points: [number, number][]): { segmentsKm: number[]; totalKm: number } {
  if (!Array.isArray(points) || points.length < 2) {
    return { segmentsKm: [], totalKm: 0 };
  }
  const segmentsKm: number[] = [];
  for (let i = 1; i < points.length; i++) {
    segmentsKm.push(haversineDistanceKm(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]));
  }
  const totalKm = Math.round(segmentsKm.reduce((a, b) => a + b, 0) * 1000) / 1000;
  return { segmentsKm, totalKm };
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportRowsToCsv(
  headers: string[],
  rows: (string | number | null | undefined)[][]
): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

export function triggerFileDownload(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
