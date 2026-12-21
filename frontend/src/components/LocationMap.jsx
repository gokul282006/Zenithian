import React, { useEffect, useRef, useState } from 'react';
import { Map as MLMap, Marker as MLMarker, Popup as MLPopup, setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(maplibreWorkerUrl);
import {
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
  RotateCw,
  Box,
  Satellite,
  Map as MapIcon,
  Compass,
  ExternalLink,
} from 'lucide-react';
import { api } from '../services/api';

const EMPTY_MARKERS = [];
const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

const BASE_LAND_LAYERS = [
  'background',
  'natural_earth',
  'park',
  'park_outline',
  'landuse_residential',
  'landcover_wood',
  'landcover_grass',
  'landcover_ice',
  'landcover_wetland',
  'landuse_pitch',
  'landuse_track',
  'landuse_cemetery',
  'landuse_hospital',
  'landuse_school',
  'landcover_sand',
  'aeroway_fill',
  'aeroway_runway',
  'aeroway_taxiway',
];

function createCirclePolygon(lon, lat, radiusMeters = 320, steps = 48) {
  const coords = [];
  const earthRadius = 6378137;
  const latRad = (lat * Math.PI) / 180;
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    const dx = radiusMeters * Math.cos(angle);
    const dy = radiusMeters * Math.sin(angle);
    const dLat = (dy / earthRadius) * (180 / Math.PI);
    const dLon = (dx / (earthRadius * Math.cos(latRad))) * (180 / Math.PI);
    coords.push([lon + dLon, lat + dLat]);
  }
  return {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [coords],
    },
    properties: {},
  };
}

