import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import LocationMap from '../components/LocationMap';
import NewsFeedSection from '../components/NewsFeedSection';
import LiveWeatherStrip from '../components/LiveWeatherStrip';
import SafetyPulseCard from '../components/SafetyPulseCard';
import ResilientImage from '../components/ResilientImage';
import {
  Badge,
  Button,
  EmptyState,
  Skeleton,
  SurfaceCard,
} from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { useUserLocation } from '../context/LocationContext';
import {
  Search,
  MapPin,
  Globe,
  AlertTriangle,
  Sparkles,
  Presentation,
  ExternalLink,
  Newspaper,
  Image as ImageIcon,
  Layers,
  Clock,
  ShieldAlert,
  ChevronRight,
  Maximize2,
  Columns2,
} from 'lucide-react';

const QUICK_PRESETS = ['Musiri', 'Chennai', 'Kanchipuram', 'Coimbatore', 'Madurai'];

function decodeHtml(str) {
  if (!str) return '';
  if (typeof document !== 'undefined') {
    const el = document.createElement('textarea');
    el.innerHTML = str;
    return el.value.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return str.replace(/&nbsp;/g, ' ').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').trim();
}

export default function LiveMap() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const { userLocation } = useUserLocation();

  const initialQuery = searchParams.get('q') || userLocation?.name || 'Musiri';
  const [locationInput, setLocationInput] = useState(initialQuery);
  const [stateInput, setStateInput] = useState(
    searchParams.get('q') ? '' : (userLocation?.state || 'Tamil Nadu')
  );
  const [countryInput, setCountryInput] = useState(
    searchParams.get('q') ? 'India' : (userLocation?.country || 'India')
  );
  const [timeframe, setTimeframe] = useState('7d');
  const [activeTab, setActiveTab] = useState('events');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retrieved, setRetrieved] = useState(null);
  const [clearMapOnly, setClearMapOnly] = useState(false);
  const [clickedGeoFallback, setClickedGeoFallback] = useState(null);
  const [poiData, setPoiData] = useState([]);
  const [activeLayers, setActiveLayers] = useState({
    healthcare: true,
    education: true,
    government: true,
    transport: true,
    industry_utilities: false,
    environment: false,
  });
  const skipNextEffectRef = React.useRef(false);

  const loadMapPois = async (pLat, pLon) => {
    if (!Number.isFinite(Number(pLat)) || !Number.isFinite(Number(pLon))) return;
    const res = await api.getOverpassPois(Number(pLat), Number(pLon), 5000);
    if (res.success && Array.isArray(res.data?.pois)) {
      setPoiData(res.data.pois);
    }
  };

  const fetchLocationIntel = async (locName, st = stateInput, ctry = countryInput, tf = timeframe) => {
    if (!locName || !locName.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.retrieveLocation({
        location: locName.trim(),
        state: st.trim(),
        country: ctry.trim(),
        categories: ['trending', 'history', 'geography', 'infrastructure', 'tourism', 'economy'],
        include_recent_events: true,
        recent_events_timeframe: tf,
      });

      if (!res.success) {
        throw new Error(res.error || 'Failed to retrieve location telemetry.');
      }
      setRetrieved(res.data);
      if (res.data?.geo_baseline?.state) {
        setStateInput(res.data.geo_baseline.state);
      }
      if (res.data?.geo_baseline?.country) {
        setCountryInput(res.data.geo_baseline.country);
      }
      if (res.data?.geo_baseline?.lat && res.data?.geo_baseline?.lon) {
        loadMapPois(res.data.geo_baseline.lat, res.data.geo_baseline.lon);
      }
      toast({
        title: `Loaded ${locName.trim()}`,
        description: `${res.data.total_sources_consulted || 0} open data sources verified.`,
        variant: 'success',
      });
    } catch (err) {
      setError(err.message || 'Location retrieval unavailable.');
      toast({
        title: 'Retrieval Error',
        description: err.message || 'Could not reach backend retrieval service.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (skipNextEffectRef.current) {
      skipNextEffectRef.current = false;
      return;
    }
    const qParam = searchParams.get('q');
    if (qParam) {
      setLocationInput(qParam);
      setStateInput('');
      fetchLocationIntel(qParam, '', countryInput, timeframe);
    } else if (userLocation?.name) {
      setLocationInput(userLocation.name);
      setStateInput(userLocation.state || '');
      setCountryInput(userLocation.country || 'India');
      fetchLocationIntel(userLocation.name, userLocation.state || '', userLocation.country || 'India', timeframe);
    } else {
      fetchLocationIntel(initialQuery, stateInput, countryInput, timeframe);
    }
  }, [searchParams.get('q'), userLocation?.name]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!locationInput.trim()) return;
    setClickedGeoFallback(null);
    skipNextEffectRef.current = true;
    setSearchParams({ q: locationInput.trim() });
    fetchLocationIntel(locationInput, stateInput, countryInput, timeframe);
  };

  const geo = retrieved?.geo_baseline || clickedGeoFallback;
  const lat = geo?.lat ? Number(geo.lat) : 10.955;
  const lon = geo?.lon ? Number(geo.lon) : 78.442;
  const events = retrieved?.recent_events || [];
  const images = retrieved?.images || [];
  const sources = retrieved?.sources || [];
  const unavailable = retrieved?.unavailable_categories || [];
  const categoriesMap = retrieved?.categories || {};

  const filteredMapMarkers = React.useMemo(() => {
    return poiData
      .filter((p) => activeLayers[p.category])
      .slice(0, 45)
      .map((p) => ({
        lat: p.lat,
        lon: p.lon,
        category: p.category,
        title: p.name,
        subtitle: `${p.subtype} · OpenStreetMap`,
      }));
  }, [poiData, activeLayers]);

  return (
    <div className="p-4 sm:p-6 max-w-[1600px] mx-auto space-y-4">
      {/* Top Map Search & Filter Bar */}
      <SurfaceCard glass className="p-3.5 sm:p-4">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              placeholder="Location (e.g. Chennai, Musiri, Austin)..."
              aria-label="Target location"
              className="input-field pl-9"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="text"
              value={stateInput}
              onChange={(e) => setStateInput(e.target.value)}
              placeholder="State / Region"
              aria-label="State or Region"
              className="input-field"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="text"
              value={countryInput}
              onChange={(e) => setCountryInput(e.target.value)}
              placeholder="Country"
              aria-label="Country"
              className="input-field"
            />
          </div>

            <div className="md:col-span-2">
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value)}
              aria-label="News Timeframe"
              className="input-field text-xs"
            >
              <option value="48h">News: Last 48 Hours</option>
              <option value="7d">News: Last 7 Days</option>
              <option value="30d">News: Last 30 Days</option>
              <option value="6m">News: Last 6 Months</option>
            </select>
          </div>

          <div className="md:col-span-2 flex justify-end">
            <Button type="submit" loading={loading} className="w-full">
              <span>Inspect Area</span>
            </Button>
          </div>
        </form>

        {/* Quick Presets */}
        <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mr-1">PRESETS:</span>
            {QUICK_PRESETS.map((city) => (
              <button
                key={city}
                type="button"
                onClick={() => {
                  setLocationInput(city);
                  setStateInput('Tamil Nadu');
                  setCountryInput('India');
                  setSearchParams({ q: city });
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  locationInput.toLowerCase() === city.toLowerCase()
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-cyan-500'
                }`}
              >
                {city}
              </button>
            ))}
          </div>

          {geo?.type && (
            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <MapPin className="w-3.5 h-3.5 text-cyan-500" />
              <Badge variant="info">{geo.type}</Badge>
            </div>
          )}
          <button
            type="button"
            onClick={() => setClearMapOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
              clearMapOnly
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-600 dark:text-cyan-300'
                : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-cyan-500'
            }`}
          >
            {clearMapOnly ? <Columns2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{clearMapOnly ? 'Split Panel View' : 'Clear Map View'}</span>
          </button>
        </div>
      </SurfaceCard>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 flex items-center gap-3">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Split Map + Intelligence Context Panel */}
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
        <span className="font-mono font-bold text-slate-500 mr-1">GIS LAYERS ({filteredMapMarkers.length}):</span>
        {[
          { id: 'healthcare', label: 'Healthcare', dot: 'bg-rose-600' },
          { id: 'education', label: 'Schools/Colleges', dot: 'bg-blue-600' },
          { id: 'government', label: 'Gov & Safety', dot: 'bg-purple-600' },
          { id: 'transport', label: 'Transit', dot: 'bg-amber-500' },
          { id: 'industry_utilities', label: 'Industry/Utility', dot: 'bg-slate-600' },
          { id: 'environment', label: 'Water & Env', dot: 'bg-emerald-600' },
        ].map((layer) => {
          const on = Boolean(activeLayers[layer.id]);
          return (
            <button
              key={layer.id}
              type="button"
              onClick={() => setActiveLayers((prev) => ({ ...prev, [layer.id]: !prev[layer.id] }))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold border transition-colors ${
                on
                  ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-500/40 text-blue-800 dark:text-cyan-300'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${on ? layer.dot : 'bg-slate-400'}`} />
              <span>{layer.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Map Canvas */}
        <div className={`${clearMapOnly ? 'xl:col-span-12' : 'xl:col-span-7'} space-y-3`}>
          <LocationMap
            lat={lat}
            lon={lon}
            zoom={geo ? 15.6 : 15.5}
            locationLabel={retrieved?.location_query?.location || locationInput}
            displayName={geo?.display_name || 'Click anywhere on the map to highlight a place'}
            geojson={geo?.geojson || null}
            markers={filteredMapMarkers}
            onInspectPlace={(place) => {
              const pName = place.place_name || locationInput;
              setClickedGeoFallback({
                lat: place.lat,
                lon: place.lon,
                display_name: place.display_name,
                geojson: place.geojson || null,
                type: place.type || 'place',
              });
              setLocationInput(pName);
              setStateInput(place.state || '');
              setCountryInput(place.country || countryInput);
              skipNextEffectRef.current = true;
              setSearchParams({ q: pName });
              fetchLocationIntel(pName, place.state || '', place.country || countryInput, timeframe);
            }}
            className={clearMapOnly ? 'h-[520px] sm:h-[660px] xl:h-[720px]' : 'h-[440px] sm:h-[560px] xl:h-[640px]'}
            showControls={true}
          />

          {/* Action Strip directly under map */}
          <SurfaceCard className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {geo?.display_name || `${locationInput}${stateInput ? `, ${stateInput}` : ''}`}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Launch full AI synthesis or PowerPoint generation for this retrieved area.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate(`/intelligence?q=${encodeURIComponent(locationInput)}`)}
              >
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>2.0 Intelligence Hub</span>
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => navigate(`/complaint?location=${encodeURIComponent(locationInput)}&lat=${lat}&lon=${lon}`)}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Report Emergency</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate(`/social-presentation?location=${encodeURIComponent(locationInput)}&state=${encodeURIComponent(stateInput)}`)}
              >
                <Presentation className="w-3.5 h-3.5 text-amber-500" />
                <span>Create PPTX</span>
              </Button>
              <Button
                size="sm"
                onClick={() => navigate(`/generate?location=${encodeURIComponent(locationInput)}&state=${encodeURIComponent(stateInput)}`)}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate Report</span>
              </Button>
            </div>
          </SurfaceCard>

          <LiveWeatherStrip
            compact
            lat={lat}
            lon={lon}
            locationName={retrieved?.location_query?.location || locationInput}
            onReportHazard={() =>
              navigate(`/complaint?location=${encodeURIComponent(locationInput)}&lat=${lat}&lon=${lon}`)
            }
          />

          <SafetyPulseCard
            lat={lat}
            lon={lon}
            locationLabel={retrieved?.location_query?.location || locationInput}
            pois={poiData}
            onEscalate={() =>
              navigate(`/complaint?location=${encodeURIComponent(locationInput)}&lat=${lat}&lon=${lon}`)
            }
          />
        </div>

        {/* Right Contextual Intelligence Panel */}
        {!clearMapOnly && (
        <SurfaceCard className="xl:col-span-5 p-5 space-y-4 xl:h-[716px] flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-widest text-cyan-600 dark:text-cyan-400 font-semibold">
                Retrieved Field Context
              </p>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {retrieved?.location_query?.location || locationInput}
              </h3>
            </div>
            <Badge variant={retrieved ? 'success' : 'neutral'} dot>
              {loading ? 'Syncing...' : retrieved ? `${sources.length} Sources` : 'Idle'}
            </Badge>
          </div>

          {/* Panel Tabs */}
          <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-900/80 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            {[
              { id: 'events', label: `News (${events.length})`, icon: Newspaper },
              { id: 'categories', label: 'Records', icon: Layers },
              { id: 'media', label: `Media (${images.length})`, icon: ImageIcon },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`min-w-0 flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-cyan-600 dark:text-cyan-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto custom-scrollbar pr-1 space-y-3">
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : !retrieved ? (
              <EmptyState
                icon={Globe}
                title="Search a location to inspect live data"
                description="TerraCiviq AI queries OpenStreetMap Nominatim, Wikipedia, and recent local news RSS in real time."
              />
            ) : activeTab === 'events' ? (
              events.length === 0 ? (
                <EmptyState
                  icon={Newspaper}
                  title="No recent news items matched"
                  description={`No verified news updates were found for ${locationInput} in the ${timeframe} window.`}
                />
              ) : (
                <div className="space-y-2.5">
                  {events.map((ev, i) => (
                    <a
                      key={i}
                      href={ev.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-cyan-500/40 transition-all group"
                    >
                      {ev.image_url && (
                        <ResilientImage
                          src={ev.image_url}
                          alt={decodeHtml(ev.title)}
                          className="w-20 h-16 rounded-lg object-cover shrink-0 bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          <span className="text-cyan-600 dark:text-cyan-400 font-semibold truncate">{ev.publisher}</span>
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <Clock className="w-3 h-3" />
                            {ev.pub_date}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-cyan-500 transition-colors leading-snug line-clamp-2">
                          {decodeHtml(ev.title)}
                        </p>
                        {ev.snippet && decodeHtml(ev.snippet) !== decodeHtml(ev.title) && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {decodeHtml(ev.snippet)}
                          </p>
                        )}
                      </div>
                    </a>
                  ))}
                </div>
              )
            ) : activeTab === 'categories' ? (
              <div className="space-y-3">
                {categoriesMap.crime_and_drug_stats && (
                  <div className="p-3.5 rounded-xl bg-rose-500/8 border border-rose-500/25 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Safety & Incident Records</span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {categoriesMap.crime_and_drug_stats}
                    </p>
                  </div>
                )}

                {Object.entries(categoriesMap)
                  .filter(([k]) => !['recent_events', 'crime_and_drug_stats'].includes(k))
                  .map(([key, val]) => (
                    <div
                      key={key}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400 font-bold">
                          {key.replace(/_/g, ' ')}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                      <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-4">
                        {val}
                      </p>
                    </div>
                  ))}

                {unavailable.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-700 dark:text-amber-300">
                    <strong>Unavailable Categories:</strong> {unavailable.join(', ')} (not fabricated).
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {images.length === 0 ? (
                  <EmptyState
                    icon={ImageIcon}
                    title="No Wikimedia Commons photos found"
                    description="Try a nearby district headquarters or major city name."
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {images.map((img, i) => (
                      <a
                        key={i}
                        href={img.url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 group"
                      >
                        <div className="h-28 overflow-hidden">
                          <ResilientImage
                            src={img.thumbnail || img.url}
                            fallbackSrc={img.url}
                            alt={img.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            fallback={
                              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-1">
                                <ImageIcon className="w-5 h-5 opacity-70" />
                                <span className="text-[10px]">Image unavailable</span>
                              </div>
                            }
                          />
                        </div>
                        <div className="p-2.5">
                          <p className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">{img.title}</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{img.source}</p>
                        </div>
                      </a>
                    ))}
                  </div>
                )}

                {sources.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Verified Citation Links</p>
                    {sources.slice(0, 8).map((s, idx) => (
                      <a
                        key={idx}
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between p-2 rounded-lg bg-slate-100/70 dark:bg-slate-900/60 text-[11px] text-slate-700 dark:text-slate-300 hover:text-cyan-500"
                      >
                        <span className="truncate">{s.source_name}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 ml-2" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </SurfaceCard>
        )}
      </div>

      {/* Vikatan-Style Photo & Trending Regional News Grid */}
      {!loading && events.length > 0 && (
        <NewsFeedSection
          events={events}
          location={retrieved?.location_query?.location || locationInput}
          requestedTimeframe={timeframe}
          scopeNote={retrieved?.news_scope_note || ''}
        />
      )}
    </div>
  );
}
