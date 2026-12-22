import React, { useEffect, useRef, useState } from 'react';
import { Map as MLMap, Marker as MLMarker, Popup as MLPopup, ScaleControl, setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(maplibreWorkerUrl);

import {
  Plus,
  Minus,
  LocateFixed,
  Maximize2,
  Minimize2,
  MapPin,
  Sparkles,
  X,
  Loader2,
  RotateCw,
  Layers,
  Compass,
  ExternalLink,
  Navigation2,
  Box,
  Satellite,
  Mountain,
  Map as MapIcon,
  PersonStanding,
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

function createCirclePolygon(lon, lat, radiusMeters = 260, steps = 48) {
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

function safeSetPaint(map, layerId, prop, value) {
  if (map.getLayer(layerId)) {
    try {
      map.setPaintProperty(layerId, prop, value);
    } catch {
      // ignore unsupported paint prop on this layer type
    }
  }
}

/**
 * Restyle OpenFreeMap Liberty layers into the clean, iconic Google Maps palette
 * (warm light land, soft mint parks, bright blue water, white local roads,
 * golden-yellow arterials & highways, subtle light buildings).
 */
function applyGooglePalette(map) {
  const style = map.getStyle();
  if (!style || !Array.isArray(style.layers)) return;

  for (const layer of style.layers) {
    const id = layer.id.toLowerCase();
    if (layer.type === 'background') {
      safeSetPaint(map, layer.id, 'background-color', '#f1f3f4');
    } else if (id === 'water') {
      safeSetPaint(map, layer.id, 'fill-color', '#aadaff');
    } else if (id.includes('park') || id.includes('grass') || id.includes('pitch') || id.includes('recreation')) {
      if (layer.type === 'fill') safeSetPaint(map, layer.id, 'fill-color', '#ceead6');
    } else if (id.includes('wood') || id.includes('forest')) {
      if (layer.type === 'fill') safeSetPaint(map, layer.id, 'fill-color', '#c3e2c8');
    } else if (id.includes('hospital')) {
      if (layer.type === 'fill') safeSetPaint(map, layer.id, 'fill-color', '#f9dede');
    } else if (id.includes('school')) {
      if (layer.type === 'fill') safeSetPaint(map, layer.id, 'fill-color', '#f2e8dc');
    } else if (id.includes('residential')) {
      if (layer.type === 'fill') safeSetPaint(map, layer.id, 'fill-color', '#eef0f2');
    } else if (id === 'building') {
      safeSetPaint(map, layer.id, 'fill-color', '#e4e7ea');
      safeSetPaint(map, layer.id, 'fill-outline-color', '#d2d6dc');
    } else if (layer.type === 'line' && id.includes('road')) {
      if (id.includes('motorway') || id.includes('trunk')) {
        if (id.includes('casing')) {
          safeSetPaint(map, layer.id, 'line-color', '#d99b26');
        } else {
          safeSetPaint(map, layer.id, 'line-color', '#fbbc04');
        }
      } else if (id.includes('primary') || id.includes('secondary')) {
        if (id.includes('casing')) {
          safeSetPaint(map, layer.id, 'line-color', '#e2c26e');
        } else {
          safeSetPaint(map, layer.id, 'line-color', '#fde293');
        }
      } else if (id.includes('minor') || id.includes('service') || id.includes('street') || id.includes('tertiary')) {
        if (id.includes('casing')) {
          safeSetPaint(map, layer.id, 'line-color', '#dadce0');
        } else {
          safeSetPaint(map, layer.id, 'line-color', '#ffffff');
        }
      }
    }
  }
}

function buildGooglePinElement() {
  const el = document.createElement('div');
  el.className = 'zenithian-gmap-pin';
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Selected location pin');
  el.style.cursor = 'pointer';
  el.innerHTML = `
    <div style="position:relative;width:32px;height:42px;transform:translateY(-19px);filter:drop-shadow(0 4px 6px rgba(0,0,0,0.32));">
      <svg viewBox="0 0 32 42" width="32" height="42" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 1C7.716 1 1 7.716 1 16c0 10.65 13.5 23.62 14.07 24.16a1.35 1.35 0 0 0 1.86 0C17.5 39.62 31 26.65 31 16 31 7.716 24.284 1 16 1Z" fill="#ea4335" stroke="#b31412" stroke-width="1.5"/>
        <circle cx="16" cy="16" r="5.6" fill="#7a0d0b" fill-opacity="0.25"/>
        <circle cx="16" cy="15.5" r="5.2" fill="#ffffff"/>
      </svg>
    </div>
  `;
  return el;
}

export default function LocationMap({
  lat = 11.0488,
  lon = 78.5282,
  zoom = 14.6,
  locationLabel = 'Musiri, Tamil Nadu',
  displayName = '',
  geojson = null,
  className = 'h-80',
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

  // Google Maps style defaults: flat crisp street map ('default'), with toggleable 'satellite' | 'terrain' and 3D buildings!
  const [mapType, setMapType] = useState('default'); // 'default' | 'satellite' | 'terrain'
  const [is3D, setIs3D] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [pitch, setPitch] = useState(0);
  const [bearing, setBearing] = useState(0);
  const [isOrbiting, setIsOrbiting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resolvingClick, setResolvingClick] = useState(false);
  const [highlightedPlace, setHighlightedPlace] = useState(null);
  const [webglError, setWebglError] = useState('');

  const onPlaceClickRef = useRef(onPlaceClick);
  onPlaceClickRef.current = onPlaceClick;
  const clickableRef = useRef(clickable);
  clickableRef.current = clickable;

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  useEffect(() => {
    const timer = setTimeout(() => mapRef.current?.resize(), 180);
    return () => clearTimeout(timer);
  }, [isFullscreen, className]);

  const applyLayerState = (map, type, enable3D) => {
    if (!map || !styleLoadedRef.current) return;

    const showSat = type === 'satellite';
    const showTerrain = type === 'terrain';

    if (map.getLayer('esri-satellite-layer')) {
      map.setLayoutProperty('esri-satellite-layer', 'visibility', showSat ? 'visible' : 'none');
    }
    if (map.getLayer('opentopo-terrain-layer')) {
      map.setLayoutProperty('opentopo-terrain-layer', 'visibility', showTerrain ? 'visible' : 'none');
    }

    BASE_LAND_LAYERS.forEach((layerId) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', showSat || showTerrain ? 'none' : 'visible');
      }
    });

    if (map.getLayer('water')) {
      map.setPaintProperty('water', 'fill-opacity', showSat || showTerrain ? 0.08 : 1);
    }

    map.setMaxZoom(showSat ? 18.5 : showTerrain ? 17 : 21);

    try {
      if (!enable3D && !showTerrain) {
        map.setTerrain(null);
      } else if (map.getSource('zenithian-terrain')) {
        map.setTerrain({
          source: 'zenithian-terrain',
          exaggeration: showTerrain ? 1.5 : 1.15,
        });
      }
    } catch {
      // ignore
    }

    try {
      if (!enable3D) {
        map.setSky(undefined);
      } else {
        map.setSky({
          'sky-color': showSat ? '#0284c7' : '#93c5fd',
          'sky-horizon-blend': 0.5,
          'horizon-color': '#e0f2fe',
          'horizon-fog-blend': 0.3,
          'fog-color': '#f1f5f9',
          'fog-ground-blend': 0.08,
          'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 10, 0.55, 16, 0.2],
        });
      }
    } catch {
      // ignore
    }

    if (map.getLayer('building-3d')) {
      map.setLayoutProperty('building-3d', 'visibility', enable3D ? 'visible' : 'none');
      safeSetPaint(map, 'building-3d', 'fill-extrusion-opacity', showSat ? 0.72 : 0.88);
      safeSetPaint(
        map,
        'building-3d',
        'fill-extrusion-color',
        showSat
          ? ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 10], 0, '#e2e8f0', 20, '#cbd5e1', 60, '#94a3b8']
          : ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 10], 0, '#e8eaed', 15, '#dadce0', 40, '#c2d7f5', 90, '#9abef0']
      );
    }

    if (map.getLayer('building')) {
      safeSetPaint(map, 'building', 'fill-opacity', showSat || showTerrain ? 0 : enable3D ? 0.55 : 0.92);
    }
  };

  const setHighlightGeometry = (map, targetLon, targetLat, targetGeojson, titleText, subText) => {
    if (!map) return;

    const areaFeatures = [];
    const buildingFeatures = [];

    if (targetGeojson && (targetGeojson.type === 'Polygon' || targetGeojson.type === 'MultiPolygon')) {
      areaFeatures.push({ type: 'Feature', geometry: targetGeojson, properties: {} });
    } else if (Number.isFinite(targetLat) && Number.isFinite(targetLon)) {
      areaFeatures.push(createCirclePolygon(targetLon, targetLat, 220));
    }

    if (targetGeojson?.isBuilding && (targetGeojson.type === 'Polygon' || targetGeojson.type === 'MultiPolygon')) {
      buildingFeatures.push({
        type: 'Feature',
        geometry: targetGeojson,
        properties: { height: targetGeojson.height || 16 },
      });
    }

    if (styleLoadedRef.current) {
      map.getSource('zenithian-highlight-area')?.setData({ type: 'FeatureCollection', features: areaFeatures });
      map.getSource('zenithian-highlight-building')?.setData({ type: 'FeatureCollection', features: buildingFeatures });
    }

    if (primaryMarkerRef.current) {
      primaryMarkerRef.current.remove();
      primaryMarkerRef.current = null;
    }

    if (Number.isFinite(targetLat) && Number.isFinite(targetLon)) {
      const el = buildGooglePinElement();
      const popup = new MLPopup({ offset: [0, -36], closeButton: true }).setHTML(
        `<div style="font-size:12px;line-height:1.45;min-width:170px;font-family:Inter,system-ui,sans-serif;">
          <div style="font-weight:700;color:#202124;margin-bottom:2px;">${titleText}</div>
          ${subText ? `<div style="font-size:11px;color:#5f6368;">${subText}</div>` : ''}
        </div>`
      );
      primaryMarkerRef.current = new MLMarker({ element: el, anchor: 'bottom' })
        .setLngLat([targetLon, targetLat])
        .setPopup(popup)
        .addTo(map);
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let map;
    try {
      map = new MLMap({
        container: containerRef.current,
        style: OPENFREEMAP_STYLE,
        center: [Number(lon) || 78.5282, Number(lat) || 11.0488],
        zoom: zoom || 14.6,
        pitch: 0,
        bearing: 0,
        maxPitch: 75,
        antialias: true,
        pixelRatio: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
        fadeDuration: 0,
        maxTileCacheSize: 512,
        attributionControl: false,
        interactive,
      });
    } catch {
      setWebglError('Interactive WebGL map unavailable in this browser environment.');
      return;
    }

    map.addControl(new ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-left');

    map.on('load', () => {
      styleLoadedRef.current = true;
      applyGooglePalette(map);

      try {
        map.setLight({ anchor: 'viewport', color: '#ffffff', intensity: 0.5, position: [1.2, 210, 35] });
      } catch {
        // ignore
      }

      if (!map.getSource('zenithian-terrain')) {
        map.addSource('zenithian-terrain', {
          type: 'raster-dem',
          tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
          encoding: 'terrarium',
          tileSize: 256,
          maxzoom: 15,
          attribution: 'Terrarium DEM',
        });
      }

      const firstRoadOrLabel =
        map.getLayer('tunnel_motorway_link_casing')?.id ||
        map.getLayer('building')?.id ||
        undefined;

      if (!map.getSource('esri-satellite')) {
        map.addSource('esri-satellite', {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 17,
          attribution: 'Esri, Maxar, Earthstar Geographics',
        });
        map.addLayer(
          {
            id: 'esri-satellite-layer',
            type: 'raster',
            source: 'esri-satellite',
            layout: { visibility: 'none' },
            paint: { 'raster-opacity': 1, 'raster-fade-duration': 0 },
          },
          firstRoadOrLabel
        );
      }

      if (!map.getSource('opentopo-terrain')) {
        map.addSource('opentopo-terrain', {
          type: 'raster',
          tiles: ['https://tile.opentopomap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          maxzoom: 17,
          attribution: 'OpenTopoMap',
        });
        map.addLayer(
          {
            id: 'opentopo-terrain-layer',
            type: 'raster',
            source: 'opentopo-terrain',
            layout: { visibility: 'none' },
            paint: { 'raster-opacity': 0.96, 'raster-fade-duration': 0 },
          },
          firstRoadOrLabel
        );
      }

      map.addSource('zenithian-highlight-area', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'zenithian-highlight-fill',
        type: 'fill',
        source: 'zenithian-highlight-area',
        paint: { 'fill-color': '#1a73e8', 'fill-opacity': 0.1 },
      });
      map.addLayer({
        id: 'zenithian-highlight-outline',
        type: 'line',
        source: 'zenithian-highlight-area',
        paint: { 'line-color': '#1a73e8', 'line-width': 2, 'line-dasharray': [2, 1.5], 'line-opacity': 0.85 },
      });

      map.addSource('zenithian-highlight-building', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'zenithian-highlight-building-3d',
        type: 'fill-extrusion',
        source: 'zenithian-highlight-building',
        paint: {
          'fill-extrusion-color': '#1a73e8',
          'fill-extrusion-height': ['coalesce', ['get', 'height'], 16],
          'fill-extrusion-opacity': 0.85,
        },
      });

      applyLayerState(map, mapType, is3D);
      setHighlightGeometry(map, Number(lon) || 78.5282, Number(lat) || 11.0488, geojson, locationLabel, displayName);
    });

    map.on('rotate', () => setBearing(Math.round(((map.getBearing() % 360) + 360) % 360)));
    map.on('pitch', () => setPitch(Math.round(map.getPitch())));
    map.on('dragstart', () => {
      setIsOrbiting(false);
      setLayersOpen(false);
    });

    map.on('click', async (e) => {
      setLayersOpen(false);
      if (!clickableRef.current) return;
      const clickedLat = e.lngLat.lat;
      const clickedLon = e.lngLat.lng;
      const seq = ++clickSeqRef.current;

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
        place_name: clickedBuildingGeo ? 'Building Selected' : 'Loading place...',
        display_name: `${clickedLat.toFixed(5)}, ${clickedLon.toFixed(5)}`,
        lat: clickedLat,
        lon: clickedLon,
        state: '',
        country: '',
        isBuilding: Boolean(clickedBuildingGeo),
        geojson: clickedBuildingGeo,
      };
      setHighlightedPlace(tempPlace);
      setHighlightGeometry(map, clickedLon, clickedLat, clickedBuildingGeo, tempPlace.place_name, tempPlace.display_name);

      map.flyTo({
        center: [clickedLon, clickedLat],
        zoom: Math.max(map.getZoom(), clickedBuildingGeo ? 17.2 : 15.2),
        duration: 500,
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
          place.place_name || 'Selected Place',
          place.display_name || ''
        );
        if (onPlaceClickRef.current) onPlaceClickRef.current(place);
      }
    });

    mapRef.current = map;

    return () => {
      if (orbitRafRef.current) cancelAnimationFrame(orbitRafRef.current);
      primaryMarkerRef.current?.remove();
      subMarkersRef.current.forEach((m) => m.remove());
      map.remove();
      mapRef.current = null;
      styleLoadedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    applyLayerState(map, mapType, is3D);
    if (is3D) {
      if (map.getPitch() < 25) map.easeTo({ pitch: 58, duration: 480 });
    } else {
      setIsOrbiting(false);
      map.easeTo({ pitch: 0, bearing: 0, duration: 420 });
    }
  }, [mapType, is3D]);

  useEffect(() => {
    if (!isOrbiting || !mapRef.current) {
      if (orbitRafRef.current) cancelAnimationFrame(orbitRafRef.current);
      return;
    }
    let lastTime = performance.now();
    const step = (now) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      if (mapRef.current) {
        mapRef.current.setBearing((mapRef.current.getBearing() + dt * 20) % 360);
      }
      orbitRafRef.current = requestAnimationFrame(step);
    };
    orbitRafRef.current = requestAnimationFrame(step);
    return () => {
      if (orbitRafRef.current) cancelAnimationFrame(orbitRafRef.current);
    };
  }, [isOrbiting]);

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
      zoom: zoom || 14.6,
      pitch: is3D ? 58 : 0,
      duration: 650,
    });
  }, [lat, lon, zoom, locationLabel, displayName, geojson]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    subMarkersRef.current.forEach((m) => m.remove());
    subMarkersRef.current = [];

    markers.forEach((m) => {
      if (!Number.isFinite(Number(m.lat)) || !Number.isFinite(Number(m.lon))) return;
      const colorMap = {
        critical: '#ea4335',
        warning: '#fbbc04',
        safe: '#34a853',
        info: '#1a73e8',
        healthcare: '#ea4335',
        education: '#1a73e8',
        government: '#9334e6',
        transport: '#f97316',
        roads: '#0284c7',
        industry_utilities: '#5f6368',
        environment: '#34a853',
        incident: '#ea4335',
      };
      const dotColor = colorMap[m.category] || colorMap[m.severity] || '#1a73e8';
      const el = document.createElement('div');
      el.innerHTML = `<div style="width:18px;height:18px;border-radius:9999px;background:${dotColor};border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;cursor:pointer;"><span style="width:5px;height:5px;border-radius:9999px;background:#fff;"></span></div>`;

      const marker = new MLMarker({ element: el })
        .setLngLat([Number(m.lon), Number(m.lat)])
        .addTo(map);

      if (m.title) {
        marker.setPopup(
          new MLPopup({ offset: 14 }).setHTML(
            `<div style="font-size:12px;line-height:1.4;font-family:Inter,system-ui,sans-serif;">
              <div style="font-weight:700;color:#202124;">${m.title}</div>
              ${m.subtitle ? `<div style="font-size:11px;color:#5f6368;margin-top:2px;">${m.subtitle}</div>` : ''}
            </div>`
          )
        );
      }
      if (onMarkerClick) el.addEventListener('click', () => onMarkerClick(m));
      subMarkersRef.current.push(marker);
    });
  }, [markers, onMarkerClick]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation || !mapRef.current) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        mapRef.current?.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: 16,
          duration: 650,
        });
      },
      () => {}
    );
  };

  const handleResetNorth = () => {
    setIsOrbiting(false);
    mapRef.current?.easeTo({ bearing: 0, pitch: is3D ? 58 : 0, duration: 380 });
  };

  const clearHighlight = () => {
    setHighlightedPlace(null);
    setIsOrbiting(false);
    setHighlightGeometry(mapRef.current, Number(lon), Number(lat), geojson, locationLabel, displayName);
    mapRef.current?.flyTo({
      center: [Number(lon), Number(lat)],
      zoom: zoom || 14.6,
      pitch: is3D ? 58 : 0,
      duration: 500,
    });
  };

  const activeTitle = highlightedPlace?.place_name || locationLabel;
  const activeLat = highlightedPlace?.lat ?? Number(lat);
  const activeLon = highlightedPlace?.lon ?? Number(lon);
  const streetViewUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${activeLat},${activeLon}`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${activeLat},${activeLon}`;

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
          ? 'fixed inset-2 sm:inset-4 z-[85] shadow-2xl'
          : `relative w-full ${className}`
      } overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-[#f1f3f4] transition-all duration-200`}
    >
      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label={`Interactive map centered on ${activeTitle}`}
      />

      {/* Top-Left: Clean Google Maps Floating Location Pill */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-2 max-w-[calc(100%-4.5rem)]">
        <div className="bg-white/95 backdrop-blur-md text-slate-900 rounded-full shadow-md border border-slate-200/90 pl-2.5 pr-3.5 py-1.5 flex items-center gap-2">
          {resolvingClick ? (
            <Loader2 className="w-3.5 h-3.5 text-[#1a73e8] animate-spin shrink-0" />
          ) : (
            <MapPin className="w-3.5 h-3.5 text-[#ea4335] shrink-0 fill-[#ea4335]/15" />
          )}
          <span className="text-xs font-semibold truncate max-w-[200px] sm:max-w-[260px]">
            {activeTitle}
          </span>
        </div>

        {isOrbiting && (
          <button
            type="button"
            onClick={() => setIsOrbiting(false)}
            className="bg-white/95 text-[#1a73e8] rounded-full shadow-md border border-slate-200 px-3 py-1.5 text-[11px] font-bold inline-flex items-center gap-1.5"
          >
            <RotateCw className="w-3 h-3 animate-spin" />
            <span>Stop Orbit</span>
          </button>
        )}
      </div>

      {/* Top-Right: Fullscreen Toggle */}
      {showControls && (
        <button
          type="button"
          onClick={() => setIsFullscreen((f) => !f)}
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Map'}
          aria-label={isFullscreen ? 'Exit fullscreen map' : 'Fullscreen map'}
          className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-slate-700 hover:text-[#1a73e8] shadow-md border border-slate-200/90 flex items-center justify-center transition-colors"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      )}

      {/* Bottom-Left: Google Maps Layers Thumbnail Switcher */}
      {showControls && !highlightedPlace && (
        <div className="absolute bottom-8 left-3 z-20">
          {layersOpen && (
            <div className="mb-2 bg-white/98 backdrop-blur-md text-slate-800 rounded-2xl shadow-xl border border-slate-200 p-3 w-64 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Map type
                </span>
                <button
                  type="button"
                  onClick={() => setLayersOpen(false)}
                  aria-label="Close layers menu"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
                {[
                  { id: 'default', label: 'Default', icon: MapIcon, swatch: 'from-[#e8f0fe] via-[#ceead6] to-[#fde293]' },
                  { id: 'satellite', label: 'Satellite', icon: Satellite, swatch: 'from-slate-700 via-emerald-900 to-slate-800' },
                  { id: 'terrain', label: 'Terrain', icon: Mountain, swatch: 'from-[#d9ead3] via-[#f4e9d8] to-[#b6d7a8]' },
                ].map(({ id, label, icon: Icon, swatch }) => {
                  const active = mapType === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMapType(id)}
                      className="flex flex-col items-center gap-1 group"
                    >
                      <div
                        className={`w-full h-12 rounded-xl bg-gradient-to-br ${swatch} border-2 flex items-center justify-center transition-all ${
                          active ? 'border-[#1a73e8] ring-2 ring-[#1a73e8]/25' : 'border-slate-200 group-hover:border-slate-400'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${id === 'satellite' ? 'text-white' : 'text-slate-700'}`} />
                      </div>
                      <span className={active ? 'text-[#1a73e8] font-bold' : 'text-slate-600'}>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setIs3D((v) => !v)}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    is3D
                      ? 'bg-[#1a73e8] text-white border-[#1a73e8]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Box className="w-3.5 h-3.5" />
                  <span>3D Buildings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!is3D) setIs3D(true);
                    setIsOrbiting((o) => !o);
                    setLayersOpen(false);
                  }}
                  className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    isOrbiting
                      ? 'bg-cyan-50 text-[#1a73e8] border-[#1a73e8]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>360°</span>
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setLayersOpen((o) => !o)}
            aria-label="Change map layers"
            className="w-16 h-16 rounded-xl bg-white shadow-lg border-2 border-white overflow-hidden relative group hover:ring-2 hover:ring-[#1a73e8]/50 transition-all"
          >
            <div
              className={`w-full h-full bg-gradient-to-br ${
                mapType === 'satellite'
                  ? 'from-slate-800 via-emerald-900 to-slate-700'
                  : mapType === 'terrain'
                  ? 'from-[#d9ead3] via-[#f4e9d8] to-[#b6d7a8]'
                  : 'from-[#aadaff] via-[#ceead6] to-[#fde293]'
              }`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent flex flex-col items-center justify-end pb-1 text-white">
              <Layers className="w-3.5 h-3.5 mb-0.5" />
              <span className="text-[10px] font-bold tracking-wide">Layers</span>
            </div>
          </button>
        </div>
      )}

      {/* Bottom-Right: Signature Google Maps White Circular/Stacked Control Stack */}
      {showControls && (
        <div className="absolute bottom-6 right-3 z-20 flex flex-col items-center gap-2">
          {/* Compass (resets north/tilt) */}
          {(bearing !== 0 || pitch > 0) && (
            <button
              type="button"
              onClick={handleResetNorth}
              title="Reset view to North"
              aria-label="Reset view to North"
              className="w-9 h-9 rounded-full bg-white hover:bg-slate-50 text-slate-700 shadow-md border border-slate-200 flex items-center justify-center transition-colors"
            >
              <Compass
                className="w-4 h-4 text-[#ea4335]"
                style={{ transform: `rotate(${-bearing}deg)` }}
              />
            </button>
          )}

          {/* 3D Toggle Pill */}
          <button
            type="button"
            onClick={() => setIs3D((v) => !v)}
            title={is3D ? 'Switch to flat 2D view' : 'Switch to 3D Buildings view'}
            aria-label={is3D ? 'Switch to 2D view' : 'Switch to 3D view'}
            className={`w-9 h-9 rounded-full shadow-md border text-[11px] font-extrabold flex items-center justify-center transition-colors ${
              is3D
                ? 'bg-[#1a73e8] text-white border-[#1a73e8]'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            {is3D ? '2D' : '3D'}
          </button>

          {/* GPS / My Location */}
          <button
            type="button"
            onClick={handleUseMyLocation}
            title="Show Your Location"
            aria-label="Center on my GPS location"
            className="w-9 h-9 rounded-full bg-white hover:bg-slate-50 text-slate-700 hover:text-[#1a73e8] shadow-md border border-slate-200 flex items-center justify-center transition-colors"
          >
            <LocateFixed className="w-4 h-4" />
          </button>

          {/* Stacked Zoom In / Out */}
          <div className="bg-white rounded-xl shadow-md border border-slate-200 flex flex-col overflow-hidden">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn({ duration: 220 })}
              title="Zoom in"
              aria-label="Zoom in"
              className="w-9 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-[#1a73e8] border-b border-slate-200 transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut({ duration: 220 })}
              title="Zoom out"
              aria-label="Zoom out"
              className="w-9 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-[#1a73e8] transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          {/* Google Maps–style Street View Pegman button */}
          <a
            href={streetViewUrl}
            target="_blank"
            rel="noreferrer"
            title="Open 360° Street View"
            aria-label="Open 360° Street View"
            className="w-9 h-9 rounded-full bg-white hover:bg-amber-50 text-[#fbbc04] shadow-md border border-slate-200 flex items-center justify-center transition-colors"
          >
            <PersonStanding className="w-5 h-5" />
          </a>
        </div>
      )}

      {/* Bottom-Left Highlighted Place Card (Google Maps Info Sheet style) */}
      {highlightedPlace && (
        <div className="absolute bottom-3 left-3 right-14 sm:right-auto sm:w-80 z-20 bg-white/98 backdrop-blur-md text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#ea4335]/10 text-[#ea4335] flex items-center justify-center shrink-0 mt-0.5">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-sm font-bold text-slate-900 truncate">
                  {highlightedPlace.place_name}
                </h4>
                <p className="text-[11px] text-slate-500 line-clamp-2 leading-snug mt-0.5">
                  {highlightedPlace.display_name}
                </p>
                <p className="text-[10px] font-mono text-slate-400 mt-1">
                  {Number(activeLat).toFixed(5)}, {Number(activeLon).toFixed(5)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearHighlight}
              aria-label="Close place card"
              className="p-1 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <a
              href={directionsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] text-white text-[11px] font-semibold transition-colors"
            >
              <Navigation2 className="w-3 h-3" />
              <span>Directions</span>
            </a>

            <a
              href={streetViewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition-colors"
            >
              <Compass className="w-3 h-3 text-[#f9ab00]" />
              <span>Street View</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-70" />
            </a>

            {onInspectPlace && highlightedPlace.place_name !== 'Loading place...' && (
              <button
                type="button"
                onClick={() => onInspectPlace(highlightedPlace)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#1a73e8]/30 bg-[#e8f0fe] hover:bg-[#d2e3fc] text-[#1a73e8] font-semibold text-[11px] transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                <span>Inspect</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Subtle Attribution Bar (Google Maps style bottom strip) */}
      <div className="absolute bottom-1 right-2 z-10 px-1.5 py-0.5 rounded bg-white/75 backdrop-blur-sm text-[9px] text-slate-500 pointer-events-none">
        {mapType === 'satellite'
          ? 'Imagery © Esri · Labels © OpenStreetMap'
          : mapType === 'terrain'
          ? 'Terrain © OpenTopoMap · OpenStreetMap'
          : 'Map data © OpenStreetMap · OpenFreeMap'}
      </div>
    </div>
  );
}
