'use client';
import { useEffect, useEffectEvent, useRef } from 'react';
import type { LeafletKeyboardEvent, PopupEvent } from 'leaflet';
import type { MappedVetClinic } from '../lib/types';
import { addMapTiles, mapMarkerIcon } from '../lib/leafletMap';
import { useLanguage } from '../lib/i18n';

const UB_CENTER: [number, number] = [47.9184, 106.9177];
const ZOOM_BOTTOM_PADDING = 92;

function popupDimensions({ x, y }: { x: number; y: number }, inDialog: boolean): import('leaflet').PopupOptions {
  // Leaflet adds 46 px for content margins and wrapper padding, plus auto-pan padding.
  const bottomPadding = inDialog ? ZOOM_BOTTOM_PADDING : 5;
  return {
    maxWidth: Math.max(1, Math.min(300, x - 64)),
    minWidth: 1,
    maxHeight: Math.max(48, y - Math.max(80, bottomPadding + 48)),
    autoPanPaddingBottomRight: [5, bottomPadding],
  };
}

export default function ClinicMap({ clinics, selectedId, userCoords, onSelect, label, userLocationLabel, inDialog }: {
  clinics: MappedVetClinic[];
  selectedId?: string | null;
  userCoords?: [number, number] | null;
  onSelect?: (id: string) => void;
  label?: string;
  userLocationLabel?: string;
  inDialog: boolean;
}) {
  const { lang, t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null); const mapRef = useRef<ReturnType<typeof import('leaflet').map> | null>(null); const leafletRef = useRef<typeof import('leaflet') | null>(null); const layerRef = useRef<ReturnType<typeof import('leaflet').layerGroup> | null>(null);
  const focusPopupForClinic = useRef<string | null>(null);

  const syncControlLabels = useEffectEvent(() => {
    const container = containerRef.current;
    if (!container) return;

    // Leaflet creates the popup close button when the popup first opens.
    for (const [selector, label] of [
      ['.leaflet-control-zoom-in', t('clinics_map_zoom_in')],
      ['.leaflet-control-zoom-out', t('clinics_map_zoom_out')],
      ['.leaflet-popup-close-button', t('clinics_map_close_popup')],
    ]) {
      for (const control of container.querySelectorAll<HTMLElement>(selector)) {
        control.setAttribute('aria-label', label);
        control.title = label;
      }
    }
  });

  const syncMap = useEffectEvent(() => {
    const leaflet = leafletRef.current;
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!leaflet || !layer || !map) return;

    const selected = clinics.find((clinic) => clinic.id === selectedId);
    if (selected) {
      map.setView([selected.location.lat, selected.location.lng], Math.max(map.getZoom(), 13), { animate: false });
    } else {
      const points = clinics.map(({ location }): [number, number] => [location.lat, location.lng]);
      if (userCoords) points.push(userCoords);
      if (points.length) map.fitBounds(points, { padding: [24, 24], maxZoom: 14, animate: false });
    }

    const focusSelectedPopup = focusPopupForClinic.current !== null && focusPopupForClinic.current === selectedId;
    focusPopupForClinic.current = null;
    layer.clearLayers();
    renderMarkers(leaflet, layer, clinics, selectedId, onSelect && (id => {
      // Selection redraws the markers, so focus the replacement popup.
      focusPopupForClinic.current = id;
      onSelect(id);
    }), userCoords, popupDimensions(map.getSize(), inDialog), focusSelectedPopup, userLocationLabel);
  });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return; let cancelled = false;
    let observer: ResizeObserver | undefined;
    import('leaflet').then((leaflet) => {
      if (cancelled || !containerRef.current) return; leafletRef.current = leaflet;
      const map = leaflet.map(containerRef.current, { center: UB_CENTER, zoom: 11, scrollWheelZoom: false, zoomControl: false });
      addMapTiles(leaflet, map);
      leaflet.control.zoom({ position: inDialog ? 'bottomright' : 'topleft' }).addTo(map);
      map.on('popupopen', () => syncControlLabels());
      syncControlLabels();
      const layer = leaflet.layerGroup().addTo(map); layerRef.current = layer; mapRef.current = map;
      map.on('resize', ({ newSize }) => {
        const options = popupDimensions(newSize, inDialog);
        layer.eachLayer(marker => {
          const popup = marker.getPopup();
          if (!popup) return;
          Object.assign(popup.options, options);
          popup.update();
        });
      });
      observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
      observer.observe(containerRef.current);
      syncMap();
    });
    return () => { cancelled = true; observer?.disconnect(); mapRef.current?.remove(); mapRef.current = null; layerRef.current = null; leafletRef.current = null; };
  }, [inDialog]);

  useEffect(() => {
    syncMap();
  }, [clinics, onSelect, selectedId, userCoords, userLocationLabel]);

  useEffect(() => {
    syncControlLabels();
  }, [lang]);

  return <div ref={containerRef} className="clinic-map" role="application" aria-label={label || 'Veterinary clinic map'}><style jsx>{`
    .clinic-map { width:100%; height:clamp(17rem,42vw,32rem); overflow:hidden; border:1px solid var(--line); border-radius:var(--r-lg); background:var(--surface-2); }
    .clinic-map :global(.leaflet-popup-content) { overflow-wrap:anywhere; }
    @media (max-width:1100px) { .clinic-map { height:min(clamp(20rem,42vw,32rem),calc(100dvh - 8rem)); border-radius:var(--r-md); } }
  `}</style></div>;
}

