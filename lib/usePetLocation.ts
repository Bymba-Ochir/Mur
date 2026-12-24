'use client';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '../components/Toast';
import { suggestDistrict } from './districtCoords';
import type { District } from './districts';
import { useLanguage } from './i18n';
import type { TranslationKey } from './i18n';

// ---------- Байршил: geolocation + ойролцоо дүүрэг ----------
/** `failure` replaces the listing form's advice, which asks for a district, in forms that have no district field. */
export function usePetLocation(onDistrictGuess?: (district: District | null) => void, failure?: TranslationKey) {
  const showToast = useToast();
  const { t } = useLanguage();
  type Point = { lat: number; lng: number };
  const [coords, updateCoords] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const districtGuess = coords && suggestDistrict(coords.lat, coords.lng);

  useEffect(() => () => {
    request.current++;
    clearTimeout(timer.current);
  }, []);

  function cancelLocation() {
    request.current++;
    clearTimeout(timer.current);
    setLocating(false);
  }

  function setCoords(point: Point | null) {
    cancelLocation();
    updateCoords(point);
  }

  function pickPoint(point: Point) {
    setCoords(point);
    onDistrictGuess?.(suggestDistrict(point.lat, point.lng));
  }

  function handleUseLocation() {
    if (!navigator.geolocation) {
      showToast(t(failure ?? 'location_not_supported'), 'error');
      return;
    }
    const token = ++request.current;
    const timeout = 10000;
    setLocating(true);
    function fail(denied = false) {
      if (token !== request.current) return;
      cancelLocation();
      showToast(t(failure ?? (denied ? 'form_location_denied' : 'location_failed')), 'error');
    }
    // Some browsers wait for permission before starting the native timeout.
    clearTimeout(timer.current);
    timer.current = setTimeout(() => fail(), timeout);
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (token !== request.current) return;
          const { latitude, longitude } = pos.coords;
          pickPoint({ lat: latitude, lng: longitude });
          showToast(t('location_point_set'), 'success');
        },
        error => fail(error.code === 1),
        { timeout },
      );
    } catch {
      fail();
    }
  }

  function reset() {
    setCoords(null);
  }

  return { coords, locating, handleUseLocation, setCoords, pickPoint, cancelLocation, districtGuess, reset };
}
