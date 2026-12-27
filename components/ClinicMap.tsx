'use client';
import { useEffect, useEffectEvent, useRef } from 'react';
import type { LeafletKeyboardEvent, PopupEvent } from 'leaflet';
import type { MappedVetClinic } from '../lib/types';
import { addMapTiles, mapGroupIcon, mapMarkerIcon } from '../lib/leafletMap';
import { clearZoom, groupPins } from '../lib/mapPinGroups';
import { useLanguage } from '../lib/i18n';

const UB_CENTER: [number, number] = [47.9184, 106.9177];
const ZOOM_BOTTOM_PADDING = 92;
/** From here on every clinic has its own pin, even two at one address. */
const UNGROUPED_ZOOM = 18;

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
  const markersRef = useRef(new Map<string, import('leaflet').Marker>());
  const syncing = useRef(false);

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
    for (const group of container.querySelectorAll<HTMLElement>('.map-group')) {
      group.setAttribute('aria-label', `${group.textContent} ${t('clinics_map_group')}`);
    }
  });

  /** Redraws only the pins whose grouping changed, so an open popup and the keyboard focus stay. */
  const drawPins = useEffectEvent(() => {
    const leaflet = leafletRef.current;
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!leaflet || !layer || !map) return;

    const zoom = map.getZoom();
    const selected = clinics.find((clinic) => clinic.id === selectedId);
    const groups = zoom >= UNGROUPED_ZOOM ? clinics.map(clinic => [clinic])
      : groupPins(clinics, ({ location }) => map.project([location.lat, location.lng], zoom), selected);
    const wanted = new Map(groups.map(group => [group.map(({ id }) => id).join(), group]));
    for (const [key, marker] of markersRef.current) {
      if (!wanted.has(key)) { layer.removeLayer(marker); markersRef.current.delete(key); }
    }
    for (const [key, group] of wanted) {
      if (markersRef.current.has(key)) continue;
      const marker = group.length > 1 ? groupMarker(leaflet, map, group, first => {
        // The circle is gone after zooming in; continue from the pin that took its place.
        for (const [ids, pin] of markersRef.current) if (ids.split(',').includes(first.id)) pin.getElement()?.focus({ preventScroll: true });
      }) : clinicMarker(leaflet, group[0], selectedId, onSelect && (id => {
        // Selection redraws the markers, so focus the replacement popup.
        focusPopupForClinic.current = id;
        onSelect(id);
      }), popupDimensions(map.getSize(), inDialog));
      markersRef.current.set(key, marker.addTo(layer));
    }
    syncControlLabels();
  });

  const syncMap = useEffectEvent(() => {
    const leaflet = leafletRef.current;
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!leaflet || !layer || !map) return;

    syncing.current = true;
    const selected = clinics.find((clinic) => clinic.id === selectedId);
    if (selected) {
      const zoom = clearZoom(clinics, selected, ({ location }, level) => map.project([location.lat, location.lng], level), Math.max(map.getZoom(), 13), UNGROUPED_ZOOM);
      map.setView([selected.location.lat, selected.location.lng], zoom, { animate: false });
    } else {
      const points = clinics.map(({ location }): [number, number] => [location.lat, location.lng]);
      if (userCoords) points.push(userCoords);
      if (points.length) map.fitBounds(points, { padding: [24, 24], maxZoom: 14, animate: false });
    }

    const focusSelectedPopup = focusPopupForClinic.current !== null && focusPopupForClinic.current === selectedId;
    focusPopupForClinic.current = null;
    layer.clearLayers();
    markersRef.current.clear();
    drawPins();
    if (userCoords) drawUserLocation(leaflet, layer, userCoords, popupDimensions(map.getSize(), inDialog), userLocationLabel);
    const selectedMarker = selected && markersRef.current.get(selected.id);
    if (selectedMarker) {
      selectedMarker.openPopup();
      if (focusSelectedPopup) focusPopupClose(selectedMarker);
    }
    syncing.current = false;
  });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return; let cancelled = false;
    let observer: ResizeObserver | undefined;
    const markers = markersRef.current;
    import('leaflet').then((leaflet) => {
      if (cancelled || !containerRef.current) return; leafletRef.current = leaflet;
      const map = leaflet.map(containerRef.current, { center: UB_CENTER, zoom: 11, scrollWheelZoom: false, zoomControl: false });
      addMapTiles(leaflet, map);
      leaflet.control.zoom({ position: inDialog ? 'bottomright' : 'topleft' }).addTo(map);
      map.on('popupopen', () => syncControlLabels());
      map.on('zoomend', () => { if (!syncing.current) drawPins(); });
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
    return () => { cancelled = true; observer?.disconnect(); markers.clear(); mapRef.current?.remove(); mapRef.current = null; layerRef.current = null; leafletRef.current = null; };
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
    .clinic-map :global(.map-group) { display:grid; place-items:center; color:#fff; background:var(--primary-dark); border:2px solid #fff; border-radius:50%; box-shadow:0 2px 8px rgba(23, 26, 43, .3); font:700 var(--text-base) var(--font-body); cursor:pointer; }
    .clinic-map :global(.map-group:focus-visible) { outline:3px solid var(--border-focus); outline-offset:2px; }
    @media (max-width:1100px) { .clinic-map { height:min(clamp(20rem,42vw,32rem),calc(100dvh - 8rem)); border-radius:var(--r-md); } }
  `}</style></div>;
}

type Leaflet = typeof import('leaflet');
type Marker = import('leaflet').Marker;

function focusPopupClose(marker: Marker) {
  marker.getPopup()?.getElement()?.querySelector<HTMLElement>('.leaflet-popup-close-button')?.focus({ preventScroll: true });
}

function clinicMarker(leaflet: Leaflet, clinic: MappedVetClinic, selectedId: string | null | undefined, onSelect: ((id: string) => void) | undefined, popupOptions: import('leaflet').PopupOptions): Marker {
  const marker = leaflet.marker([clinic.location.lat, clinic.location.lng], { icon: mapMarkerIcon(leaflet), alt: clinic.name });
  const popup = document.createElement('div');
  const title = document.createElement('strong'); title.textContent = clinic.name;
  const address = document.createElement('p'); address.textContent = clinic.address;
  const services = document.createElement('small'); services.textContent = clinic.services.join(', ');
  popup.append(title, address, services);
  marker.bindPopup(popup, popupOptions);
  const focusMarker = () => marker.getElement()?.focus({ preventScroll: true });
  marker.on('popupopen', ({ popup }: PopupEvent) => {
    // Run before Leaflet removes the focused close control.
    popup.getElement()?.querySelector('.leaflet-popup-close-button')?.addEventListener('click', focusMarker, true);
  });
  const handleMarkerActivation = () => {
    if (!marker.isPopupOpen()) return;
    if (onSelect && clinic.id !== selectedId) onSelect(clinic.id);
    else focusPopupClose(marker);
  };
  marker.on('click', handleMarkerActivation);
  marker.on('keypress', ({ originalEvent }: LeafletKeyboardEvent) => {
    if (originalEvent.key === 'Enter') handleMarkerActivation();
  });
  return marker;
}

function groupMarker(leaflet: Leaflet, map: import('leaflet').Map, group: MappedVetClinic[], onOpenedByKeyboard: (first: MappedVetClinic) => void): Marker {
  const { lat, lng } = group[0].location;
  const marker = leaflet.marker([lat, lng], { icon: mapGroupIcon(leaflet, group.length) });
  const open = () => {
    const bounds = leaflet.latLngBounds(group.map(({ location }): [number, number] => [location.lat, location.lng]));
    const zoom = Math.min(UNGROUPED_ZOOM, Math.max(map.getZoom() + 1, map.getBoundsZoom(bounds.pad(0.3))));
    map.setView(bounds.getCenter(), zoom, { animate: false });
  };
  marker.on('click', open);
  marker.on('keypress', ({ originalEvent }: LeafletKeyboardEvent) => {
    if (originalEvent.key === 'Enter') { open(); onOpenedByKeyboard(group[0]); }
  });
  return marker;
}

function drawUserLocation(leaflet: Leaflet, layer: ReturnType<Leaflet['layerGroup']>, userCoords: [number, number], popupOptions: import('leaflet').PopupOptions, label = 'Your location') {
  leaflet.circleMarker(userCoords, { radius: 7, color: '#625BF6', fillColor: '#625BF6', fillOpacity: .82, weight: 2 }).addTo(layer).bindPopup(label, popupOptions);
  leaflet.circle(userCoords, { radius: 2000, color: '#625BF6', fillColor: '#625BF6', fillOpacity: .05, weight: 1 }).addTo(layer);
}