function renderMarkers(leaflet: typeof import('leaflet'), layer: ReturnType<typeof import('leaflet').layerGroup>, clinics: MappedVetClinic[], selectedId: string | null | undefined, onSelect: ((id: string) => void) | undefined, userCoords: [number, number] | null | undefined, popupOptions: import('leaflet').PopupOptions, focusSelectedPopup: boolean, userLocationLabel = 'Your location') {
  for (const clinic of clinics) {
    const marker = leaflet.marker([clinic.location.lat, clinic.location.lng], { icon: mapMarkerIcon(leaflet), alt: clinic.name }); const popup = document.createElement('div');
    const title = document.createElement('strong'); title.textContent = clinic.name; const address = document.createElement('p'); address.textContent = clinic.address; const services = document.createElement('small'); services.textContent = clinic.services.join(', ');
    popup.append(title, address, services);
    marker.bindPopup(popup, popupOptions);
    const focusMarker = () => marker.getElement()?.focus({ preventScroll: true });
    marker.on('popupopen', ({ popup }: PopupEvent) => {
      // Run before Leaflet removes the focused close control.
      popup.getElement()?.querySelector('.leaflet-popup-close-button')?.addEventListener('click', focusMarker, true);
    });
    const focusPopupClose = () => marker.getPopup()?.getElement()
      ?.querySelector<HTMLElement>('.leaflet-popup-close-button')?.focus({ preventScroll: true });
    const handleMarkerActivation = () => {
      if (!marker.isPopupOpen()) return;
      if (onSelect && clinic.id !== selectedId) onSelect(clinic.id);
      else focusPopupClose();
    };
    marker.on('click', handleMarkerActivation);
    marker.on('keypress', ({ originalEvent }: LeafletKeyboardEvent) => {
      if (originalEvent.key === 'Enter') handleMarkerActivation();
    });
    marker.addTo(layer);
    if (clinic.id === selectedId) {
      marker.openPopup();
      if (focusSelectedPopup) focusPopupClose();
    }
  }
  if (userCoords) {
    leaflet.circleMarker(userCoords, { radius: 7, color: '#625BF6', fillColor: '#625BF6', fillOpacity: .82, weight: 2 }).addTo(layer).bindPopup(userLocationLabel, popupOptions);
    leaflet.circle(userCoords, { radius: 2000, color: '#625BF6', fillColor: '#625BF6', fillOpacity: .05, weight: 1 }).addTo(layer);
  }
}
