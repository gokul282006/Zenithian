import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import {
  Sparkles,
  FileText,
  MapPin,
  Globe,
  CheckCircle2,
  History,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Map,
  Presentation,
  Search,
  Newspaper,
  ExternalLink,
  AlertCircle,
  ShieldAlert,
  LocateFixed,
  Loader2,
  X,
} from 'lucide-react';
import { Badge, Button, EmptyState, Skeleton, SurfaceCard } from '../components/ui/Primitives';
import LocationMap from '../components/LocationMap';
import NewsFeedSection from '../components/NewsFeedSection';
import LiveWeatherStrip from '../components/LiveWeatherStrip';
import ResilientImage from '../components/ResilientImage';
import { useUserLocation } from '../context/LocationContext';
import { useAuth } from '../context/AuthContext';

const FEATURED_LOCATIONS = [
  {
    name: 'Musiri',
    state: 'Tamil Nadu',
    lat: 10.955,
    lon: 78.442,
    summary: 'Municipality on the northern bank of the Kaveri River in Tiruchirappalli district.',
  },
  {
    name: 'Chennai',
    state: 'Tamil Nadu',
    lat: 13.0827,
    lon: 80.2707,
    summary: 'Coastal metropolitan capital with verified civic, infrastructure & regional news feeds.',
  },
  {
    name: 'Kanchipuram',
    state: 'Tamil Nadu',
    lat: 12.8342,
    lon: 79.7036,
    summary: 'Historic heritage center known for architecture, weaving traditions & district records.',
  },
  {
    name: 'Coimbatore',
    state: 'Tamil Nadu',
    lat: 11.0168,
    lon: 76.9558,
    summary: 'Major industrial and educational hub along the Western Ghats corridor.',
  },
];

