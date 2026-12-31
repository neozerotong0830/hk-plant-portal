export interface ApnPreset {
  apn: string;
  carrier: string;
  region: '香港' | '澳門';
}

export const HK_MO_APN_PRESETS: ApnPreset[] = [
  { apn: 'cmhk', carrier: '中國移動香港 (CMHK)', region: '香港' },
  { apn: 'mobile', carrier: 'CSL / 1O1O / Sun Mobile', region: '香港' },
  { apn: 'hkcsl', carrier: 'HKCSL 企業物聯網', region: '香港' },
  { apn: 'smartone', carrier: '數碼通 (SmarTone)', region: '香港' },
  { apn: 'three.com.hk', carrier: '3香港 (Three HK)', region: '香港' },
  { apn: 'ctm-mobile', carrier: '澳門電訊 (CTM)', region: '澳門' },
];

/**
 * Normalize flespi token: strips "FlespiToken" prefix (case-insensitive),
 * surrounding spaces, and stray "#" characters.
 */
export function normalizeFlespiToken(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/#/g, '')
    .replace(/^\s*flespitoken\s+/i, '')
    .trim();
}

/**
 * Build flespi device selector compatible with pure numeric Device ID (e.g. 5432198)
 * or 12–15 digit IMEI / configuration.ident (e.g. 868728061234567).
 */
export function buildFlespiDeviceSelector(raw: string): string {
  const cleaned = (raw || '').replace(/#/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('configuration.ident=')) return cleaned;
  if (/^\d{12,15}$/.test(cleaned)) {
    return `configuration.ident=${cleaned}`;
  }
  return cleaned;
}

/**
 * Generate BSJ HW-EG01G SMS activation commands for HK/Macau SIM cards.
 */
export function generateBsjActivationCommands(params: {
  uri: string;
  port: string | number;
  apn: string;
}): { configCmd: string; checkCmd: string } {
  const uri = (params.uri || '193.193.165.165').trim();
  const port = String(params.port || '20332').trim();
  const apn = (params.apn || 'cmhk').trim();
  return {
    configCmd: `<SPBSJ*P:BSJGPS*Q:${uri}:${port}*A:${apn}>`,
    checkCmd: '<CKBSJ>',
  };
}

export interface FlespiDeviceResult {
  ok: boolean;
  authState: 'authenticated' | 'unauthorized' | 'not-found' | 'network-error' | 'invalid-input';
  statusText: string;
  errorDetail?: string;
  device?: {
    id: number;
    name: string;
    connected: boolean;
    ident: string;
  };
  telemetry?: {
    lat: number;
    lng: number;
    speedKmh: number;
    batteryPct: number;
    tamperAlert: boolean;
    timestamp: string;
  };
}

function readTelemetryVal(telemetry: Record<string, any>, keys: string[]): any {
  for (const k of keys) {
    const entry = telemetry?.[k];
    if (entry && typeof entry === 'object' && 'value' in entry && entry.value !== null && entry.value !== undefined) {
      return entry.value;
    }
    if (entry !== null && entry !== undefined && typeof entry !== 'object') {
      return entry;
    }
  }
  return undefined;
}

/**
 * Two-step flespi REST API:
 * Step 1: GET /gw/devices/{selector}?fields=id,name,connected,configuration
 * Step 2: GET /gw/devices/{id}/telemetry/all
 */
export async function fetchFlespiEg01gTelemetry(
  rawToken: string,
  rawSelector: string
): Promise<FlespiDeviceResult> {
  const token = normalizeFlespiToken(rawToken);
  const selector = buildFlespiDeviceSelector(rawSelector);

  if (!token) {
    return {
      ok: false,
      authState: 'invalid-input',
      statusText: '請先輸入有效的 flespi Token（會自動清除 FlespiToken 前綴與 #）',
    };
  }
  if (!selector) {
    return {
      ok: false,
      authState: 'invalid-input',
      statusText: '請輸入純數字 Device ID 或 12–15 位 IMEI / configuration.ident',
    };
  }

  const headers = {
    Authorization: `FlespiToken ${token}`,
    Accept: 'application/json',
  };

  try {
    // Step 1: Resolve device metadata
    const step1Url = `https://flespi.io/gw/devices/${encodeURIComponent(selector)}?fields=id,name,connected,configuration`;
    const res1 = await fetch(step1Url, { headers });

    if (res1.status === 401 || res1.status === 403) {
      return {
        ok: false,
        authState: 'unauthorized',
        statusText: '認證失敗 (HTTP 401/403)：flespi Token 無效或權限不足',
        errorDetail: `HTTP ${res1.status}`,
      };
    }

    const body1 = await res1.json().catch(() => null);
    if (!res1.ok) {
      const msg = body1?.errors?.[0]?.reason || `HTTP ${res1.status}`;
      return {
        ok: false,
        authState: 'network-error',
        statusText: `查詢裝置失敗：${msg}`,
        errorDetail: msg,
      };
    }

    const dev = Array.isArray(body1?.result) ? body1.result[0] : null;
    if (!dev || !dev.id) {
      return {
        ok: false,
        authState: 'not-found',
        statusText: `認證成功，但找不到符合「${selector}」之 HW-EG01G 裝置`,
      };
    }

    const deviceInfo = {
      id: Number(dev.id),
      name: String(dev.name || `HW-EG01G-${dev.id}`),
      connected: Boolean(dev.connected),
      ident: String(dev.configuration?.ident || rawSelector),
    };

    // Step 2: Fetch full telemetry
    const step2Url = `https://flespi.io/gw/devices/${deviceInfo.id}/telemetry/all`;
    const res2 = await fetch(step2Url, { headers });
    const body2 = await res2.json().catch(() => null);

    if (!res2.ok) {
      const msg = body2?.errors?.[0]?.reason || `HTTP ${res2.status}`;
      return {
        ok: false,
        authState: 'authenticated',
        statusText: `裝置已找到（${deviceInfo.connected ? '在線' : '離線'}），但讀取遙測失敗：${msg}`,
        device: deviceInfo,
        errorDetail: msg,
      };
    }

    const telemetryObj = (Array.isArray(body2?.result) ? body2.result[0]?.telemetry : null) || {};
    const lat = Number(readTelemetryVal(telemetryObj, ['position.latitude', 'position.lat']));
    const lng = Number(readTelemetryVal(telemetryObj, ['position.longitude', 'position.lon', 'position.lng']));
    const speedKmh = Number(readTelemetryVal(telemetryObj, ['position.speed']) ?? 0);
    const batteryPct = Number(readTelemetryVal(telemetryObj, ['battery.level', 'battery.charging.status']) ?? 100);
    const tamperRaw = readTelemetryVal(telemetryObj, [
      'tamper.alarm',
      'light.sensor.alarm',
      'alarm.event.tamper',
      'removal.alarm',
      'din.1',
    ]);
    const tamperAlert = Boolean(tamperRaw === true || tamperRaw === 1 || String(tamperRaw).toLowerCase() === 'true');
    const tsRaw = readTelemetryVal(telemetryObj, ['timestamp', 'server.timestamp']);
    const tsDate = typeof tsRaw === 'number' ? new Date(tsRaw * 1000) : new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestamp = `${tsDate.getFullYear()}-${pad(tsDate.getMonth() + 1)}-${pad(tsDate.getDate())} ${pad(tsDate.getHours())}:${pad(tsDate.getMinutes())}:${pad(tsDate.getSeconds())}`;

    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) > 0.01 && Math.abs(lng) > 0.01;

    return {
      ok: true,
      authState: 'authenticated',
      statusText: `認證成功 · ${deviceInfo.name}（ID ${deviceInfo.id}）· ${deviceInfo.connected ? '在線' : '休眠／離線'}${hasCoords ? '' : '（尚無有效 GPS 座標）'}`,
      device: deviceInfo,
      telemetry: hasCoords
        ? {
            lat,
            lng,
            speedKmh: Math.max(0, Math.round(speedKmh)),
            batteryPct: Math.min(100, Math.max(0, Math.round(batteryPct))),
            tamperAlert,
            timestamp,
          }
        : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      authState: 'network-error',
      statusText: `連線錯誤：${err instanceof Error ? err.message : '無法觸達 flespi.io 伺服器（請檢查網路或 CORS）'}`,
      errorDetail: err instanceof Error ? err.message : String(err),
    };
  }
}

