import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

const LocationContext = createContext(null);

function distanceMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function LocationProvider({ children }) {
  const [permissionState, setPermissionState] = useState(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return 'unsupported';
    return 'prompt';
  });
  const [promptDismissed, setPromptDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('zenithian_location_prompt_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [userLocation, setUserLocation] = useState(null);
  const [isTracking, setIsTracking] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  const watchIdRef = useRef(null);
  const lastGeocodedCoordsRef = useRef(null);
  const autoRequestedRef = useRef(false);

  const resolveCoords = useCallback(async (coords, forceGeocode = false) => {
    const lat = Number(coords.latitude);
    const lon = Number(coords.longitude);
    const accuracy = Math.round(coords.accuracy || 0);

    const prev = lastGeocodedCoordsRef.current;
    const movedEnough =
      forceGeocode ||
      !prev ||
      distanceMeters(prev.lat, prev.lon, lat, lon) >= 250;

    if (!movedEnough) {
      setUserLocation((curr) =>
        curr
          ? {
              ...curr,
              lat,
              lon,
              accuracy,
              updatedAt: new Date().toISOString(),
            }
          : curr
      );
      return;
    }

    lastGeocodedCoordsRef.current = { lat, lon };
    const geoRes = await api.reverseGeocode(lat, lon);
    if (geoRes.success && geoRes.data) {
      const d = geoRes.data;
      const resolvedName = d.city || d.place_name || `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
      setUserLocation({
        name: resolvedName,
        placeName: d.place_name || resolvedName,
        state: d.state || '',
        country: d.country || 'India',
        displayName: d.display_name || resolvedName,
        lat,
        lon,
        accuracy,
        geojson: d.geojson || null,
        updatedAt: new Date().toISOString(),
      });
    } else {
      setUserLocation({
        name: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
        placeName: 'Current Location',
        state: '',
        country: '',
        displayName: `GPS Coordinates ${lat.toFixed(4)}, ${lon.toFixed(4)}`,
        lat,
        lon,
        accuracy,
        geojson: null,
        updatedAt: new Date().toISOString(),
      });
    }
  }, []);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTracking(false);
  }, []);

  const startWatch = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    setIsTracking(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setPermissionState('granted');
        setLocationError('');
        resolveCoords(pos.coords, false);
      },
      (err) => {
        if (err.code === 1) {
          setPermissionState('denied');
          setLocationError('Location access was denied. Showing default location (Musiri).');
          stopTracking();
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 15000,
        timeout: 15000,
      }
    );
  }, [resolveCoords, stopTracking]);

  const requestLocationAccess = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPermissionState('unsupported');
      setLocationError('Geolocation is not supported by your browser.');
      return;
    }

    setLocating(true);
    setLocationError('');
    setPromptDismissed(false);
    try {
      sessionStorage.removeItem('zenithian_location_prompt_dismissed');
    } catch {
      // ignore
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setPermissionState('granted');
        await resolveCoords(pos.coords, true);
        setLocating(false);
        startWatch();
      },
      (err) => {
        setLocating(false);
        if (err.code === 1) {
          setPermissionState('denied');
          setLocationError('Location permission denied. Enable location access in your browser settings to track live local news.');
        } else if (err.code === 2) {
          setLocationError('Unable to determine your current GPS position. Keeping Musiri as default.');
        } else {
          setLocationError('Location request timed out. Keeping Musiri as default.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 10000,
      }
    );
  }, [resolveCoords, startWatch]);

  const dismissPrompt = useCallback(() => {
    setPromptDismissed(true);
    try {
      sessionStorage.setItem('zenithian_location_prompt_dismissed', '1');
    } catch {
      // ignore
    }
  }, []);

  // On mount: automatically ask for location permission when entering the website
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    let permStatus = null;
    let cancelled = false;

    const triggerOnce = () => {
      if (autoRequestedRef.current) return;
      autoRequestedRef.current = true;
      requestLocationAccess();
    };

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          if (cancelled) return;
          permStatus = status;
          setPermissionState(status.state);
          if (status.state === 'granted' || status.state === 'prompt') {
            triggerOnce();
          }
          status.onchange = () => {
            setPermissionState(status.state);
            if (status.state === 'granted') {
              requestLocationAccess();
            } else if (status.state === 'denied') {
              stopTracking();
            }
          };
        })
        .catch(() => {
          triggerOnce();
        });
    } else {
      triggerOnce();
    }

    return () => {
      cancelled = true;
      if (permStatus) permStatus.onchange = null;
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [requestLocationAccess, stopTracking]);

  return (
    <LocationContext.Provider
      value={{
        permissionState,
        promptDismissed,
        userLocation,
        isTracking,
        locating,
        locationError,
        requestLocationAccess,
        stopTracking,
        dismissPrompt,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useUserLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useUserLocation must be used within a LocationProvider');
  }
  return ctx;
}
