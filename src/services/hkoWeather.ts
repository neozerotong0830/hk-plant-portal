import { FALLBACK_WEATHER } from '../data/seedGenerator';
import type { HkoWeatherState, WeatherForecastDay } from '../types/domain';

const HKO_BASE = 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php';

interface HkoWarningMeta {
  actionNote: string;
  level: 'warn' | 'danger';
}

const WARNING_ADVICE_MAP: Record<string, HkoWarningMeta> = {
  WTCSGNL: {
    actionNote: '熱帶氣旋警告生效：立即檢查履帶吊機（CC）收臂綁固、停用高空工作台（AWP）並清空低窪基坑電器。',
    level: 'danger',
  },
  WRAIN: {
    actionNote: '暴雨警告生效：暫停露天電焊（KDW）與高壓電源接駁，加強基坑排水泵（WP）巡檢。',
    level: 'danger',
  },
  WTS: {
    actionNote: '雷暴警告生效：吊機吊臂及露天金屬鑽塔須暫停高空吊裝作業，人員撤離空曠處。',
    level: 'danger',
  },
  WMSGNL: {
    actionNote: '強烈季候風信號生效：履帶吊機（CC）、服務吊機（SC）及高空工作台（AWP）操作前請複核風速儀讀數。',
    level: 'warn',
  },
  WFIRE: {
    actionNote: '火災危險警告生效：地盤燒焊（KDW）、氣割及柴油機加油作業須嚴格執行防火監視與滅火筒備勤。',
    level: 'warn',
  },
  WHOT: {
    actionNote: '酷熱天氣警告生效：啟動地盤防暑輪休機制，並密切監控動力站（OSP/HHPP）液壓油散熱溫度。',
    level: 'warn',
  },
  WCOLD: {
    actionNote: '寒冷天氣警告生效：清晨啟動柴油機（AC/GE/RCDPP）前請預熱至少 5 分鐘並檢查電瓶電壓。',
    level: 'warn',
  },
  WL: {
    actionNote: '山泥傾瀉警告生效：斜坡探土（SD/HDC）及近坡腳樁機作業須即時評估邊坡穩定性。',
    level: 'danger',
  },
};

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6500): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

function formatHkoTime(isoStr?: string): string {
  if (!isoStr) {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr.slice(0, 16).replace('T', ' ');
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatForecastDate(raw: string): string {
  if (!raw || raw.length < 8) return raw || '--/--';
  return `${raw.slice(4, 6)}/${raw.slice(6, 8)}`;
}

/**
 * Fetch live Hong Kong Observatory Open Data (rhrread + fnd + warnsum)
 * with graceful fallback to FALLBACK_WEATHER when offline or blocked.
 */
export async function fetchHkoLiveWeather(fallback: HkoWeatherState = FALLBACK_WEATHER): Promise<{
  weather: HkoWeatherState;
  ok: boolean;
  error?: string;
}> {
  try {
    const [rhr, fnd, warns] = await Promise.all([
      fetchJsonWithTimeout<any>(`${HKO_BASE}?dataType=rhrread&lang=tc`),
      fetchJsonWithTimeout<any>(`${HKO_BASE}?dataType=fnd&lang=tc`),
      fetchJsonWithTimeout<any>(`${HKO_BASE}?dataType=warnsum&lang=tc`).catch(() => ({})),
    ]);

    const tempList: any[] = Array.isArray(rhr?.temperature?.data) ? rhr.temperature.data : [];
    const hkoTemp =
      tempList.find((t) => t.place === '香港天文台') ||
      tempList.find((t) => t.place === '京士柏') ||
      tempList[0];
    const temperature = typeof hkoTemp?.value === 'number' ? hkoTemp.value : fallback.temperature;

    const humList: any[] = Array.isArray(rhr?.humidity?.data) ? rhr.humidity.data : [];
    const humidity = typeof humList[0]?.value === 'number' ? humList[0].value : fallback.humidity;

    const uvList: any[] = Array.isArray(rhr?.uvindex?.data) ? rhr.uvindex.data : [];
    const uvIndex = typeof uvList[0]?.value === 'number' ? uvList[0].value : 0;

    const warnings: HkoWeatherState['warnings'] = [];
    if (warns && typeof warns === 'object') {
      Object.entries(warns).forEach(([key, val]: [string, any]) => {
        if (!val || typeof val !== 'object') return;
        const code = String(val.code || key);
        const name = String(val.name || val.type || code);
        const advice = WARNING_ADVICE_MAP[key] || WARNING_ADVICE_MAP[code] || {
          actionNote: '請各前線地盤主管密切留意香港天文台最新公佈，並按機械安全守則適時調整作業。',
          level: 'warn' as const,
        };
        warnings.push({
          code,
          name: val.type && val.type !== name ? `${name}（${val.type}）` : name,
          actionNote: advice.actionNote,
          level: advice.level,
        });
      });
    }

    const rawForecast: any[] = Array.isArray(fnd?.weatherForecast) ? fnd.weatherForecast : [];
    const forecast: WeatherForecastDay[] =
      rawForecast.length > 0
        ? rawForecast.slice(0, 4).map((d) => ({
            date: formatForecastDate(String(d.forecastDate || '')),
            week: String(d.week || ''),
            tempMin: Number(d.forecastMintemp?.value ?? 18),
            tempMax: Number(d.forecastMaxtemp?.value ?? 24),
            desc: String(d.forecastWeather || '').slice(0, 12) || '多雲',
            wind: String(d.forecastWind || ''),
            rainProb: String(d.PSR || ''),
          }))
        : fallback.forecast;

    const weather: HkoWeatherState = {
      source: 'hko-live',
      updatedAt: formatHkoTime(rhr?.updateTime || fnd?.updateTime),
      temperature,
      humidity,
      uvIndex,
      generalSituation: String(fnd?.generalSituation || fallback.generalSituation),
      warnings,
      forecast,
    };

    return { weather, ok: true };
  } catch (err) {
    return {
      weather: { ...fallback, source: 'fallback' },
      ok: false,
      error: err instanceof Error ? err.message : '無法連線至香港天文台 API',
    };
  }
}