export interface Jt808PacketMessage {
  type: 'telemetry' | 'heartbeat' | 'register' | 'status';
  ident?: string;
  lat?: number;
  lng?: number;
  speedKmh?: number;
  batteryPct?: number;
  tamperAlert?: boolean;
  connected?: boolean;
  timestamp?: string;
  message?: string;
}

/**
 * Connect to standalone Node.js JT808 TCP 6688 -> WebSocket bridge gateway.
 */
export function connectJt808Gateway(
  wsUrl: string,
  callbacks: {
    onOpen?: () => void;
    onMessage: (msg: Jt808PacketMessage) => void;
    onError?: (errText: string) => void;
    onClose?: () => void;
  }
): () => void {
  let ws: WebSocket | null = null;
  try {
    ws = new WebSocket(wsUrl);
    ws.onopen = () => callbacks.onOpen?.();
    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.data || '{}')) as Jt808PacketMessage;
        callbacks.onMessage(parsed);
      } catch {
        // ignore malformed packet
      }
    };
    ws.onerror = () => callbacks.onError?.(`無法連線至 JT808 WebSocket 閘道（${wsUrl}），請先執行 npm run gateway:jt808`);
    ws.onclose = () => callbacks.onClose?.();
  } catch (err) {
    callbacks.onError?.(err instanceof Error ? err.message : 'WebSocket 初始化失敗');
  }

  return () => {
    try {
      ws?.close();
    } catch {
      // ignore
    }
  };
}
