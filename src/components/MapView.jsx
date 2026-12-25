import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LngLat,
  LngLatBounds,
  Map as GLMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Check,
  Crosshair,
  Disc3,
  ExternalLink,
  List,
  LocateFixed,
  MapPin,
  Moon,
  Play,
  RotateCcw,
  Search,
  Star,
  Sun,
  X,
} from 'lucide-react';
import { MACRO_BY_ID, getPlatformMeta, isSafeHttpUrl } from '../config.js';
import { normalizeForSearch } from '../csv-parser.js';
import { STATUS_TABS } from '../utils/catalog.js';
import {
  TILES_BOUNDS,
  buildOpenGta6MapUrl,
  buildOpenGta6TileUrl,
  lngLatToUnits,
  mapUnitsToGame,
  toMapZoom,
  unitsToLngLat,
} from '../utils/map-coords.js';
import {
  DISTRICT_LABELS,
  resolveItemMapPoint,
  spreadOverlappingPins,
} from '../utils/geocoder.js';
import { MACRO_PIN_COLORS, drawClusterSprite, drawPinSprite } from '../utils/map-sprites.js';
import { PlatformIcon } from './PlatformIcon.jsx';

setWorkerUrl(workerUrl);

const NIGHT_OCEAN = '#081326';
const DAY_OCEAN = '#549cb4';
const TILE_TEMPLATE_HOST = 'https://tile-proxy.invalid';

function precisionBadgeMeta(point) {
  if (!point) return { label: 'Sin ubicación en mapa', tone: 'none' };
  if (point.source === 'manual') return { label: `Pin manual · GX ${point.gx}, GY ${point.gy}`, tone: 'exact' };
  if (point.source === 'csv') return { label: `Coordenada CSV · GX ${point.gx}, GY ${point.gy}`, tone: 'exact' };
  if (point.precision === 'spot') return { label: `Lugar: ${point.label}`, tone: 'spot' };
  return { label: `Zona aprox.: ${point.label}`, tone: 'zone' };
}

/**
 * Vista interactiva GPS Leonida:
 * - Tiles WebP día/noche de Open GTA 6 Map (CC BY 4.0) sobre MapLibre GL
 * - Auto-Pin bilingüe automático + Pin Picker manual persistido en progress.json
 * - Sincronizado con filtros de Rueda GTA, búsqueda y estado de misiones
 */
