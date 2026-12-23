import React, { useMemo, useState } from 'react';
import {
  Newspaper,
  Clock,
  ExternalLink,
  TrendingUp,
  ImageOff,
  Camera,
} from 'lucide-react';
import { Badge, SurfaceCard } from './ui/Primitives';
import ResilientImage from './ResilientImage';

function decodeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;/g, "'");
}

function getCategoryStyle(category) {
  switch (category) {
    case 'Crime & Safety':
      return 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30';
    case 'Traffic & Roads':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    case 'Civic & Weather':
      return 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30';
    default:
      return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30';
  }
}

function NewsThumb({ src, alt, fallbackLabel }) {
  const placeholder = (
    <div className="w-28 sm:w-36 h-24 sm:h-28 rounded-xl bg-gradient-to-br from-blue-600/15 via-cyan-500/15 to-slate-200 dark:from-blue-900/40 dark:via-cyan-900/30 dark:to-slate-800 border border-cyan-500/25 flex flex-col items-center justify-center text-blue-700 dark:text-cyan-300 shrink-0 px-2 text-center">
      <Newspaper className="w-5 h-5 mb-1 opacity-85" />
      <span className="text-[10px] font-bold leading-tight tracking-wide uppercase">News Desk</span>
    </div>
  );

  if (!src) {
    return placeholder;
  }

  return (
    <div className="w-28 sm:w-36 h-24 sm:h-28 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-900 shrink-0 relative">
      <ResilientImage
        src={src}
        alt={alt}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        fallback={
          <div className="w-full h-full bg-gradient-to-br from-blue-600/15 via-cyan-500/15 to-slate-200 dark:from-blue-900/40 dark:via-cyan-900/30 dark:to-slate-800 flex flex-col items-center justify-center text-blue-700 dark:text-cyan-300 px-2 text-center">
            <Newspaper className="w-5 h-5 mb-1 opacity-85" />
            <span className="text-[10px] font-bold leading-tight tracking-wide uppercase">News Desk</span>
          </div>
        }
      />
      {fallbackLabel && (
        <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-950/75 text-[9px] font-semibold text-white">
          <Camera className="w-2.5 h-2.5" />
          Place
        </span>
      )}
    </div>
  );
}

export default function NewsFeedSection({
  events = [],
  location = '',
  requestedTimeframe = '48h',
  scopeNote = '',
  title,
}) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [viewMode, setViewMode] = useState('cards');

  const duplicatesRemoved = useMemo(
    () => events.reduce((max, ev) => Math.max(max, Number(ev.duplicates_removed || 0)), 0),
    [events]
  );

  const categories = useMemo(() => {
    const counts = { All: events.length };
    events.forEach((ev) => {
      const cat = ev.category || ev.event_category || 'Local Update';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return Object.entries(counts);
  }, [events]);

  const filteredEvents = useMemo(() => {
    if (selectedCategory === 'All') return events;
    return events.filter((ev) => (ev.category || ev.event_category || 'Local Update') === selectedCategory);
  }, [events, selectedCategory]);

  if (!events || events.length === 0) {
    return null;
  }

  const expandedUsed = events.some(
    (ev) => ev.timeframe && ev.timeframe !== requestedTimeframe && ev.timeframe !== '48h'
  );

  return (
    <SurfaceCard className="p-5 sm:p-6 space-y-4">
      {/* Vikatan-Inspired TRENDING Pill Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800 custom-scrollbar">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-rose-600 text-white text-[11px] font-extrabold uppercase tracking-wider shrink-0 shadow-xs">
          <TrendingUp className="w-3.5 h-3.5" />
          <span>TRENDING</span>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-[11px] font-bold shrink-0">
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
          TODAY NEWS LIVE
        </span>

        {categories.map(([cat, count]) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors shrink-0 ${
                active
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500/50'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Newspaper className="w-5 h-5 text-rose-600 dark:text-cyan-400" />
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {title || `${location ? `${location} — ` : ''}Regional News & Incident Photo Feed`}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {scopeNote && (
            <Badge variant="warning">
              {scopeNote}
            </Badge>
          )}
          {expandedUsed && (
            <Badge variant="info">
              Auto-expanded beyond {requestedTimeframe} to include latest verified web coverage
            </Badge>
          )}
          {duplicatesRemoved > 0 && (
            <Badge variant="success">
              {duplicatesRemoved} duplicate{duplicatesRemoved > 1 ? 's' : ''} removed
            </Badge>
          )}
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-2.5 py-1 transition-colors ${viewMode === 'cards' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'}`}
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`px-2.5 py-1 transition-colors ${viewMode === 'timeline' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'}`}
            >
              Timeline
            </button>
          </div>
          <Badge variant="neutral">{filteredEvents.length} Articles</Badge>
        </div>
      </div>

      {viewMode === 'timeline' ? (
        <ol className="relative border-l-2 border-cyan-500/30 ml-3 space-y-4 py-1">
          {filteredEvents.map((ev, idx) => {
            const cat = ev.category || ev.event_category || 'Local Update';
            return (
              <li key={`tl-${ev.url}-${idx}`} className="ml-5 relative">
                <span className="absolute -left-[27px] top-1.5 w-3 h-3 rounded-full bg-cyan-500 ring-4 ring-white dark:ring-slate-900" />
                <a
                  href={ev.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 hover:border-cyan-500/50 transition-colors space-y-1"
                >
                  <div className="flex flex-wrap items-center gap-2 text-[10px]">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border font-bold ${getCategoryStyle(cat)}`}>{cat}</span>
                    <span className="font-mono text-slate-500 flex items-center gap-1"><Clock className="w-3 h-3" />{ev.pub_date || 'Recent'}</span>
                    <span className="font-semibold text-cyan-700 dark:text-cyan-400">{ev.publisher || 'Verified Source'}</span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">{decodeHtml(ev.title)}</p>
                  {ev.snippet && decodeHtml(ev.snippet) !== decodeHtml(ev.title) && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">{decodeHtml(ev.snippet)}</p>
                  )}
                </a>
              </li>
            );
          })}
        </ol>
      ) : (
      /* 2-Column Photo + Headline Cards */
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredEvents.map((ev, idx) => {
          const cat = ev.category || ev.event_category || 'Local Update';
          return (
            <a
              key={`${ev.url}-${idx}`}
              href={ev.url}
              target="_blank"
              rel="noreferrer"
              className="group flex items-start gap-3.5 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-cyan-500/50 hover:shadow-md transition-all"
            >
              <NewsThumb
                src={ev.image_url}
                alt={decodeHtml(ev.title)}
                fallbackLabel={ev.image_is_fallback}
              />

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${getCategoryStyle(cat)}`}
                  >
                    {cat}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <Clock className="w-3 h-3" />
                    {ev.pub_date || 'Recent'}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-cyan-400 transition-colors line-clamp-2 leading-snug">
                  {decodeHtml(ev.title)}
                </h3>

                {ev.snippet && decodeHtml(ev.snippet) !== decodeHtml(ev.title) && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {decodeHtml(ev.snippet)}
                  </p>
                )}

                <div className="flex items-center justify-between pt-0.5 text-[11px]">
                  <span className="font-semibold text-cyan-700 dark:text-cyan-400 truncate max-w-[75%]">
                    {ev.publisher || 'Verified News Desk'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 group-hover:text-cyan-500 font-semibold shrink-0">
                    Read
                    <ExternalLink className="w-3 h-3" />
                  </span>
                </div>
              </div>
            </a>
          );
        })}
      </div>
      )}
    </SurfaceCard>
  );
}
