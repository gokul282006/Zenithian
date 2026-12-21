import React, { useEffect, useState } from 'react';
import {
  Thermometer,
  Wind,
  Droplets,
  CloudRain,
  Sun,
  Cloud,
  CloudLightning,
  CloudFog,
  AlertTriangle,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { Badge, Skeleton, SurfaceCard } from './ui/Primitives';

const WMO_LABELS = {
  0: { label: 'Clear Sky', icon: Sun },
  1: { label: 'Mainly Clear', icon: Sun },
  2: { label: 'Partly Cloudy', icon: Cloud },
  3: { label: 'Overcast', icon: Cloud },
  45: { label: 'Foggy', icon: CloudFog },
  48: { label: 'Rime Fog', icon: CloudFog },
  51: { label: 'Light Drizzle', icon: CloudRain },
  53: { label: 'Drizzle', icon: CloudRain },
  55: { label: 'Dense Drizzle', icon: CloudRain },
  61: { label: 'Light Rain', icon: CloudRain },
  63: { label: 'Moderate Rain', icon: CloudRain },
  65: { label: 'Heavy Rain', icon: CloudRain },
  71: { label: 'Light Snow', icon: Cloud },
  80: { label: 'Rain Showers', icon: CloudRain },
  81: { label: 'Heavy Showers', icon: CloudRain },
  82: { label: 'Violent Showers', icon: CloudLightning },
  95: { label: 'Thunderstorm', icon: CloudLightning },
  96: { label: 'Storm w/ Hail', icon: CloudLightning },
  99: { label: 'Severe Storm', icon: CloudLightning },
};

function getAqiStatus(aqi) {
  if (aqi == null || Number.isNaN(aqi)) return { label: 'Unavailable', variant: 'neutral' };
  if (aqi <= 50) return { label: 'Good', variant: 'success' };
  if (aqi <= 100) return { label: 'Moderate', variant: 'info' };
  if (aqi <= 150) return { label: 'Sensitive', variant: 'warning' };
  if (aqi <= 200) return { label: 'Unhealthy', variant: 'danger' };
  return { label: 'Hazardous', variant: 'danger' };
}

function getAdvisory(weather, aqi) {
  if (!weather) return null;
  const alerts = [];
  if ([65, 81, 82, 95, 96, 99].includes(weather.code)) {
    alerts.push('Heavy rain/storm alert — expect waterlogging on low roads.');
  }
  if (weather.temp >= 38) {
    alerts.push('Extreme heat advisory — limit midday outdoor work & hydrate.');
  } else if (weather.feelsLike >= 41) {
    alerts.push('High heat-index warning — elevated heat-stress risk.');
  }
  if (weather.wind >= 40) {
    alerts.push(`High wind alert (${Math.round(weather.wind)} km/h) — watch for fallen branches/wires.`);
  }
  if (aqi != null && aqi > 150) {
    alerts.push(`Poor air quality (US AQI ${aqi}) — consider wearing a mask outdoors.`);
  }
  return alerts[0] || null;
}

export default function LiveWeatherStrip({
  lat,
  lon,
  locationName = '',
  compact = false,
  onReportHazard,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const validCoords = Number.isFinite(Number(lat)) && Number.isFinite(Number(lon));

  const fetchWeather = async (signal) => {
    if (!validCoords) return;
    setLoading(true);
    setError(false);
    try {
      const fLat = Number(lat).toFixed(4);
      const fLon = Number(lon).toFixed(4);

      const weatherUrl =
        `https://api.open-meteo.com/v1/forecast?latitude=${fLat}&longitude=${fLon}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m` +
        `&hourly=precipitation_probability&daily=temperature_2m_max,temperature_2m_min,uv_index_max,precipitation_probability_max` +
        `&timezone=auto&forecast_days=1`;

      const airUrl =
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${fLat}&longitude=${fLon}` +
        `&current=us_aqi,pm2_5,pm10&timezone=auto`;

      const [wRes, aRes] = await Promise.all([
        fetch(weatherUrl, { signal }),
        fetch(airUrl, { signal }).catch(() => null),
      ]);

      if (!wRes.ok) throw new Error('Weather fetch failed');
      const wJson = await wRes.json();
      const aJson = aRes && aRes.ok ? await aRes.json() : null;

      const c = wJson.current || {};
      const d = wJson.daily || {};
      const ac = aJson?.current || {};

      setData({
        temp: c.temperature_2m,
        feelsLike: c.apparent_temperature,
        humidity: c.relative_humidity_2m,
        wind: c.wind_speed_10m,
        precip: c.precipitation,
        code: c.weather_code ?? 0,
        high: d.temperature_2m_max?.[0],
        low: d.temperature_2m_min?.[0],
        uvMax: d.uv_index_max?.[0],
        rainChance: d.precipitation_probability_max?.[0],
        aqi: ac.us_aqi != null ? Math.round(ac.us_aqi) : null,
        pm25: ac.pm2_5 != null ? Number(ac.pm2_5).toFixed(1) : null,
        updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(true);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchWeather(controller.signal);
    return () => controller.abort();
  }, [Number(lat).toFixed(3), Number(lon).toFixed(3)]);

  if (!validCoords || error) return null;

  if (loading && !data) {
    return (
      <SurfaceCard className={`p-3.5 ${compact ? '' : 'sm:p-4'}`}>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full hidden sm:block" />
        </div>
      </SurfaceCard>
    );
  }

  if (!data) return null;

  const wInfo = WMO_LABELS[data.code] || { label: 'Live Conditions', icon: Cloud };
  const WeatherIcon = wInfo.icon;
  const aqiMeta = getAqiStatus(data.aqi);
  const advisory = getAdvisory(data, data.aqi);

  return (
    <SurfaceCard className={`p-3.5 ${compact ? '' : 'sm:p-4'} border border-sky-200/80 dark:border-sky-500/20 bg-gradient-to-r from-sky-50/80 via-white to-cyan-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-cyan-950/20 space-y-2.5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-cyan-400 shrink-0">
            <WeatherIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                Live Weather &amp; Air Quality{locationName ? ` — ${locationName}` : ''}
              </span>
              <Badge variant="info" dot>Open-Meteo</Badge>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {wInfo.label} · Updated {data.updatedAt}
              {data.high != null && data.low != null && (
                <span> · H {Math.round(data.high)}° / L {Math.round(data.low)}°</span>
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchWeather()}
          aria-label="Refresh weather"
          title="Refresh live weather & AQI"
          className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className={`grid grid-cols-2 ${compact ? 'sm:grid-cols-3' : 'sm:grid-cols-5'} gap-2.5 text-xs`}>
        <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center gap-2.5">
          <Thermometer className="w-4 h-4 text-amber-500 shrink-0" />
          <div>
            <p className="font-display font-extrabold text-sm text-slate-900 dark:text-white leading-none">
              {data.temp != null ? `${Math.round(data.temp)}°C` : '—'}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              Feels {data.feelsLike != null ? `${Math.round(data.feelsLike)}°` : '—'}
            </p>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center gap-2.5">
          <CloudRain className="w-4 h-4 text-sky-500 shrink-0" />
          <div>
            <p className="font-display font-extrabold text-sm text-slate-900 dark:text-white leading-none">
              {data.rainChance != null ? `${data.rainChance}%` : '—'}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              Rain Chance
            </p>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center gap-2.5">
          <Droplets className="w-4 h-4 text-cyan-500 shrink-0" />
          <div>
            <p className="font-display font-extrabold text-sm text-slate-900 dark:text-white leading-none">
              {data.humidity != null ? `${data.humidity}%` : '—'}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              Humidity
            </p>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center gap-2.5">
          <Wind className="w-4 h-4 text-slate-500 shrink-0" />
          <div>
            <p className="font-display font-extrabold text-sm text-slate-900 dark:text-white leading-none">
              {data.wind != null ? `${Math.round(data.wind)} km/h` : '—'}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              Wind{data.uvMax != null ? ` · UV ${Math.round(data.uvMax)}` : ''}
            </p>
          </div>
        </div>

        <div className={`p-2.5 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 ${compact ? 'col-span-2 sm:col-span-2' : 'col-span-2 sm:col-span-1'}`}>
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
            <div className="min-w-0">
              <p className="font-display font-extrabold text-sm text-slate-900 dark:text-white leading-none">
                {data.aqi != null ? `AQI ${data.aqi}` : 'AQI —'}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {data.pm25 ? `PM2.5 ${data.pm25}` : 'Air Quality'}
              </p>
            </div>
          </div>
          <Badge variant={aqiMeta.variant} className="shrink-0 text-[10px] px-2 py-0.5">
            {aqiMeta.label}
          </Badge>
        </div>
      </div>

      {advisory && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-medium">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{advisory}</span>
          </div>
          {onReportHazard && (
            <button
              type="button"
              onClick={onReportHazard}
              className="font-bold underline hover:opacity-80 shrink-0"
            >
              Report Hazard →
            </button>
          )}
        </div>
      )}
    </SurfaceCard>
  );
}
