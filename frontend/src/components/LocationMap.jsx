import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Layers,
  Plus,
  Minus,
  LocateFixed,
  Navigation,
  Maximize2,
  Minimize2,
  MapPin,
  Sparkles,
  X,
  Loader2,
  Sun,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/api';

const TILE_LAYERS = {
  dark: {
    label: 'Midnight Vector',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    darkFilter: true,
  },
  light: {
    label: 'Clear Street View',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    darkFilter: false,
  },
  satellite: {
    label: 'Satellite Imagery',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri, Maxar, Earthstar Geographics',
    darkFilter: false,
  },
};

const EMPTY_MARKERS = [];

export default function LocationMap({
  lat = 10.955,
  lon = 78.442,
  zoom = 12,
  locationLabel = 'Musiri, Tamil Nadu',
  displayName = '',
  geojson = null,
  className = 'h-72',
  interactive = true,
  clickable = true,
  markers = EMPTY_MARKERS,
  onMarkerClick,
  onPlaceClick,
  onInspectPlace,
  showControls = true,
}) {
  const { theme } = useTheme();
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const highlightLayerRef = useRef(null);
  const clickSeqRef = useRef(0);

  const [layerMode, setLayerMode] = useState(theme === 'dark' ? 'dark' : 'light');
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resolvingClick, setResolvingClick] = useState(false);
  const [highlightedPlace, setHighlightedPlace] = useState(null);

  // Sync default tile mode with theme changes unless user selected satellite or explicit clear light
  useEffect(() => {
    setLayerMode((prev) => (prev === 'satellite' ? 'satellite' : theme === 'dark' ? 'dark' : 'light'));
  }, [theme]);

  // Escape exits fullscreen clear view
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Invalidate Leaflet layout when switching fullscreen / clear view
  useEffect(() => {
    const timer = setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 180);
    return () => clearTimeout(timer);
  }, [isFullscreen]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [Number(lat) || 10.955, Number(lon) || 78.442],
      zoom,
      zoomControl: false,
      scrollWheelZoom: interactive,
      dragging: interactive,
      doubleClickZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
    });

    const initialLayer = TILE_LAYERS[layerMode] || TILE_LAYERS.dark;
    tileLayerRef.current = L.tileLayer(initialLayer.url, {
      attribution: initialLayer.attribution,
      maxZoom: 19,
    }).addTo(map);

    highlightLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      highlightLayerRef.current = null;
    };
  }, []);

  // Update tile layer when layerMode changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = TILE_LAYERS[layerMode] || TILE_LAYERS.dark;
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 19,
    }).addTo(map);
  }, [layerMode]);

  // Helper to render highlighted boundary polygon or focus halo
  const drawHighlightOnLayer = (layerGroup, targetLat, targetLon, targetGeojson, label, subLabel) => {
    if (!layerGroup) return;
    layerGroup.clearLayers();

    let hasPolygon = false;
    if (targetGeojson && (targetGeojson.type === 'Polygon' || targetGeojson.type === 'MultiPolygon')) {
      try {
        const polyLayer = L.geoJSON(targetGeojson, {
          style: {
            color: '#22d3ee',
            weight: 3,
            opacity: 0.95,
            fillColor: '#06b6d4',
            fillOpacity: 0.2,
          },
        }).addTo(layerGroup);
        hasPolygon = true;
        if (mapRef.current && polyLayer.getBounds().isValid()) {
          mapRef.current.flyToBounds(polyLayer.getBounds(), {
            padding: [42, 42],
            maxZoom: 14,
            duration: 0.65,
          });
        }
      } catch {
        hasPolygon = false;
      }
    }

    if (!hasPolygon && Number.isFinite(Number(targetLat)) && Number.isFinite(Number(targetLon))) {
      L.circle([Number(targetLat), Number(targetLon)], {
        radius: 1500,
        color: '#22d3ee',
        weight: 2.5,
        opacity: 0.9,
        fillColor: '#06b6d4',
        fillOpacity: 0.18,
      }).addTo(layerGroup);

      L.circle([Number(targetLat), Number(targetLon)], {
        radius: 500,
        color: '#38bdf8',
        weight: 1.5,
        dashArray: '4 4',
        fillColor: '#22d3ee',
        fillOpacity: 0.14,
      }).addTo(layerGroup);
    }

    if (Number.isFinite(Number(targetLat)) && Number.isFinite(Number(targetLon))) {
      const pinIcon = L.divIcon({
        className: 'zenithian-highlight-pin',
        html: `<div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
          <span style="position:absolute;inset:-8px;border-radius:9999px;background:rgba(34,211,238,0.32);border:1.5px solid rgba(34,211,238,0.85);"></span>
          <span style="width:12px;height:12px;border-radius:9999px;background:#06b6d4;border:2.5px solid #ffffff;box-shadow:0 0 16px rgba(6,182,212,0.95);"></span>
        </div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });

      const marker = L.marker([Number(targetLat), Number(targetLon)], { icon: pinIcon }).addTo(layerGroup);
      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.45;min-width:170px;">
          <div style="font-weight:700;color:#22d3ee;margin-bottom:2px;">${label}</div>
          ${subLabel ? `<div style="font-size:11px;opacity:0.85;margin-bottom:4px;">${subLabel}</div>` : ''}
          <div style="font-family:'JetBrains Mono',monospace;font-size:10px;opacity:0.75;">
            ${Number(targetLat).toFixed(4)}, ${Number(targetLon).toFixed(4)}
          </div>
        </div>`
      );
      marker.openPopup();
    }
  };

  // Handle map clicks -> instant highlight + reverse geocode place & boundary
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !clickable) return;

    const handleMapClick = async (e) => {
      const clickedLat = e.latlng.lat;
      const clickedLon = e.latlng.lng;
      const seq = ++clickSeqRef.current;

      setResolvingClick(true);
      const tempPlace = {
        place_name: 'Highlighting place...',
        display_name: `${clickedLat.toFixed(4)}, ${clickedLon.toFixed(4)}`,
        lat: clickedLat,
        lon: clickedLon,
        state: '',
        country: '',
        geojson: null,
      };
      setHighlightedPlace(tempPlace);
      drawHighlightOnLayer(
        highlightLayerRef.current,
        clickedLat,
        clickedLon,
        null,
        'Selected Location',
        `${clickedLat.toFixed(4)}, ${clickedLon.toFixed(4)}`
      );

      map.flyTo([clickedLat, clickedLon], Math.max(map.getZoom(), 13), { duration: 0.5 });

      const res = await api.reverseGeocode(clickedLat, clickedLon);
      if (seq !== clickSeqRef.current) return;
      setResolvingClick(false);

      if (res.success && res.data) {
        const place = {
          ...res.data,
          lat: Number(res.data.lat || clickedLat),
          lon: Number(res.data.lon || clickedLon),
        };
        setHighlightedPlace(place);
        drawHighlightOnLayer(
          highlightLayerRef.current,
          place.lat,
          place.lon,
          place.geojson,
          place.place_name || 'Selected Place',
          place.display_name || ''
        );
        if (onPlaceClick) {
          onPlaceClick(place);
        }
      }
    };

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
    };
  }, [clickable, onPlaceClick]);

  // Update baseline searched place when search props genuinely change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const numLat = Number(lat);
    const numLon = Number(lon);
    if (!Number.isFinite(numLat) || !Number.isFinite(numLon)) return;

    setHighlightedPlace(null);
    drawHighlightOnLayer(
      highlightLayerRef.current,
      numLat,
      numLon,
      geojson,
      locationLabel,
      displayName
    );

    if (!geojson || (geojson.type !== 'Polygon' && geojson.type !== 'MultiPolygon')) {
      map.flyTo([numLat, numLon], zoom, { duration: 0.65 });
    }
  }, [lat, lon, zoom, locationLabel, displayName, geojson]);

  // Update secondary markers independently without wiping clicked place highlights
  useEffect(() => {
    const layerGroup = markersLayerRef.current;
    if (!layerGroup) return;
    layerGroup.clearLayers();

    markers.forEach((m) => {
      if (!Number.isFinite(Number(m.lat)) || !Number.isFinite(Number(m.lon))) return;
      const colorMap = {
        critical: '#f43f5e',
        warning: '#f59e0b',
        safe: '#10b981',
        info: '#3b82f6',
      };
      const dotColor = colorMap[m.severity] || '#3b82f6';
      const subPin = L.divIcon({
        className: 'zenithian-sub-pin',
        html: `<span style="display:block;width:10px;height:10px;border-radius:9999px;background:${dotColor};border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.45);"></span>`,
        iconSize: [10, 10],
        iconAnchor: [5, 5],
      });
      const subMarker = L.marker([Number(m.lat), Number(m.lon)], { icon: subPin }).addTo(layerGroup);
      if (m.title) {
        subMarker.bindPopup(
          `<div style="font-size:12px;line-height:1.4;">
            <div style="font-weight:700;">${m.title}</div>
            ${m.subtitle ? `<div style="font-size:11px;opacity:0.75;margin-top:2px;">${m.subtitle}</div>` : ''}
          </div>`
        );
      }
      if (onMarkerClick) {
        subMarker.on('click', () => onMarkerClick(m));
      }
    });
  }, [markers, onMarkerClick]);

  const handleRecenter = () => {
    const targetLat = highlightedPlace?.lat ?? Number(lat);
    const targetLon = highlightedPlace?.lon ?? Number(lon);
    if (mapRef.current && Number.isFinite(targetLat) && Number.isFinite(targetLon)) {
      mapRef.current.flyTo([targetLat, targetLon], zoom, { duration: 0.5 });
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation || !mapRef.current) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        mapRef.current?.flyTo([pos.coords.latitude, pos.coords.longitude], 13, { duration: 0.7 });
      },
      () => {}
    );
  };

  const clearHighlight = () => {
    setHighlightedPlace(null);
    drawHighlightOnLayer(
      highlightLayerRef.current,
      Number(lat),
      Number(lon),
      geojson,
      locationLabel,
      displayName
    );
    mapRef.current?.flyTo([Number(lat), Number(lon)], zoom, { duration: 0.5 });
  };

  const activeCfg = TILE_LAYERS[layerMode] || TILE_LAYERS.dark;
  const activeTitle = highlightedPlace?.place_name || locationLabel;
  const activeLat = highlightedPlace?.lat ?? Number(lat);
  const activeLon = highlightedPlace?.lon ?? Number(lon);

  return (
    <div
      className={`${
        isFullscreen
          ? 'fixed inset-3 sm:inset-5 z-[85] shadow-2xl'
          : `relative w-full ${className}`
      } overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700/80 transition-all duration-200 ${
        activeCfg.darkFilter ? 'leaflet-dark-tiles' : ''
      }`}
    >
      <div
        ref={containerRef}
        className="w-full h-full z-0"
        aria-label={`Interactive map centered on ${activeTitle}`}
      />

      {/* Top-Left Live Place & Coordinate Badge */}
      <div className="absolute top-3 left-3 z-[400] flex flex-wrap items-center gap-2 max-w-[calc(100%-5rem)]">
        <div className="glass-elevated rounded-xl px-3 py-1.5 flex items-center gap-2">
          {resolvingClick ? (
            <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
          ) : (
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shrink-0" />
          )}
          <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate max-w-[180px]">
            {activeTitle}
          </span>
          <span className="hidden sm:inline text-[10px] font-mono text-cyan-600 dark:text-cyan-300">
            {Number(activeLat).toFixed(3)}, {Number(activeLon).toFixed(3)}
          </span>
        </div>

        {clickable && !highlightedPlace && (
          <div className="hidden md:flex glass-elevated rounded-xl px-2.5 py-1.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 pointer-events-none">
            Click anywhere on map to highlight a place
          </div>
        )}
      </div>

      {/* Top-Right Clear View & Map Controls */}
      {showControls && (
        <div className="absolute top-3 right-3 z-[400] flex flex-col gap-1.5">
          {/* Quick Toggle to Clear Street View */}
          <button
            type="button"
            onClick={() => setLayerMode((m) => (m === 'light' ? (theme === 'dark' ? 'dark' : 'satellite') : 'light'))}
            title={layerMode === 'light' ? 'Switch back to Midnight Vector' : 'Switch to Clear Street View'}
            aria-label="Toggle Clear Street View"
            className={`glass-elevated p-2 rounded-xl transition-colors ${
              layerMode === 'light'
                ? 'text-amber-500 border-amber-500/40'
                : 'text-slate-700 dark:text-slate-200 hover:text-cyan-500'
            }`}
          >
            <Sun className="w-4 h-4" />
          </button>

          {/* Fullscreen Clear Map View Toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            title={isFullscreen ? 'Exit Clear Map View' : 'Expand Clear Map View'}
            aria-label={isFullscreen ? 'Exit fullscreen map view' : 'Expand fullscreen map view'}
            className={`glass-elevated p-2 rounded-xl transition-colors ${
              isFullscreen
                ? 'text-cyan-400 border-cyan-500/40'
                : 'text-slate-700 dark:text-slate-200 hover:text-cyan-500'
            }`}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Layers Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setLayerMenuOpen((o) => !o)}
              title="Switch Map Layer"
              aria-label="Switch Map Layer"
              className="glass-elevated p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:text-cyan-500 transition-colors"
            >
              <Layers className="w-4 h-4" />
            </button>
            {layerMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-44 glass-elevated rounded-xl p-1.5 space-y-0.5">
                {Object.entries(TILE_LAYERS).map(([key, cfg]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setLayerMode(key);
                      setLayerMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      layerMode === key
                        ? 'bg-cyan-500/15 text-cyan-500'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/5'
                    }`}
                  >
                    {cfg.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="glass-elevated rounded-xl flex flex-col overflow-hidden">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              title="Zoom in"
              aria-label="Zoom in"
              className="p-2 text-slate-700 dark:text-slate-200 hover:text-cyan-500 transition-colors border-b border-slate-200/50 dark:border-slate-700/60"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              title="Zoom out"
              aria-label="Zoom out"
              className="p-2 text-slate-700 dark:text-slate-200 hover:text-cyan-500 transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleRecenter}
            title="Recenter on highlighted place"
            aria-label="Recenter on highlighted place"
            className="glass-elevated p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:text-cyan-500 transition-colors"
          >
            <Navigation className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleUseMyLocation}
            title="Center on my GPS location"
            aria-label="Center on my GPS location"
            className="glass-elevated p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:text-cyan-500 transition-colors"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bottom-Left Highlighted Place Card when user clicks a spot on the map */}
      {highlightedPlace && (
        <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-sm z-[400] glass-elevated rounded-2xl p-3.5 border border-cyan-500/40 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-cyan-500/15 text-cyan-500 flex items-center justify-center shrink-0 mt-0.5">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400 font-bold">
                  Highlighted Place
                </p>
                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                  {highlightedPlace.place_name}
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-snug mt-0.5">
                  {highlightedPlace.display_name}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearHighlight}
              aria-label="Clear highlighted place"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800">
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              {Number(highlightedPlace.lat).toFixed(4)}, {Number(highlightedPlace.lon).toFixed(4)}
            </span>
            {onInspectPlace && highlightedPlace.place_name !== 'Highlighting place...' && (
              <button
                type="button"
                onClick={() => onInspectPlace(highlightedPlace)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-[11px] transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                <span>Inspect Place Data</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