export function MapView({
  store,
  entries,
  statusCounts,
  focusTarget,
  onClearFocusTarget,
  onSelectStatusTab,
  onOpenWheel,
  onOpenBriefing,
  onToggleDone,
  onToggleFavorite,
  onRefreshUi,
  notify,
}) {
  const mapHostRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const districtMarkersRef = useRef([]);
  const pickerItemRef = useRef(null);
  const setSelectedIdRef = useRef(null);
  const handlePickCoordinatesRef = useRef(null);

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');
  const [mapStyle, setMapStyle] = useState(() =>
    store.progress?.settings?.mapStyle === 'day' ? 'day' : 'night',
  );
  const [pinFilter, setPinFilter] = useState('mapped'); // 'mapped' | 'exact' | 'zone' | 'unmapped' | 'all'
  const [localQuery, setLocalQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [pickerItemId, setPickerItemId] = useState(null);
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [cursorGameCoords, setCursorGameCoords] = useState(null);

  const jeanBase = isSafeHttpUrl(store.progress?.settings?.jeanropkeUrl)
    ? store.progress.settings.jeanropkeUrl
    : 'https://jeanropke.github.io/GTAVIMap/';

  // Resolver coordenadas para todas las actividades que pasan los filtros globales
  const resolvedAll = useMemo(() => {
    const withPoints = entries.map((entry) => ({
      ...entry,
      point: resolveItemMapPoint(entry.item, entry.state),
    }));
    return spreadOverlappingPins(withPoints);
  }, [entries]);

  const pinStats = useMemo(() => {
    let mapped = 0;
    let exact = 0;
    let zone = 0;
    let unmapped = 0;
    for (const e of resolvedAll) {
      if (!e.point) {
        unmapped += 1;
      } else {
        mapped += 1;
        if (e.point.source === 'manual' || e.point.source === 'csv' || e.point.precision === 'spot') {
          exact += 1;
        } else {
          zone += 1;
        }
      }
    }
    return { total: resolvedAll.length, mapped, exact, zone, unmapped };
  }, [resolvedAll]);

  const sidebarEntries = useMemo(() => {
    const q = normalizeForSearch(localQuery.trim());
    return resolvedAll.filter((entry) => {
      if (pinFilter === 'mapped' && !entry.point) return false;
      if (pinFilter === 'exact' && (!entry.point || entry.point.precision === 'zone')) return false;
      if (pinFilter === 'zone' && (!entry.point || entry.point.precision !== 'zone')) return false;
      if (pinFilter === 'unmapped' && entry.point) return false;

      if (q) {
        const ptLabel = normalizeForSearch(entry.point?.label || '');
        if (!entry.item.searchBlob.includes(q) && !ptLabel.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [resolvedAll, pinFilter, localQuery]);

  const mappedFeatures = useMemo(() => {
    const sourceEntries =
      pinFilter === 'unmapped' ? resolvedAll : sidebarEntries;
    return sourceEntries
      .filter((e) => e.point)
      .map((entry) => {
        const color = MACRO_PIN_COLORS[entry.item.primaryMacro] || MACRO_PIN_COLORS.all;
        const status = entry.state.done ? 'done' : 'pending';
        const precision = entry.point.precision === 'zone' ? 'zone' : entry.point.source === 'manual' || entry.point.source === 'csv' ? 'exact' : 'spot';
        const isSel = selectedId === entry.item.idKey ? '1' : '0';
        const isFav = entry.state.favorite ? '1' : '0';
        const isMiss = /perdible/i.test(`${entry.item.notasNoPerder} ${entry.item.pasosDetallados}`) ? '1' : '0';

        return {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: unitsToLngLat(entry.displayX ?? entry.point.x, entry.displayY ?? entry.point.y),
          },
          properties: {
            idKey: entry.item.idKey,
            id: entry.item.id,
            color,
            icon: `pin|${entry.item.id}|${color}|${precision}|${status}|${isSel}|${isFav}|${isMiss}`,
          },
        };
      });
  }, [resolvedAll, sidebarEntries, pinFilter, selectedId]);

  const selectedEntry = useMemo(() => {
    if (!selectedId) return null;
    const hit = resolvedAll.find((e) => e.item.idKey === selectedId);
    if (hit) return hit;
    const rawItem = store.itemsById.get(selectedId);
    if (!rawItem) return null;
    const st = store.getItemState(selectedId);
    const pt = resolveItemMapPoint(rawItem, st);
    return { item: rawItem, state: st, point: pt, displayX: pt?.x, displayY: pt?.y };
  }, [selectedId, resolvedAll, store]);

  const pickerEntry = useMemo(() => {
    if (!pickerItemId) return null;
    const rawItem = store.itemsById.get(pickerItemId);
    return rawItem || null;
  }, [pickerItemId, store.itemsById]);

  const flyToUnits = (x, y, zoomLevel = 4) => {
    const map = mapInstanceRef.current;
    if (!map || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    map.flyTo({
      center: unitsToLngLat(x, y),
      zoom: Math.max(map.getZoom(), toMapZoom(zoomLevel)),
      duration: reduced ? 0 : 650,
    });
  };

  const resetCameraToLeonida = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bounds = new LngLatBounds(unitsToLngLat(245, 755), unitsToLngLat(610, 260));
    map.fitBounds(bounds, { padding: 36, duration: reduced ? 0 : 600 });
  };

  const handleSelectMission = (entry, { fly = true } = {}) => {
    setSelectedId(entry.item.idKey);
    if (fly && entry.point) {
      flyToUnits(entry.displayX ?? entry.point.x, entry.displayY ?? entry.point.y, 4);
    }
    if (window.innerWidth < 960) {
      setMobileListOpen(false);
    }
  };

  const handlePickCoordinates = (x, y) => {
    const targetId = pickerItemRef.current;
    if (!targetId) return;
    const { gx, gy } = mapUnitsToGame(x, y);
    const currentItem = store.itemsById.get(targetId);
    const prevAuto = currentItem ? resolveItemMapPoint(currentItem, { coords: null }) : null;
    store.setItemCoords(targetId, {
      x,
      y,
      gx,
      gy,
      label: prevAuto?.matchedName ? `Manual (${prevAuto.matchedName})` : 'Pin manual',
    });
    setPickerItemId(null);
    setSelectedId(targetId);
    if (pinFilter === 'unmapped') {
      setPinFilter('mapped');
    }
    onRefreshUi();
    notify(`📍 Pin exacto guardado para #${targetId} (GX ${gx}, GY ${gy}).`, 'success');
  };

  useEffect(() => {
    pickerItemRef.current = pickerItemId;
    setSelectedIdRef.current = setSelectedId;
    handlePickCoordinatesRef.current = handlePickCoordinates;
  });

  // Atender saltos desde Briefing / Consola hacia un pin o Pin Picker inmediato
  useEffect(() => {
    if (!focusTarget?.idKey) return;
    const rawItem = store.itemsById.get(focusTarget.idKey);
    if (!rawItem) {
      onClearFocusTarget?.();
      return;
    }
    setSelectedId(focusTarget.idKey);
    if (focusTarget.pickMode) {
      setPickerItemId(focusTarget.idKey);
      setMobileListOpen(false);
      notify(`Toca el mapa para fijar la posición exacta de #${rawItem.id}.`, 'info');
    } else {
      const pt = resolveItemMapPoint(rawItem, store.getItemState(rawItem.idKey));
      if (pt) {
        flyToUnits(pt.x, pt.y, 4.3);
      } else {
        setPickerItemId(focusTarget.idKey);
        notify(`#${rawItem.id} aún no tiene pin: toca el mapa para ubicarlo.`, 'info');
      }
    }
    onClearFocusTarget?.();
  }, [focusTarget, store, notify, onClearFocusTarget]);

  // Inicializar instancia única de MapLibre GL
  useEffect(() => {
    const host = mapHostRef.current;
    if (!host) return undefined;

    let map = null;
    let resizeObserver = null;

    const initialStyleName = mapStyle === 'day' ? 'day' : 'night';
    const initialBounds = new LngLatBounds(unitsToLngLat(245, 755), unitsToLngLat(610, 260));
    const tileBounds = [
      ...unitsToLngLat(TILES_BOUNDS.minX, TILES_BOUNDS.maxY),
      ...unitsToLngLat(TILES_BOUNDS.maxX, TILES_BOUNDS.minY),
    ];

    try {
      map = new GLMap({
        container: host,
        style: {
          version: 8,
          sources: {
            base: {
              type: 'raster',
              tiles: [`${TILE_TEMPLATE_HOST}/gtatile/${initialStyleName}/{z}/{x}/{y}`],
              tileSize: 512,
              minzoom: 3,
              maxzoom: 10,
              bounds: tileBounds,
            },
            pins: {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
              cluster: true,
              clusterMaxZoom: toMapZoom(2.4),
              clusterRadius: 42,
            },
          },
          layers: [
            {
              id: 'ocean-bg',
              type: 'background',
              paint: {
                'background-color': initialStyleName === 'day' ? DAY_OCEAN : NIGHT_OCEAN,
              },
            },
            {
              id: 'base',
              type: 'raster',
              source: 'base',
            },
            {
              id: 'clusters',
              type: 'symbol',
              source: 'pins',
              filter: ['has', 'point_count'],
              layout: {
                'icon-image': ['concat', 'cl|', ['to-string', ['get', 'point_count']]],
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              },
            },
            {
              id: 'pins',
              type: 'symbol',
              source: 'pins',
              filter: ['!', ['has', 'point_count']],
              layout: {
                'icon-image': ['get', 'icon'],
                'icon-anchor': 'bottom',
                'icon-offset': [0, 3],
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              },
            },
          ],
        },
        bounds: initialBounds,
        fitBoundsOptions: { padding: 36 },
        minZoom: toMapZoom(-1),
        maxZoom: toMapZoom(7),
        renderWorldCopies: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxPitch: 0,
        attributionControl: false,
        transformRequest: (url) => {
          const match = /\/gtatile\/(\w+)\/(\d+)\/(\d+)\/(\d+)$/.exec(url);
          if (!match) return undefined;
          return { url: buildOpenGta6TileUrl(match[1], +match[2], +match[3], +match[4]) };
        },
        transformCameraUpdate: ({ center, zoom }) => {
          const { x, y } = lngLatToUnits(center);
          const padX = (TILES_BOUNDS.maxX - TILES_BOUNDS.minX) * 0.25;
          const padY = (TILES_BOUNDS.maxY - TILES_BOUNDS.minY) * 0.25;
          const cx = Math.max(TILES_BOUNDS.minX - padX, Math.min(TILES_BOUNDS.maxX + padX, x));
          const cy = Math.max(TILES_BOUNDS.minY - padY, Math.min(TILES_BOUNDS.maxY + padY, y));
          const [lng, lat] = unitsToLngLat(cx, cy);
          return { center: new LngLat(lng, lat), zoom };
        },
      });

      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');

      map.setMissingStyleImageResolver((id) => {
        if (map.hasImage(id)) return;
        const parts = id.split('|');
        if (parts[0] === 'cl') {
          const count = Number(parts[1]) || 0;
          const { data, dpr } = drawClusterSprite(count);
          map.addImage(id, data, { pixelRatio: dpr });
        } else if (parts[0] === 'pin') {
          const [, idLabel, color, precision, status, selected, favorite, missable] = parts;
          const { data, dpr } = drawPinSprite({
            idLabel,
            color,
            precision,
            status,
            selected,
            favorite,
            missable,
          });
          map.addImage(id, data, { pixelRatio: dpr });
        }
      });

      // Etiquetas discretas de distritos en HTML sin dependencia de glyphs
      districtMarkersRef.current = DISTRICT_LABELS.map((d) => {
        const tag = document.createElement('div');
        tag.className = 'gps-district-tag mono';
        tag.textContent = d.name;
        return new Marker({ element: tag, anchor: 'center' })
          .setLngLat(unitsToLngLat(d.x, d.y))
          .addTo(map);
      });

      map.on('load', () => {
        mapInstanceRef.current = map;
        setMapReady(true);
      });

      map.on('mousemove', (e) => {
        const units = lngLatToUnits(e.lngLat);
        setCursorGameCoords(mapUnitsToGame(units.x, units.y));
      });

      map.on('mouseenter', 'pins', () => {
        if (!pickerItemRef.current) map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'pins', () => {
        if (!pickerItemRef.current) map.getCanvas().style.cursor = '';
      });
      map.on('mouseenter', 'clusters', () => {
        if (!pickerItemRef.current) map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'clusters', () => {
        if (!pickerItemRef.current) map.getCanvas().style.cursor = '';
      });

      map.on('click', (e) => {
        if (pickerItemRef.current) {
          const units = lngLatToUnits(e.lngLat);
          handlePickCoordinatesRef.current?.(units.x, units.y);
          return;
        }

        const pinFeatures = map.queryRenderedFeatures(e.point, { layers: ['pins'] });
        if (pinFeatures.length > 0) {
          const idKey = pinFeatures[0].properties?.idKey;
          if (idKey) setSelectedIdRef.current?.(String(idKey));
          return;
        }

        const clusterFeatures = map.queryRenderedFeatures(e.point, { layers: ['clusters'] });
        if (clusterFeatures.length > 0) {
          const clusterId = clusterFeatures[0].properties?.cluster_id;
          const src = map.getSource('pins');
          src?.getClusterExpansionZoom(clusterId).then((zoom) => {
            map.easeTo({
              center: clusterFeatures[0].geometry.coordinates,
              zoom: Math.min(zoom + 0.5, toMapZoom(5)),
              duration: 420,
            });
          });
        }
      });

      resizeObserver = new ResizeObserver(() => {
        map?.resize();
      });
      resizeObserver.observe(host);
    } catch (err) {
      setMapError(err?.message || 'No se pudo inicializar el motor WebGL del mapa.');
    }

    return () => {
      resizeObserver?.disconnect();
      for (const mk of districtMarkersRef.current) {
        mk.remove();
      }
      districtMarkersRef.current = [];
      mapInstanceRef.current = null;
      map?.remove();
    };
  }, []);

  // Actualizar puntos GeoJSON cuando cambian filtros, selecciones o pines manuales
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('pins');
    if (src) {
      src.setData({ type: 'FeatureCollection', features: mappedFeatures });
    }
  }, [mapReady, mappedFeatures]);

  // Cambiar capa visual Noche <-> Día sin reconstruir el mapa
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;
    const styleKey = mapStyle === 'day' ? 'day' : 'night';
    const src = map.getSource('base');
    if (src && typeof src.setTiles === 'function') {
      src.setTiles([`${TILE_TEMPLATE_HOST}/gtatile/${styleKey}/{z}/{x}/{y}`]);
    }
    if (map.getLayer('ocean-bg')) {
      map.setPaintProperty('ocean-bg', 'background-color', styleKey === 'day' ? DAY_OCEAN : NIGHT_OCEAN);
    }
  }, [mapReady, mapStyle]);

  const activeMacroMeta = MACRO_BY_ID[store.filters.macro] || MACRO_BY_ID.all;
  const selMacroMeta = selectedEntry
    ? MACRO_BY_ID[selectedEntry.item.primaryMacro] || MACRO_BY_ID.por_revisar
    : null;
  const selPlatformMeta = selectedEntry ? getPlatformMeta(selectedEntry.item) : null;
  const selPrecisionMeta = selectedEntry ? precisionBadgeMeta(selectedEntry.point) : null;

  return (
    <section className="gps-view" aria-label="Mapa táctico GPS Leonida">
      {/* Barra superior del GPS: Estado, Rueda GTA, Tema Noche/Día y Coordenadas */}
      <div className="gps-toolbar">
        <div className="whisper-tabs" role="tablist" aria-label="Filtrar pines por estado">
          {STATUS_TABS.map((tab) => {
            const active = store.filters.statusTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`whisper-tab ${active ? 'is-active' : ''}`}
                onClick={() => onSelectStatusTab(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="whisper-count mono">{statusCounts[tab.id] || 0}</span>
              </button>
            );
          })}
        </div>

        <div className="gps-toolbar-actions">
          <button
            type="button"
            className="whisper-wheel-pill"
            data-macro={activeMacroMeta.id}
            onClick={onOpenWheel}
          >
            <Disc3 size={14} className="station-disc-icon" aria-hidden="true" />
            <span>Rueda: {activeMacroMeta.label}</span>
          </button>

          <div className="lib-segmented" role="group" aria-label="Estilo del mapa base">
            <button
              type="button"
              className={`lib-seg-btn ${mapStyle === 'night' ? 'is-active' : ''}`}
              aria-pressed={mapStyle === 'night'}
              onClick={() => {
                setMapStyle('night');
                store.updateSettings({ mapStyle: 'night' });
              }}
              title="Mapa estilo Noche"
            >
              <Moon size={13} aria-hidden="true" />
              <span>Noche</span>
            </button>
            <button
              type="button"
              className={`lib-seg-btn ${mapStyle === 'day' ? 'is-active' : ''}`}
              aria-pressed={mapStyle === 'day'}
              onClick={() => {
                setMapStyle('day');
                store.updateSettings({ mapStyle: 'day' });
              }}
              title="Mapa estilo Día"
            >
              <Sun size={13} aria-hidden="true" />
              <span>Día</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={resetCameraToLeonida}
            title="Centrar toda la isla de Leonida"
          >
            <LocateFixed size={14} aria-hidden="true" />
            <span className="hide-sm">Re-encuadrar</span>
          </button>

          <button
            type="button"
            className="btn btn-sm gps-mobile-list-btn"
            aria-expanded={mobileListOpen}
            onClick={() => setMobileListOpen((v) => !v)}
          >
            <List size={14} aria-hidden="true" />
            <span>Lista ({sidebarEntries.length})</span>
          </button>
        </div>
      </div>

      {/* Layout responsivo Split View (Rail izquierdo + Canvas MapLibre derecho) */}
      <div className="gps-split-shell">
        <aside
          className={`gps-sidebar ${mobileListOpen ? 'is-open-mobile' : ''}`}
          aria-label="Lista de misiones en mapa"
        >
          <div className="gps-sidebar-head">
            <div className="gps-search-wrap">
              <Search size={14} className="lib-search-icon" aria-hidden="true" />
              <input
                type="search"
                className="gps-search-input"
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                placeholder="Buscar barrio, lugar, #ID..."
                aria-label="Filtrar lista del mapa"
              />
            </div>

            <div className="gps-pin-filters" role="group" aria-label="Precisión de pines">
              {[
                { id: 'mapped', label: `Con pin (${pinStats.mapped})` },
                { id: 'exact', label: `Exactos (${pinStats.exact})` },
                { id: 'zone', label: `Zona ~ (${pinStats.zone})` },
                { id: 'unmapped', label: `Sin pin (${pinStats.unmapped})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  className={`gps-filter-pill ${pinFilter === pill.id ? 'is-active' : ''}`}
                  aria-pressed={pinFilter === pill.id}
                  onClick={() => setPinFilter(pill.id)}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="gps-mission-list">
            {sidebarEntries.length === 0 ? (
              <div className="gps-empty-list">
                <p>No hay misiones en este filtro.</p>
              </div>
            ) : (
              sidebarEntries.map((entry) => {
                const isActive = selectedId === entry.item.idKey;
                const isPickingThis = pickerItemId === entry.item.idKey;
                const macro = MACRO_BY_ID[entry.item.primaryMacro] || MACRO_BY_ID.por_revisar;
                const badge = precisionBadgeMeta(entry.point);

                return (
                  <div
                    key={entry.item.idKey}
                    className={`gps-mission-row ${isActive ? 'is-active' : ''} ${entry.state.done ? 'is-done' : ''}`}
                  >
                    <button
                      type="button"
                      className="gps-mission-main-btn"
                      onClick={() => handleSelectMission(entry)}
                    >
                      <div className="gps-row-top">
                        <span className="ribbon-id mono">#{entry.item.id}</span>
                        <span className="gps-row-macro" data-macro={entry.item.primaryMacro}>
                          {macro.icon} {macro.label}
                        </span>
                        {entry.state.favorite && <span className="flag-dot is-fav">★</span>}
                        {entry.state.done && <span className="flag-dot is-done">✓</span>}
                      </div>
                      <strong className="gps-row-title">{entry.item.cleanTitle}</strong>
                      <span className={`gps-row-precision mono tone-${badge.tone}`}>
                        {badge.tone === 'zone' ? '~ ' : badge.tone === 'none' ? '○ ' : '● '}
                        {badge.label}
                      </span>
                    </button>

                    <button
                      type="button"
                      className={`gps-row-pick-btn ${isPickingThis ? 'is-picking' : ''}`}
                      title={entry.point ? 'Mover pin manualmente en el mapa' : 'Colocar pin manualmente'}
                      aria-label={`Fijar pin en mapa para #${entry.item.id}`}
                      onClick={() => {
                        setPickerItemId(isPickingThis ? null : entry.item.idKey);
                        setSelectedId(entry.item.idKey);
                        if (window.innerWidth < 960) setMobileListOpen(false);
                      }}
                    >
                      <Crosshair size={14} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Lienzo MapLibre GL + Overlays HUD */}
        <div className={`gps-canvas-stage ${pickerItemId ? 'is-picking' : ''}`}>
          <div
            ref={mapHostRef}
            className="gps-map-canvas"
            role="region"
            aria-label="Mapa interactivo de Leonida"
            tabIndex={0}
          />

          {mapError && (
            <div className="gps-error-overlay" role="alert">
              <strong>Mapa WebGL no disponible aquí</strong>
              <p>{mapError}</p>
            </div>
          )}

          {/* Banner superior cuando está activo el modo Pin Picker */}
          {pickerEntry && (
            <div className="gps-picker-banner" role="status">
              <div className="gps-picker-copy">
                <Crosshair size={16} aria-hidden="true" />
                <span>
                  Toca cualquier punto del mapa para fijar <strong>#{pickerEntry.id} · {pickerEntry.cleanTitle}</strong>
                </span>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPickerItemId(null)}
              >
                Cancelar
              </button>
            </div>
          )}

          {/* HUD superior derecho: Coordenadas del cursor + leyenda rápida */}
          {!pickerEntry && (
            <div className="gps-hud-overlay-top">
              {cursorGameCoords && (
                <div className="gps-coords-chip mono hide-sm">
                  GX {cursorGameCoords.gx} · GY {cursorGameCoords.gy}
                </div>
              )}
              <div className="gps-legend-chip mono">
                <span>● Exacto/Lugar</span>
                <span>◌ ~ Zona</span>
              </div>
            </div>
          )}

          {/* Tarjeta HUD flotante declarativa en React para el pin seleccionado */}
          {selectedEntry && (
            <article className="gps-inspector-card" aria-label={`Detalle rápido #${selectedEntry.item.id}`}>
              <div className="gps-inspector-head">
                <div className="gps-inspector-badges">
                  <span className="ribbon-id mono">#{selectedEntry.item.id}</span>
                  <span className="stage-station-badge" data-macro={selectedEntry.item.primaryMacro}>
                    <span>{selMacroMeta.icon}</span>
                    <span>{selMacroMeta.label}</span>
                  </span>
                  <span className={`gps-precision-tag mono tone-${selPrecisionMeta.tone}`}>
                    {selPrecisionMeta.label}
                  </span>
                </div>
                <button
                  type="button"
                  className="sys-icon-btn"
                  onClick={() => setSelectedId(null)}
                  aria-label="Cerrar tarjeta del pin"
                >
                  <X size={16} />
                </button>
              </div>

              <h2 className="gps-inspector-title">{selectedEntry.item.cleanTitle}</h2>

              {selectedEntry.item.ubicacionJeanropke && (
                <p className="gps-inspector-ubi">
                  <MapPin size={13} aria-hidden="true" />
                  <span>{selectedEntry.item.ubicacionJeanropke}</span>
                </p>
              )}

              <div className="gps-inspector-actions">
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => onOpenBriefing(selectedEntry.item.idKey)}
                >
                  <Play size={13} fill="currentColor" aria-hidden="true" />
                  Briefing
                </button>

                <button
                  type="button"
                  className={`btn btn-sm ${selectedEntry.state.done ? 'btn-teal' : ''}`}
                  onClick={() => onToggleDone(selectedEntry.item.idKey)}
                >
                  <Check size={13} aria-hidden="true" />
                  {selectedEntry.state.done ? 'Hecha' : 'Hecha'}
                </button>

                <button
                  type="button"
                  className={`btn btn-sm ${selectedEntry.state.favorite ? 'btn-amber-active' : ''}`}
                  onClick={() => onToggleFavorite(selectedEntry.item.idKey)}
                  aria-label="Favorita"
                >
                  <Star size={13} fill={selectedEntry.state.favorite ? 'currentColor' : 'none'} />
                </button>

                <button
                  type="button"
                  className={`btn btn-sm ${pickerItemId === selectedEntry.item.idKey ? 'btn-teal' : ''}`}
                  onClick={() =>
                    setPickerItemId(
                      pickerItemId === selectedEntry.item.idKey ? null : selectedEntry.item.idKey,
                    )
                  }
                >
                  <Crosshair size={13} aria-hidden="true" />
                  {pickerItemId === selectedEntry.item.idKey
                    ? 'Elige en mapa...'
                    : selectedEntry.point
                      ? 'Mover pin'
                      : 'Fijar pin'}
                </button>

                {selectedEntry.point?.source === 'manual' && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      store.clearItemCoords(selectedEntry.item.idKey);
                      onRefreshUi();
                      notify('Pin manual restaurado al Auto-Pin.', 'info');
                    }}
                    title="Volver al Auto-Pin automático"
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    Auto
                  </button>
                )}

                {selectedEntry.point && (
                  <a
                    href={buildOpenGta6MapUrl(selectedEntry.point.x, selectedEntry.point.y, 4, mapStyle)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm"
                  >
                    OpenMap ↗
                  </a>
                )}

                <a
                  href={jeanBase}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm"
                >
                  JeanRopke ↗
                </a>

                {selectedEntry.item.hasSafeUrl && selPlatformMeta && (
                  <a
                    href={selectedEntry.item.linkOriginal}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm"
                  >
                    <PlatformIcon kind={selPlatformMeta.kind} size={13} />
                    {selPlatformMeta.label}
                    <ExternalLink size={11} aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          )}

          {/* Atribución CC BY 4.0 requerida por la licencia de Open GTA 6 Map */}
          <div className="gps-attribution mono">
            Mapa base:{' '}
            <a
              href="https://github.com/fbritoferreira/gta6"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open GTA 6 Map (fbritoferreira)
            </a>{' '}
            ·{' '}
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noopener noreferrer"
            >
              CC BY 4.0
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
export default MapView;
