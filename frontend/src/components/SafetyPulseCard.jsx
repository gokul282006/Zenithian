import React, { useMemo } from 'react';
import { ShieldCheck, HeartPulse, Bus, Building2, Phone, ShieldAlert, Navigation } from 'lucide-react';
import { Badge, Button, SurfaceCard } from './ui/Primitives';

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findNearest(pois, lat, lon, category) {
  const candidates = (pois || []).filter((p) => p.category === category && p.lat && p.lon);
  if (candidates.length === 0) return null;
  let best = null;
  for (const p of candidates) {
    const dist = haversineKm(lat, lon, Number(p.lat), Number(p.lon));
    if (!best || dist < best.distanceKm) {
      best = { ...p, distanceKm: dist };
    }
  }
  return best;
}

export default function SafetyPulseCard({ lat, lon, locationLabel, pois = [], onEscalate }) {
  const nearest = useMemo(() => {
    const nLat = Number(lat);
    const nLon = Number(lon);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) return null;
    return {
      healthcare: findNearest(pois, nLat, nLon, 'healthcare'),
      government: findNearest(pois, nLat, nLon, 'government'),
      transport: findNearest(pois, nLat, nLon, 'transport'),
      education: findNearest(pois, nLat, nLon, 'education'),
    };
  }, [pois, lat, lon]);

  if (!nearest) return null;

  const formatDist = (km) => {
    if (km == null) return '—';
    return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
  };

  const rows = [
    { key: 'healthcare', label: 'Nearest Healthcare', item: nearest.healthcare, icon: HeartPulse, color: 'text-rose-500' },
    { key: 'government', label: 'Nearest Gov / Safety', item: nearest.government, icon: ShieldCheck, color: 'text-purple-500' },
    { key: 'transport', label: 'Nearest Transit', item: nearest.transport, icon: Bus, color: 'text-amber-500' },
    { key: 'education', label: 'Nearest School / College', item: nearest.education, icon: Building2, color: 'text-blue-500' },
  ];

  const hasAny = rows.some((r) => r.item);

  return (
    <SurfaceCard className="p-4 space-y-3 border border-slate-200 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5 text-cyan-500" />
            Nearest Civic Services &amp; Emergency Pulse
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Live straight-line distance from {locationLabel || 'selected pin'} (OpenStreetMap 5 km)
          </p>
        </div>
        <Badge variant={hasAny ? 'success' : 'neutral'}>
          {pois.length} POIs Indexed
        </Badge>
      </div>

      {hasAny ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {rows.map(({ key, label, item, icon: Icon, color }) => (
            <div
              key={key}
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${color}`} />
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {label}
                  </p>
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {item ? item.name : 'Not mapped in 5 km'}
                  </p>
                </div>
              </div>
              {item && (
                <span className="font-mono font-bold text-[11px] text-cyan-600 dark:text-cyan-400 shrink-0">
                  {formatDist(item.distanceKm)}
                </span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          OpenStreetMap POI layer is still syncing for this pin. Use the emergency quick-dial numbers below anytime.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {[
            { label: 'Police 112', tel: '112' },
            { label: 'Fire 101', tel: '101' },
            { label: 'Ambulance 108', tel: '108' },
          ].map((h) => (
            <a
              key={h.tel}
              href={`tel:${h.tel}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 font-semibold text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Phone className="w-3 h-3" />
              <span>{h.label}</span>
            </a>
          ))}
        </div>

        {onEscalate && (
          <Button variant="danger" size="sm" onClick={onEscalate}>
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Escalate Here</span>
          </Button>
        )}
      </div>
    </SurfaceCard>
  );
}
