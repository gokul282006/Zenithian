import React from 'react';
import { Compass, MapPin, Sparkles } from 'lucide-react';
import { SurfaceCard } from './ui/Primitives';

export default function LocalLeadershipAndTourism({ location, tourismAndCulture }) {
  if (!tourismAndCulture) {
    return null;
  }

  const popularSpots = tourismAndCulture?.popular_spots || [];
  const hiddenGems = tourismAndCulture?.hidden_gems || [];
  const whyVisit =
    tourismAndCulture?.why_visit ||
    `${location} features regional heritage landmarks, geographic identity, and local civic culture.`;

  return (
    <div className="space-y-6 my-4">
      {/* Tourism & Cultural Discovery */}
      <SurfaceCard className="p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center text-cyan-500">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] font-mono font-bold tracking-widest text-cyan-500 uppercase">
              Tourism & Cultural Identity
            </span>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Discover {location} & Local Landmarks
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
              <MapPin className="w-3.5 h-3.5 text-blue-500" />
              <span>Verified Landmarks</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {popularSpots.length > 0 ? (
                popularSpots.map((spot, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium border border-slate-200 dark:border-slate-700"
                  >
                    {spot}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  No specific landmarks indexed in retrieved summary.
                </span>
              )}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-cyan-500/8 border border-cyan-500/25 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-cyan-700 dark:text-cyan-300 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
              <span>Local Points of Interest</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {hiddenGems.length > 0 ? (
                hiddenGems.map((gem, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 text-xs font-semibold border border-cyan-500/30"
                  >
                    {gem}
                  </span>
                ))
              ) : (
                <span className="text-xs text-cyan-700 dark:text-cyan-300">
                  No additional points of interest listed in retrieved sources.
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-100/50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 space-y-1.5">
          <span className="text-[11px] font-mono font-bold text-slate-500 uppercase tracking-wider">
            Regional Overview & Local Significance
          </span>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{whyVisit}</p>
        </div>
      </SurfaceCard>
    </div>
  );
}