export default function LocationMap({
  lat = 11.0488,
  lon = 78.5282,
  zoom = 15.6,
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
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const styleLoadedRef = useRef(false);
  const primaryMarkerRef = useRef(null);
  const subMarkersRef = useRef([]);
  const clickSeqRef = useRef(0);
  const orbitRafRef = useRef(null);

  const [viewMode, setViewMode] = useState('3d-buildings'); // '3d-buildings' | '3d-satellite' | '2d-street'
  const [pitch, setPitch] = useState(58);
  const [bearing, setBearing] = useState(342);
  const [isOrbiting, setIsOrbiting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resolvingClick, setResolvingClick] = useState(false);
  const [highlightedPlace, setHighlightedPlace] = useState(null);
  const [webglError, setWebglError] = useState('');

  // Keep latest callbacks in refs to avoid rebuilding map listeners
  const onPlaceClickRef = useRef(onPlaceClick);
  onPlaceClickRef.current = onPlaceClick;
  const clickableRef = useRef(clickable);
  clickableRef.current = clickable;

  // Escape exits fullscreen Clear View
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Resize WebGL canvas when fullscreen or layout toggles
  useEffect(() => {
    const timer = setTimeout(() => {
      mapRef.current?.resize();
    }, 180);
    return () => clearTimeout(timer);
  }, [isFullscreen, className]);

  // Helper: apply 3D Buildings / Satellite / 2D Street visual mode
  const applyVisualMode = (map, mode) => {
    if (!map || !styleLoadedRef.current) return;

    const showSat = mode === '3d-satellite';
    const is2D = mode === '2d-street';

    if (map.getLayer('esri-satellite-layer')) {
      map.setLayoutProperty('esri-satellite-layer', 'visibility', showSat ? 'visible' : 'none');
    }

    BASE_LAND_LAYERS.forEach((layerId) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', showSat ? 'none' : 'visible');
      }
    });

    if (map.getLayer('water')) {
      map.setPaintProperty('water', 'fill-opacity', showSat ? 0.1 : 1);
    }

    // Prevent over-zooming too far past universal satellite tile coverage
    map.setMaxZoom(showSat ? 18.5 : 21);

    // Enable real 3D elevation terrain in 3D modes (without heavy hillshade pass for higher FPS)
    try {
      if (is2D) {
        map.setTerrain(null);
      } else if (map.getSource('zenithian-terrain')) {
        map.setTerrain({
          source: 'zenithian-terrain',
          exaggeration: showSat ? 1.2 : 1.1,
        });
      }
    } catch {
      // ignore if terrain unsupported
    }

    // Atmospheric sky with minimal ground fog so zoomed-in satellite stays sharp
    try {
      if (is2D) {
        map.setSky(undefined);
      } else {
        map.setSky({
          'sky-color': showSat ? '#0ea5e9' : '#bae6fd',
          'sky-horizon-blend': 0.5,
          'horizon-color': showSat ? '#e0f2fe' : '#f1f5f9',
          'horizon-fog-blend': 0.35,
          'fog-color': showSat ? '#dbeafe' : '#f8fafc',
          'fog-ground-blend': 0.1,
          'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 10, 0.7, 16, 0.25],
        });
      }
    } catch {
      // ignore if sky unsupported
    }

    // Directional sunlight for crisp 3D building face shading
    try {
      map.setLight({
        anchor: showSat ? 'map' : 'viewport',
        color: showSat ? '#fff8ed' : '#ffffff',
        intensity: showSat ? 0.75 : 0.55,
        position: showSat ? [1.35, 135, 32] : [1.2, 210, 35],
      });
    } catch {
      // ignore if unsupported
    }

    if (map.getLayer('building-3d')) {
      map.setLayoutProperty('building-3d', 'visibility', is2D ? 'none' : 'visible');
      map.setPaintProperty('building-3d', 'fill-extrusion-height', [
        'coalesce',
        ['get', 'render_height'],
        10,
      ]);
      map.setPaintProperty('building-3d', 'fill-extrusion-base', [
        'coalesce',
        ['get', 'render_min_height'],
        0,
      ]);
      map.setPaintProperty('building-3d', 'fill-extrusion-vertical-gradient', true);
      map.setPaintProperty(
        'building-3d',
        'fill-extrusion-opacity',
        showSat ? 0.72 : 0.92
      );
      map.setPaintProperty(
        'building-3d',
        'fill-extrusion-color',
        showSat
          ? [
              'interpolate',
              ['linear'],
              ['coalesce', ['get', 'render_height'], 10],
              0,
              '#e2e8f0',
              12,
              '#cbd5e1',
              28,
              '#94a3b8',
              75,
              '#64748b',
            ]
          : [
              'interpolate',
              ['linear'],
              ['coalesce', ['get', 'render_height'], 10],
              0,
              '#e2e8f0',
              12,
              '#cbd5e1',
              28,
              '#93c5fd',
              75,
              '#60a5fa',
            ]
      );
    }

    if (map.getLayer('building')) {
      map.setPaintProperty('building', 'fill-opacity', showSat ? 0 : 0.65);
    }
  };

  // Helper: update glowing cyan highlight polygon + 3D building extrusion highlight
  const setHighlightGeometry = (map, targetLon, targetLat, targetGeojson, titleText, subText) => {
    if (!map) return;

    const areaFeatures = [];
    const buildingFeatures = [];

    if (
      targetGeojson &&
      (targetGeojson.type === 'Polygon' || targetGeojson.type === 'MultiPolygon')
    ) {
      areaFeatures.push({
        type: 'Feature',
        geometry: targetGeojson,
        properties: {},
      });
    } else if (Number.isFinite(targetLat) && Number.isFinite(targetLon)) {
      areaFeatures.push(createCirclePolygon(targetLon, targetLat, 240));
    }

    if (
      targetGeojson?.isBuilding &&
      (targetGeojson.type === 'Polygon' || targetGeojson.type === 'MultiPolygon')
    ) {
      buildingFeatures.push({
        type: 'Feature',
        geometry: targetGeojson,
        properties: { height: targetGeojson.height || 16 },
      });
    }

    if (styleLoadedRef.current) {
      const areaSrc = map.getSource('zenithian-highlight-area');
      if (areaSrc) {
        areaSrc.setData({ type: 'FeatureCollection', features: areaFeatures });
      }
      const bldSrc = map.getSource('zenithian-highlight-building');
      if (bldSrc) {
        bldSrc.setData({ type: 'FeatureCollection', features: buildingFeatures });
      }
    }

    if (primaryMarkerRef.current) {
      primaryMarkerRef.current.remove();
      primaryMarkerRef.current = null;
    }

    if (Number.isFinite(targetLat) && Number.isFinite(targetLon)) {
      const el = document.createElement('div');
      el.className = 'zenithian-3d-pin';
      el.innerHTML = `<div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;cursor:pointer;">
        <span style="position:absolute;inset:-8px;border-radius:9999px;background:rgba(6,182,212,0.28);border:2px solid rgba(34,211,238,0.85);"></span>
        <span style="width:12px;height:12px;border-radius:9999px;background:#06b6d4;border:2.5px solid #ffffff;box-shadow:0 0 14px rgba(6,182,212,0.95);"></span>
      </div>`;

      const popup = new MLPopup({ offset: 18, closeButton: true }).setHTML(
        `<div style="font-size:12px;line-height:1.45;min-width:170px;">
          <div style="font-weight:700;color:#0284c7;margin-bottom:2px;">${titleText}</div>
          ${subText ? `<div style="font-size:11px;opacity:0.85;">${subText}</div>` : ''}
        </div>`
      );

      primaryMarkerRef.current = new MLMarker({ element: el })
        .setLngLat([targetLon, targetLat])
        .setPopup(popup)
        .addTo(map);
    }
  };

  // Initialize MapLibre 3D instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let map;
    try {
      map = new MLMap({
        container: containerRef.current,
        style: OPENFREEMAP_STYLE,
        center: [Number(lon) || 78.5282, Number(lat) || 11.0488],
        zoom: zoom || 15.6,
        pitch: 58,
        bearing: -18,
        maxPitch: 80,
        antialias: true,
        pixelRatio: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
        fadeDuration: 0,
        maxTileCacheSize: 512,
        refreshExpiredTiles: false,
        attributionControl: false,
        interactive,
      });
    } catch (err) {
      setWebglError('3D WebGL view unavailable in this browser environment.');
      return;
    }

    map.on('load', () => {
      styleLoadedRef.current = true;

      try {
        map.setLight({
          anchor: 'viewport',
          color: '#ffffff',
          intensity: 0.55,
          position: [1.2, 210, 35],
        });
      } catch {
        // ignore if unsupported
      }

      // Add 3D elevation DEM source for true terrain relief
      if (!map.getSource('zenithian-terrain')) {
        map.addSource('zenithian-terrain', {
          type: 'raster-dem',
          tiles: [
            'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
          ],
          encoding: 'terrarium',
          tileSize: 256,
          maxzoom: 15,
          attribution: 'Mapzen Terrarium DEM',
        });
      }

      // Add high-resolution Esri World Imagery satellite source underneath labels & 3D buildings
      if (!map.getSource('esri-satellite')) {
        map.addSource('esri-satellite', {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 17,
          attribution: 'Esri, Maxar, Earthstar Geographics',
        });

        const firstRoadOrLabel =
          map.getLayer('tunnel_motorway_link_casing')?.id ||
          map.getLayer('building')?.id ||
          undefined;

        map.addLayer(
          {
            id: 'esri-satellite-layer',
            type: 'raster',
            source: 'esri-satellite',
            layout: { visibility: 'none' },
            paint: {
              'raster-opacity': 1,
              'raster-contrast': 0.12,
              'raster-saturation': 0.15,
              'raster-brightness-min': 0.02,
              'raster-fade-duration': 0,
            },
          },
          firstRoadOrLabel
        );
      }

      // Highlight Area GeoJSON Source & Layers
      map.addSource('zenithian-highlight-area', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'zenithian-highlight-fill',
        type: 'fill',
        source: 'zenithian-highlight-area',
        paint: {
          'fill-color': '#06b6d4',
          'fill-opacity': 0.16,
        },
      });
      map.addLayer({
        id: 'zenithian-highlight-outline',
        type: 'line',
        source: 'zenithian-highlight-area',
        paint: {
          'line-color': '#22d3ee',
          'line-width': 2.5,
          'line-opacity': 0.95,
        },
      });

      // Highlighted 3D Building Extrusion Layer
      map.addSource('zenithian-highlight-building', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'zenithian-highlight-building-3d',
        type: 'fill-extrusion',
        source: 'zenithian-highlight-building',
        paint: {
          'fill-extrusion-color': '#06b6d4',
          'fill-extrusion-height': ['coalesce', ['get', 'height'], 16],
          'fill-extrusion-opacity': 0.85,
        },
      });

      applyVisualMode(map, viewMode);
      setHighlightGeometry(
        map,
        Number(lon) || 78.5282,
        Number(lat) || 11.0488,
        geojson,
        locationLabel,
        displayName
      );
    });

    // Keep React compass & tilt indicators synced with user drag/rotate
    map.on('rotate', () => {
      setBearing(Math.round(((map.getBearing() % 360) + 360) % 360));
    });
    map.on('pitch', () => {
      setPitch(Math.round(map.getPitch()));
    });
    map.on('dragstart', () => {
      setIsOrbiting(false);
    });

    // Click anywhere on 3D map -> detect clicked house/building OR reverse-geocode place
    map.on('click', async (e) => {
      if (!clickableRef.current) return;
      const clickedLat = e.lngLat.lat;
      const clickedLon = e.lngLat.lng;
      const seq = ++clickSeqRef.current;

      // Detect if user clicked directly on a 3D house / building footprint
      let clickedBuildingGeo = null;
      const queryLayers = ['building-3d', 'building'].filter((id) => map.getLayer(id));
      if (queryLayers.length > 0) {
        const feats = map.queryRenderedFeatures(e.point, { layers: queryLayers });
        if (feats && feats.length > 0 && feats[0].geometry) {
          const props = feats[0].properties || {};
          clickedBuildingGeo = {
            ...feats[0].geometry,
            isBuilding: true,
            height: Number(props.render_height || props.height || 16),
          };
        }
      }

      setResolvingClick(true);
      const tempPlace = {
        place_name: clickedBuildingGeo ? 'Building / Structure Selected' : 'Highlighting place...',
        display_name: 'Resolving selected location...',
        lat: clickedLat,
        lon: clickedLon,
        state: '',
        country: '',
        isBuilding: Boolean(clickedBuildingGeo),
        geojson: clickedBuildingGeo,
      };
      setHighlightedPlace(tempPlace);
      setHighlightGeometry(
        map,
        clickedLon,
        clickedLat,
        clickedBuildingGeo,
        tempPlace.place_name,
        tempPlace.display_name
      );

      map.flyTo({
        center: [clickedLon, clickedLat],
        zoom: Math.max(map.getZoom(), clickedBuildingGeo ? 17.5 : 15.8),
        pitch: Math.max(map.getPitch(), 55),
        duration: 550,
      });

      const res = await api.reverseGeocode(clickedLat, clickedLon);
      if (seq !== clickSeqRef.current) return;
      setResolvingClick(false);

      if (res.success && res.data) {
        const resolvedGeo = clickedBuildingGeo || res.data.geojson || null;
        const place = {
          ...res.data,
          lat: Number(res.data.lat || clickedLat),
          lon: Number(res.data.lon || clickedLon),
          isBuilding: Boolean(clickedBuildingGeo),
          geojson: resolvedGeo,
        };
        setHighlightedPlace(place);
        setHighlightGeometry(
          map,
          clickedBuildingGeo ? clickedLon : place.lon,
          clickedBuildingGeo ? clickedLat : place.lat,
          resolvedGeo,
          clickedBuildingGeo
            ? `${place.place_name} (Structure)`
            : place.place_name || 'Selected Place',
          place.display_name || ''
        );
        if (onPlaceClickRef.current) {
          onPlaceClickRef.current(place);
        }
      }
    });

    mapRef.current = map;

    return () => {
      if (orbitRafRef.current) cancelAnimationFrame(orbitRafRef.current);
      if (primaryMarkerRef.current) primaryMarkerRef.current.remove();
      subMarkersRef.current.forEach((m) => m.remove());
      map.remove();
      mapRef.current = null;
      styleLoadedRef.current = false;
    };
  }, []);

  // Apply viewMode changes (3D Buildings, 3D Satellite, 2D Street)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    applyVisualMode(map, viewMode);

    if (viewMode === '2d-street') {
      setIsOrbiting(false);
      map.easeTo({ pitch: 0, bearing: 0, duration: 450 });
    } else if (map.getPitch() < 20) {
      map.easeTo({ pitch: 58, duration: 450 });
    }
  }, [viewMode]);

  // Smooth 360-degree continuous camera orbit around target point
  useEffect(() => {
    const map = mapRef.current;
    if (!isOrbiting || !map) {
      if (orbitRafRef.current) cancelAnimationFrame(orbitRafRef.current);
      return;
    }

    let lastTime = performance.now();
    const step = (now) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      if (mapRef.current) {
        const nextBearing = (mapRef.current.getBearing() + dt * 22) % 360;
        mapRef.current.setBearing(nextBearing);
      }
      orbitRafRef.current = requestAnimationFrame(step);
    };
    orbitRafRef.current = requestAnimationFrame(step);

    return () => {
      if (orbitRafRef.current) cancelAnimationFrame(orbitRafRef.current);
    };
  }, [isOrbiting]);

  // Update map center & boundary highlight when searched location props change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const numLat = Number(lat);
    const numLon = Number(lon);
    if (!Number.isFinite(numLat) || !Number.isFinite(numLon)) return;

    setHighlightedPlace(null);
    setHighlightGeometry(map, numLon, numLat, geojson, locationLabel, displayName);

    map.flyTo({
      center: [numLon, numLat],
      zoom: zoom || 15.6,
      pitch: viewMode === '2d-street' ? 0 : 58,
      duration: 700,
    });
  }, [lat, lon, zoom, locationLabel, displayName, geojson]);

  // Secondary markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    subMarkersRef.current.forEach((m) => m.remove());
    subMarkersRef.current = [];

    markers.forEach((m) => {
      if (!Number.isFinite(Number(m.lat)) || !Number.isFinite(Number(m.lon))) return;
      const colorMap = {
        critical: '#f43f5e',
        warning: '#f59e0b',
        safe: '#10b981',
        info: '#3b82f6',
        healthcare: '#e11d48',
        education: '#2563eb',
        government: '#7c3aed',
        transport: '#d97706',
        industry_utilities: '#475569',
        environment: '#059669',
        incident: '#ef4444',
      };
      const dotColor = colorMap[m.category] || colorMap[m.severity] || '#3b82f6';
      const el = document.createElement('div');
      el.innerHTML = `<span style="display:block;width:11px;height:11px;border-radius:9999px;background:${dotColor};border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.45);cursor:pointer;"></span>`;

      const marker = new MLMarker({ element: el })
        .setLngLat([Number(m.lon), Number(m.lat)])
        .addTo(map);

      if (m.title) {
        marker.setPopup(
          new MLPopup({ offset: 12 }).setHTML(
            `<div style="font-size:12px;line-height:1.4;">
              <div style="font-weight:700;">${m.title}</div>
              ${m.subtitle ? `<div style="font-size:11px;opacity:0.75;margin-top:2px;">${m.subtitle}</div>` : ''}
            </div>`
          )
        );
      }
      if (onMarkerClick) {
        el.addEventListener('click', () => onMarkerClick(m));
      }
      subMarkersRef.current.push(marker);
    });
  }, [markers, onMarkerClick]);

  const handleRecenter = () => {
    const targetLat = highlightedPlace?.lat ?? Number(lat);
    const targetLon = highlightedPlace?.lon ?? Number(lon);
    if (mapRef.current && Number.isFinite(targetLat) && Number.isFinite(targetLon)) {
      mapRef.current.flyTo({
        center: [targetLon, targetLat],
        zoom: Math.max(zoom || 15.6, 16),
        pitch: viewMode === '2d-street' ? 0 : 60,
        duration: 550,
      });
    }
  };

  const handleHouseZoom = () => {
    const targetLat = highlightedPlace?.lat ?? Number(lat);
    const targetLon = highlightedPlace?.lon ?? Number(lon);
    if (!mapRef.current) return;
    if (viewMode === '2d-street') setViewMode('3d-buildings');
    mapRef.current.flyTo({
      center: [targetLon, targetLat],
      zoom: 17.5,
      pitch: 66,
      duration: 650,
    });
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation || !mapRef.current) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        mapRef.current?.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: 16.5,
          pitch: 60,
          duration: 700,
        });
      },
      () => {}
    );
  };

  const clearHighlight = () => {
    setHighlightedPlace(null);
    setIsOrbiting(false);
    setHighlightGeometry(mapRef.current, Number(lon), Number(lat), geojson, locationLabel, displayName);
    mapRef.current?.flyTo({
      center: [Number(lon), Number(lat)],
      zoom: zoom || 15.6,
      pitch: viewMode === '2d-street' ? 0 : 58,
      duration: 550,
    });
  };

  const activeTitle = highlightedPlace?.place_name || locationLabel;
  const activeLat = highlightedPlace?.lat ?? Number(lat);
  const activeLon = highlightedPlace?.lon ?? Number(lon);
  const streetViewUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${Number(activeLat)},${Number(activeLon)}`;

  if (webglError) {
    return (
      <div className={`w-full ${className} rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex items-center justify-center p-6 text-center text-xs text-slate-600 dark:text-slate-300`}>
        {webglError}
      </div>
    );
  }

  return (
    <div
      className={`${
        isFullscreen
          ? 'fixed inset-3 sm:inset-5 z-[85] shadow-2xl'
          : `relative w-full ${className}`
      } overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700/80 transition-all duration-200`}
    >
      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label={`Interactive 3D map centered on ${activeTitle}`}
      />

      {/* Top-Left: Live Coordinates + View Mode Switcher */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 max-w-[calc(100%-4.5rem)]">
        <div className="glass-elevated rounded-xl px-3 py-1.5 flex items-center gap-2">
          {resolvingClick ? (
            <Loader2 className="w-3.5 h-3.5 text-cyan-500 animate-spin shrink-0" />
          ) : (
            <span className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse shrink-0" />
          )}
          <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate max-w-[200px]">
            {activeTitle}
          </span>
        </div>

        {/* 3D / Satellite / 2D Quick Mode Switcher */}
        <div className="glass-elevated rounded-xl p-1 flex items-center gap-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setViewMode('3d-buildings')}
            title="Clear 3D Buildings & Houses View"
            className={`px-2 py-1 rounded-lg inline-flex items-center gap-1 transition-colors ${
              viewMode === '3d-buildings'
                ? 'bg-blue-700 text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/10'
            }`}
          >
            <Box className="w-3 h-3" />
            <span>3D Houses</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('3d-satellite')}
            title="High-Resolution Satellite + 3D Rooftops"
            className={`px-2 py-1 rounded-lg inline-flex items-center gap-1 transition-colors ${
              viewMode === '3d-satellite'
                ? 'bg-blue-700 text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/10'
            }`}
          >
            <Satellite className="w-3 h-3" />
            <span>Satellite 3D</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('2d-street')}
            title="Flat 2D Street Map"
            className={`px-2 py-1 rounded-lg inline-flex items-center gap-1 transition-colors ${
              viewMode === '2d-street'
                ? 'bg-blue-700 text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/10'
            }`}
          >
            <MapIcon className="w-3 h-3" />
            <span className="hidden sm:inline">2D</span>
          </button>
        </div>
      </div>

      {/* Top-Right Controls */}
      {showControls && (
        <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            title={isFullscreen ? 'Exit Fullscreen Map' : 'Expand Clear Map View'}
            aria-label={isFullscreen ? 'Exit fullscreen map view' : 'Expand fullscreen map view'}
            className={`glass-elevated p-2 rounded-xl transition-colors ${
              isFullscreen
                ? 'text-blue-600 dark:text-cyan-400 border-blue-500/40'
                : 'text-slate-700 dark:text-slate-200 hover:text-blue-600'
            }`}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleHouseZoom}
            title="Zoom close to 3D houses & buildings"
            aria-label="Zoom to 3D houses"
            className="glass-elevated px-2 py-1.5 rounded-xl text-[10px] font-bold text-slate-800 dark:text-slate-100 hover:text-blue-600 transition-colors"
          >
            3D+
          </button>

          <div className="glass-elevated rounded-xl flex flex-col overflow-hidden">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
              title="Zoom in"
              aria-label="Zoom in"
              className="p-2 text-slate-700 dark:text-slate-200 hover:text-blue-600 transition-colors border-b border-slate-200/50 dark:border-slate-700/60"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
              title="Zoom out"
              aria-label="Zoom out"
              className="p-2 text-slate-700 dark:text-slate-200 hover:text-blue-600 transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleRecenter}
            title="Recenter on highlighted place"
            aria-label="Recenter on highlighted place"
            className="glass-elevated p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:text-blue-600 transition-colors"
          >
            <Navigation className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleUseMyLocation}
            title="Center on my GPS location"
            aria-label="Center on my GPS location"
            className="glass-elevated p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:text-blue-600 transition-colors"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bottom-Right 360° Orbit & Street View HUD */}
      {showControls && (
        <div className="hidden sm:flex absolute bottom-8 right-3 z-20 glass-elevated rounded-xl p-2.5 flex-col gap-1.5 w-64">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (viewMode === '2d-street') setViewMode('3d-buildings');
                if (!isOrbiting && mapRef.current && mapRef.current.getPitch() < 45) {
                  mapRef.current.easeTo({ pitch: 66, zoom: Math.max(mapRef.current.getZoom(), 16.5), duration: 500 });
                }
                setIsOrbiting((o) => !o);
              }}
              className={`flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                isOrbiting
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-blue-700 hover:bg-blue-800 text-white'
              }`}
            >
              <RotateCw className={`w-3.5 h-3.5 ${isOrbiting ? 'animate-spin' : ''}`} />
              <span>{isOrbiting ? 'Stop 360°' : '360° Orbit'}</span>
            </button>

            <a
              href={streetViewUrl}
              target="_blank"
              rel="noreferrer"
              title="Open 360° Street View Panorama"
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              <span>Street 360°</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-80" />
            </a>
          </div>

          <div className="flex items-center gap-2 text-[10px] font-mono text-slate-700 dark:text-slate-300">
            <span className="w-16 whitespace-nowrap shrink-0">360°: {bearing}°</span>
            <input
              type="range"
              min="0"
              max="359"
              value={bearing}
              aria-label="Rotate map 360 degrees"
              onChange={(e) => {
                const val = Number(e.target.value);
                setIsOrbiting(false);
                setBearing(val);
                mapRef.current?.setBearing(val);
              }}
              className="flex-1 accent-blue-600 h-1 cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-2 text-[10px] font-mono text-slate-700 dark:text-slate-300">
            <span className="w-16 whitespace-nowrap shrink-0">Tilt: {pitch}°</span>
            <input
              type="range"
              min="0"
              max="78"
              value={pitch}
              aria-label="Tilt 3D camera pitch"
              onChange={(e) => {
                const val = Number(e.target.value);
                setPitch(val);
                mapRef.current?.setPitch(val);
              }}
              className="flex-1 accent-cyan-500 h-1 cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* Bottom-Left Highlighted Place / House Card */}
      {highlightedPlace && (
        <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-xs z-20 glass-elevated rounded-2xl p-3.5 border border-cyan-500/50 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0 mt-0.5">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400 font-bold">
                  {highlightedPlace.isBuilding ? 'Highlighted 3D Building' : 'Highlighted Place'}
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

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
            <a
              href={streetViewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-semibold hover:bg-slate-800 transition-colors"
            >
              <Compass className="w-3 h-3 text-cyan-400" />
              <span>Street 360°</span>
            </a>

            {onInspectPlace && highlightedPlace.place_name !== 'Highlighting place...' && (
              <button
                type="button"
                onClick={() => onInspectPlace(highlightedPlace)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold text-[11px] transition-colors"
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