export default function Dashboard({ backendStatus }) {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const {
    permissionState,
    promptDismissed,
    userLocation,
    isTracking,
    locating,
    locationError,
    requestLocationAccess,
    stopTracking,
    dismissPrompt,
  } = useUserLocation();

  const [historyItems, setHistoryItems] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [quickLocation, setQuickLocation] = useState('');
  const [slideIdx, setSlideIdx] = useState(0);
  const [useLiveLocation, setUseLiveLocation] = useState(true);
  const [featuredNews, setFeaturedNews] = useState([]);
  const [featuredImages, setFeaturedImages] = useState([]);
  const [loadingFeed, setLoadingFeed] = useState(false);

  const activePlace =
    useLiveLocation && userLocation
      ? {
          name: userLocation.name,
          state: userLocation.state || '',
          country: userLocation.country || 'India',
          lat: userLocation.lat,
          lon: userLocation.lon,
          summary:
            userLocation.displayName ||
            `Live tracked location (${userLocation.lat.toFixed(4)}, ${userLocation.lon.toFixed(4)})`,
          isUserLocation: true,
        }
      : {
          ...FEATURED_LOCATIONS[slideIdx],
          country: 'India',
          isUserLocation: false,
        };
  useEffect(() => {
    if (userLocation) {
      setUseLiveLocation(true);
    }
  }, [userLocation?.name, userLocation?.lat, userLocation?.lon]);

  useEffect(() => {
    async function loadHistory() {
      setLoadingHistory(true);
      const res = await api.getHistory();
      if (res.success) {
        setHistoryItems(res.history);
      }
      setLoadingHistory(false);
    }
    loadHistory();
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadPreviewData() {
      setLoadingFeed(true);
      let gotFastImages = false;
      let gotFastNews = false;

      // 1. Fire fast edge /api/news in parallel so desktop photos & news render in ~1s without waiting for Render cold start
      const edgePromise = fetch(
        `/api/news?location=${encodeURIComponent(activePlace.name)}&state=${encodeURIComponent(activePlace.state || '')}&country=${encodeURIComponent(activePlace.country || 'India')}&timeframe=7d`
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((fbJson) => {
          if (cancelled || !fbJson?.success) return;
          if (Array.isArray(fbJson.images) && fbJson.images.length > 0) {
            gotFastImages = true;
            setFeaturedImages(fbJson.images);
          }
          if (Array.isArray(fbJson.recent_events) && fbJson.recent_events.length > 0) {
            gotFastNews = true;
            setFeaturedNews(fbJson.recent_events);
          }
          setLoadingFeed(false);
        })
        .catch(() => {});

      // 2. Also request full backend retrieval and merge only non-empty results
      const backendPromise = api
        .retrieveLocation({
          location: activePlace.name,
          state: activePlace.state,
          country: activePlace.country || 'India',
          categories: ['tourism', 'history'],
          include_recent_events: true,
          recent_events_timeframe: '7d',
        })
        .then((res) => {
          if (cancelled || !res.success || !res.data) return;
          if (Array.isArray(res.data.recent_events) && res.data.recent_events.length > 0) {
            setFeaturedNews(res.data.recent_events);
          } else if (!gotFastNews) {
            setFeaturedNews([]);
          }
          if (Array.isArray(res.data.images) && res.data.images.length > 0) {
            setFeaturedImages(res.data.images);
          } else if (!gotFastImages) {
            setFeaturedImages([]);
          }
        })
        .catch(() => {});

      await Promise.race([edgePromise, backendPromise]);
      await Promise.allSettled([edgePromise, backendPromise]);
      if (!cancelled) setLoadingFeed(false);
    }
    loadPreviewData();
    return () => {
      cancelled = true;
    };
  }, [activePlace.name, activePlace.state, activePlace.country]);

  const handleQuickExplore = (e) => {
    e.preventDefault();
    if (!quickLocation.trim()) return;
    navigate(`/map?q=${encodeURIComponent(quickLocation.trim())}`);
  };

  const nextSlide = () => {
    setUseLiveLocation(false);
    setSlideIdx((i) => (i + 1) % FEATURED_LOCATIONS.length);
  };
  const prevSlide = () => {
    setUseLiveLocation(false);
    setSlideIdx((i) => (i - 1 + FEATURED_LOCATIONS.length) % FEATURED_LOCATIONS.length);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Personalized Normal User Welcome Strip */}
      {isAuthenticated && user && (
        <SurfaceCard className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-blue-500/20 bg-gradient-to-r from-blue-600/10 via-cyan-500/5 to-transparent">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0 shadow-sm">
              {(user.name || user.email || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400 font-semibold">
                User Dashboard
              </p>
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                Welcome back, {user.name || user.email}
              </h2>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button size="sm" variant="secondary" onClick={() => navigate('/zen-ai')}>
              <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
              <span>Terra AI</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/generate')}>
              <FileText className="w-3.5 h-3.5 text-blue-500" />
              <span>Report Generator</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/presentation-studio')}>
              <Presentation className="w-3.5 h-3.5 text-indigo-500" />
              <span>Presentation Studio</span>
            </Button>
          </div>
        </SurfaceCard>
      )}

      {/* Location Permission & Live Tracking Banner */}
      {!userLocation && permissionState !== 'denied' && !promptDismissed && (
        <SurfaceCard className="p-4 sm:p-5 border border-cyan-500/40 bg-gradient-to-r from-cyan-500/10 via-blue-600/10 to-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
              <LocateFixed className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Allow Location Access for Live Local News
                </h2>
                <Badge variant="blue">Default: Musiri</Badge>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Currently showing <span className="font-semibold">Musiri, Tamil Nadu</span>. Allow location permission to track your live GPS position and load news for your area.
              </p>
              {locationError && (
                <p className="text-xs font-medium text-amber-600 dark:text-amber-400 pt-0.5">
                  {locationError}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={requestLocationAccess}
              disabled={locating}
              className="bg-blue-700 hover:bg-blue-800 from-blue-700 to-cyan-600"
            >
              {locating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" />
              )}
              <span>{locating ? 'Locating...' : 'Allow Location Access'}</span>
            </Button>
            <button
              type="button"
              onClick={dismissPrompt}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1"
            >
              <span>Keep Musiri</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </SurfaceCard>
      )}

      {!userLocation && (permissionState === 'denied' || promptDismissed) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 text-xs">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400 shrink-0" />
            <span>
              {locationError || 'Showing default location: Musiri, Tamil Nadu.'}
            </span>
          </div>
          <button
            type="button"
            onClick={requestLocationAccess}
            disabled={locating}
            className="inline-flex items-center gap-1.5 font-semibold text-blue-700 dark:text-cyan-400 hover:underline"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>{locating ? 'Locating...' : 'Enable Live Location'}</span>
          </button>
        </div>
      )}
      {/* Wide Portal Showcase Banner */}
      <SurfaceCard className="overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Official Summary & Quick Lookup */}
          <div className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-5 bg-white dark:bg-slate-900">
            <div className="space-y-3">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                Location Intelligence & Content Portal
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Search any village, town, or city—or click directly on the interactive map—to highlight geographic boundaries, browse real local news, and generate structured reports or PowerPoint (.pptx) presentations.
              </p>
            </div>

            <div className="space-y-3">
              <form onSubmit={handleQuickExplore} className="flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={quickLocation}
                    onChange={(e) => setQuickLocation(e.target.value)}
                    placeholder="Enter any location (e.g. Musiri, Chennai)..."
                    className="input-field pl-9"
                  />
                </div>
                <Button type="submit" size="md" className="bg-blue-700 hover:bg-blue-800 from-blue-700 to-blue-600 shrink-0">
                  <span>Inspect</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </form>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => navigate(`/intelligence?q=${encodeURIComponent(activePlace.name)}`)}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>2.0 Intelligence Hub</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate(`/generate?location=${encodeURIComponent(activePlace.name)}&state=${encodeURIComponent(activePlace.state)}`)}
                >
                  <FileText className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Generate Report</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate(`/presentation-studio?location=${encodeURIComponent(activePlace.name)}&state=${encodeURIComponent(activePlace.state)}`)}
                >
                  <Presentation className="w-3.5 h-3.5 text-blue-600" />
                  <span>Create Presentation (.pptx)</span>
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => navigate(`/complaint?location=${encodeURIComponent(activePlace.name)}&lat=${activePlace.lat}&lon=${activePlace.lon}`)}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Report Emergency</span>
                </Button>
              </div>
            </div>
          </div>

          {/* Right: Live Interactive Map Preview */}
          <div className="lg:col-span-7 p-3 bg-slate-50 dark:bg-slate-950 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800">
            <LocationMap
              lat={activePlace.lat}
              lon={activePlace.lon}
              zoom={15.6}
              locationLabel={`${activePlace.name}, ${activePlace.state}`}
              displayName={activePlace.summary}
              onInspectPlace={(place) => navigate(`/map?q=${encodeURIComponent(place.place_name)}`)}
              className="h-72 sm:h-80"
              showControls={true}
            />
          </div>
        </div>
      </SurfaceCard>

      {/* Live Weather, AQI & Civic Advisory Strip */}
      <LiveWeatherStrip
        lat={activePlace.lat}
        lon={activePlace.lon}
        locationName={activePlace.name}
        onReportHazard={() =>
          navigate(
            `/complaint?location=${encodeURIComponent(activePlace.name)}&lat=${activePlace.lat}&lon=${activePlace.lon}`
          )
        }
      />

      {/* 4-Column Color-Coded Portal Cards (Institutional Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Tourism & Landmarks (Olive / Emerald Green Header) */}
        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col">
          <div className="bg-lime-700 text-white px-4 py-2.5 flex items-center justify-between">
            <h2 className="font-display font-bold text-sm">Tourism & Landmarks</h2>
            <span className="text-[11px] font-mono opacity-90">{activePlace.name}</span>
          </div>
          <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
            <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 h-40 bg-slate-100 dark:bg-slate-800">
              {featuredImages[0]?.thumbnail || featuredImages[0]?.url ? (
                <ResilientImage
                  src={featuredImages[0].thumbnail || featuredImages[0].url}
                  fallbackSrc={featuredImages[0].url}
                  alt={featuredImages[0].title || activePlace.name}
                  loading="eager"
                  className="w-full h-full object-cover"
                  fallback={
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center space-y-1">
                      <MapPin className="w-6 h-6 text-lime-700" />
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{activePlace.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{activePlace.summary}</p>
                    </div>
                  }
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center space-y-1">
                  <MapPin className="w-6 h-6 text-lime-700" />
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{activePlace.name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{activePlace.summary}</p>
                </div>
              )}

              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous location"
                className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded bg-slate-900/70 hover:bg-slate-900 text-white flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next location"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded bg-slate-900/70 hover:bg-slate-900 text-white flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <div className="absolute bottom-0 inset-x-0 bg-slate-950/75 px-2.5 py-1 text-[11px] text-white font-medium truncate">
                {featuredImages[0]?.title || `${activePlace.name}, ${activePlace.state}`}
              </div>
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => navigate(`/map?q=${encodeURIComponent(activePlace.name)}`)}
                className="px-4 py-1.5 rounded bg-indigo-950 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
              >
                Explore
              </button>
            </div>
          </div>
        </div>

        {/* Card 2: Briefings & Documents (Crimson Header) */}
        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col">
          <div className="bg-rose-800 text-white px-4 py-2.5">
            <h2 className="font-display font-bold text-sm">Documents & Briefings</h2>
          </div>
          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
            <ul className="space-y-3 text-xs font-medium text-slate-700 dark:text-slate-200">
              {[
                { label: 'Executive Reports', dot: 'bg-blue-500', to: '/generate?format=Report' },
                { label: 'Location Summaries', dot: 'bg-emerald-500', to: '/generate?format=Summary' },
                { label: 'Public Announcements', dot: 'bg-purple-500', to: '/generate?format=Public%20Announcement' },
                { label: 'Email Briefings', dot: 'bg-rose-500', to: '/generate?format=Email' },
                { label: 'PowerPoint Decks (.pptx)', dot: 'bg-amber-500', to: '/presentation-studio' },
              ].map((doc) => (
                <li key={doc.label}>
                  <button
                    type="button"
                    onClick={() => navigate(doc.to)}
                    className="w-full flex items-center gap-3 text-left hover:text-blue-700 dark:hover:text-cyan-400 transition-colors"
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${doc.dot} ring-2 ring-slate-200 dark:ring-slate-700 shrink-0`} />
                    <span>{doc.label}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => navigate('/generate')}
                className="px-4 py-1.5 rounded bg-indigo-950 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
              >
                Create
              </button>
            </div>
          </div>
        </div>

        {/* Card 3: Normal User Modules (Warm Gold Header) */}
        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col">
          <div className="bg-amber-700 text-white px-4 py-2.5">
            <h2 className="font-display font-bold text-sm">Platform Modules</h2>
          </div>
          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
            <ul className="space-y-3 text-xs font-medium text-slate-700 dark:text-slate-200">
              {[
                { label: 'Terra AI Chat', to: '/zen-ai' },
                { label: 'Location Explorer', to: '/map' },
                { label: 'AI Research Assistant', to: '/assistant' },
                { label: 'Report Generator', to: '/generate' },
                { label: 'Presentation Studio', to: '/presentation-studio' },
                { label: 'Social Media Studio', to: '/social-studio' },
              ].map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => navigate(item.to)}
                    className="w-full flex items-center gap-2.5 text-left hover:text-blue-700 dark:hover:text-cyan-400 transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5 text-blue-700 dark:text-cyan-400 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => navigate('/map')}
                className="px-4 py-1.5 rounded bg-indigo-950 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
              >
                More
              </button>
            </div>
          </div>
        </div>

        {/* Card 4: Live News & Updates (Sky Blue Header) */}
        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col">
          <div className="bg-sky-700 text-white px-4 py-2.5 flex items-center justify-between">
            <h2 className="font-display font-bold text-sm">Live News & Updates</h2>
            <Newspaper className="w-4 h-4 opacity-90" />
          </div>
          <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
            {loadingFeed ? (
              <div className="space-y-2.5">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : featuredNews.length > 0 ? (
              <div className="space-y-2.5">
                {featuredNews.slice(0, 3).map((ev, i) => (
                  <a
                    key={i}
                    href={ev.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-start gap-2.5 p-2 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-sky-500/40 transition-colors"
                  >
                    {ev.image_url && (
                      <ResilientImage
                        src={ev.image_url}
                        alt={ev.title}
                        className="w-12 h-11 rounded object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 line-clamp-2 leading-snug">
                        {ev.title}
                      </p>
                      <p className="text-[10px] text-sky-700 dark:text-cyan-400 mt-1 flex items-center justify-between">
                        <span className="truncate">{ev.publisher} · {ev.pub_date}</span>
                        <ExternalLink className="w-2.5 h-2.5 shrink-0 ml-1" />
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center space-y-1">
                <p className="font-semibold text-slate-700 dark:text-slate-300">No recent news matched {activePlace.name}</p>
                <p className="text-[11px]">Click More to inspect another town or city.</p>
              </div>
            )}

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => navigate(`/map?q=${encodeURIComponent(activePlace.name)}`)}
                className="px-4 py-1.5 rounded bg-indigo-950 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
              >
                More
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Regional Trending News & Incident Photo Showcase */}
      {featuredNews.length > 0 && (
        <NewsFeedSection
          events={featuredNews}
          location={activePlace.name}
          requestedTimeframe="7d"
          title={`${activePlace.name} — Regional News & Incident Photo Feed`}
        />
      )}

      {/* Bottom Row: Saved Output Archive & System Source Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SurfaceCard className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-blue-600" />
              Recent Saved Outputs ({loadingHistory ? '—' : historyItems.length})
            </h3>
            <button
              type="button"
              onClick={() => navigate('/history')}
              className="text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
            >
              <span>View Archive</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loadingHistory ? (
            <div className="space-y-2.5">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : historyItems.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No saved outputs in session"
              description="Generate a report or PowerPoint deck and save it to view it here."
              action={
                <Button size="sm" onClick={() => navigate('/generate')}>
                  Generate Briefing
                </Button>
              }
            />
          ) : (
            <div className="space-y-2">
              {historyItems.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.location} · {item.output_format}
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => navigate('/history')}>
                    Open
                  </Button>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-5 p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            Citizen Services &amp; Quick Helplines
          </h3>
          <div className="space-y-2 text-xs">
            {[
              { title: 'Emergency Police / Dispatch', desc: '24x7 rapid emergency helpline', tel: '112', label: 'Call 112' },
              { title: 'Fire & Rescue Services', desc: 'Immediate fire tender assistance', tel: '101', label: 'Call 101' },
              { title: 'Medical Ambulance', desc: 'Government emergency medical care', tel: '108', label: 'Call 108' },
            ].map((item) => (
              <div
                key={item.tel}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">{item.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.desc}</p>
                </div>
                <a
                  href={`tel:${item.tel}`}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] shrink-0 transition-colors"
                >
                  {item.label}
                </a>
              </div>
            ))}
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
