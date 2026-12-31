import { useEffect, useRef } from 'react';
import maplibregl, { type GeoJSONSource, type Map as MlMap, type MapGeoJSONFeature } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAtlas } from '../lib/store';
import type { CityConfig, Selection } from '../lib/types';
import { applyMode } from './modes';
import { EMPTY_FC, INTERACTIVE_LAYERS, buildStyle } from './style';
import { useMap, useSetMap } from './MapProvider';

const INTRO_VIEW = { center: [84, 23] as [number, number], zoom: 1.3, pitch: 0, bearing: 0 };

function featureToSelection(f: MapGeoJSONFeature, lngLat: maplibregl.LngLat): Selection | null {
  const p = f.properties || {};
  switch (f.layer.id) {
    case 'facilities-circle':
      return { kind: 'facility', id: Number(p.facility_id), lon: lngLat.lng, lat: lngLat.lat, name: p.name };
    case 'atlas-buildings':
      return { kind: 'building', id: Number(f.id), lon: lngLat.lng, lat: lngLat.lat, name: p.name || null };
    case 'atlas-roads-hit':
      return { kind: 'road', id: Number(f.id), lon: lngLat.lng, lat: lngLat.lat, name: p.name || null };
    case 'zones-fill':
      return { kind: 'zone', id: Number(p.zone_id), lon: lngLat.lng, lat: lngLat.lat, name: p.area_name };
    default:
      return null;
  }
}

export default function MapCanvas({ city }: { city: CityConfig }) {
  const container = useRef<HTMLDivElement>(null);
  const setMap = useSetMap();
  const map = useMap();
  const s = useAtlas();
  const prev = useRef<{ zones: number[]; segs: number[]; closed: number[]; overlay: number[]; sel: Selection | null }>(
    { zones: [], segs: [], closed: [], overlay: [], sel: null });

  // ------------------------------------------------------------------ create map once
  useEffect(() => {
    if (!container.current) return;
    const introDone = useAtlas.getState().introDone;
    const v = introDone ? city.views.default : INTRO_VIEW;
    const m = new maplibregl.Map({
      container: container.current,
      style: buildStyle(city),
      center: v.center, zoom: v.zoom, pitch: v.pitch, bearing: v.bearing,
      maxPitch: 78,
      attributionControl: { compact: true },
      canvasContextAttributes: { antialias: true },
    });
    // The style (and every source object) exists after 'style.load'; tiles keep streaming in after that.
    m.once('style.load', () => setMap(m));
    m.once('load', () => {
      // Keep attribution available behind its (i) button instead of a full-width text strip.
      container.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    });
    if (import.meta.env.DEV) (window as unknown as { __atlasMap: MlMap }).__atlasMap = m;
    m.on('error', (e) => {
      const src = (e as unknown as { sourceId?: string }).sourceId;
      if (src === 'ofm') useAtlas.getState().setBasemapError(true);
      console.error('[map]', src ?? '', e.error?.message ?? e);
    });
    return () => {
      setMap(null);
      m.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------------ interactions
  useEffect(() => {
    if (!map) return;
    const onClick = (e: maplibregl.MapMouseEvent) => {
      const st = useAtlas.getState();
      if (st.simTool === 'road_closure') {
        const f = map.queryRenderedFeatures(e.point, { layers: ['atlas-roads-hit'] })[0];
        if (f && f.id !== undefined) st.toggleClosure(Number(f.id));
        return;
      }
      if (st.simTool === 'new_facility') {
        st.setPlacement({ lon: e.lngLat.lng, lat: e.lngLat.lat });
        return;
      }
      if (st.simTool === 'draw') {
        st.addDrawPoint([e.lngLat.lng, e.lngLat.lat]);
        return;
      }
      const layers = INTERACTIVE_LAYERS.filter((l) => map.getLayer(l) && map.getLayoutProperty(l, 'visibility') !== 'none');
      const feats = map.queryRenderedFeatures(e.point, { layers });
      const ordered = INTERACTIVE_LAYERS.map((l) => feats.find((f) => f.layer.id === l)).filter(Boolean) as MapGeoJSONFeature[];
      const sel = ordered.length ? featureToSelection(ordered[0], e.lngLat) : null;
      st.select(sel ?? { kind: 'point', lon: e.lngLat.lng, lat: e.lngLat.lat });
    };
    const onMove = (e: maplibregl.MapMouseEvent) => {
      const tool = useAtlas.getState().simTool;
      const layers = tool === 'road_closure' ? ['atlas-roads-hit'] : INTERACTIVE_LAYERS.filter((l) => map.getLayer(l) && map.getLayoutProperty(l, 'visibility') !== 'none');
      const hit = map.queryRenderedFeatures(e.point, { layers }).length > 0;
      map.getCanvas().style.cursor = tool === 'new_facility' || tool === 'draw' ? 'crosshair' : hit ? 'pointer' : '';
    };
    map.on('click', onClick);
    map.on('mousemove', onMove);
    return () => {
      map.off('click', onClick);
      map.off('mousemove', onMove);
    };
  }, [map]);

  // ------------------------------------------------------------------ mode / layers / 3D
  useEffect(() => {
    if (!map) return;
    applyMode(map, { mode: s.mapMode, is3D: s.is3D, layers: s.layers, floodView: s.floodView, accessType: s.accessType,
      overlay: s.zoneOverlay, intro: !s.introDone });
  }, [map, s.mapMode, s.is3D, s.layers, s.floodView, s.accessType, s.zoneOverlay, s.introDone]);

  // ------------------------------------------------------------------ synthetic traffic feature-state
  const traffic = useQuery({
    queryKey: ['traffic', s.trafficHour, s.trafficWeekend],
    queryFn: () => api.traffic(s.trafficHour, s.trafficWeekend),
    enabled: !!map && s.mapMode === 'traffic',
    staleTime: Infinity,
  });
  useEffect(() => {
    if (!map || !traffic.data?.segments) return;
    const { id, level } = traffic.data.segments as { id: number[]; level: number[] };
    for (let i = 0; i < id.length; i += 1) map.setFeatureState({ source: 'atlas', sourceLayer: 'roads', id: id[i] }, { level: level[i] });
  }, [map, traffic.data]);

  // ------------------------------------------------------------------ zone highlights
  useEffect(() => {
    if (!map) return;
    for (const id of prev.current.zones) map.removeFeatureState({ source: 'zones', id }, 'hl');
    const ids = s.highlightZones?.ids ?? [];
    for (const id of ids) map.setFeatureState({ source: 'zones', id }, { hl: s.highlightZones?.style });
    prev.current.zones = ids;
  }, [map, s.highlightZones]);

  useEffect(() => {
    if (!map) return;
    for (const id of prev.current.overlay) map.removeFeatureState({ source: 'zones', id }, 'sim');
    const entries = Object.entries(s.zoneOverlay?.classes ?? {});
    for (const [id, c] of entries) map.setFeatureState({ source: 'zones', id: Number(id) }, { sim: c });
    prev.current.overlay = entries.map(([id]) => Number(id));
  }, [map, s.zoneOverlay]);

  // ------------------------------------------------------------------ road highlights & closures
  useEffect(() => {
    if (!map) return;
    for (const id of prev.current.segs) map.removeFeatureState({ source: 'atlas', sourceLayer: 'roads', id }, 'hl');
    for (const id of s.highlightSegments) map.setFeatureState({ source: 'atlas', sourceLayer: 'roads', id }, { hl: true });
    prev.current.segs = s.highlightSegments;
  }, [map, s.highlightSegments]);

  useEffect(() => {
    if (!map) return;
    for (const id of prev.current.closed) map.removeFeatureState({ source: 'atlas', sourceLayer: 'roads', id }, 'closed');
    const ids = s.module === 'simulation' ? s.closureIds : [];  // the selection persists, the highlight is Lab-only
    for (const id of ids) map.setFeatureState({ source: 'atlas', sourceLayer: 'roads', id }, { closed: true });
    prev.current.closed = ids;
  }, [map, s.closureIds, s.module]);

  // ------------------------------------------------------------------ selection highlight
  useEffect(() => {
    if (!map) return;
    const clear = (sel: Selection | null) => {
      if (!sel || sel.id === undefined) return;
      const target = sel.kind === 'building' ? { source: 'atlas', sourceLayer: 'buildings', id: sel.id }
        : sel.kind === 'road' ? { source: 'atlas', sourceLayer: 'roads', id: sel.id }
          : sel.kind === 'facility' ? { source: 'facilities', id: sel.id }
            : sel.kind === 'zone' ? { source: 'zones', id: sel.id } : null;
      return target;
    };
    const old = clear(prev.current.sel);
    if (old) {
      if (prev.current.sel?.kind === 'zone') map.removeFeatureState(old, 'hl');
      else map.removeFeatureState(old, 'selected');
    }
    const next = clear(s.selection);
    if (next) {
      if (s.selection?.kind === 'zone') map.setFeatureState(next, { hl: 'selected' });
      else map.setFeatureState(next, { selected: true });
    }
    prev.current.sel = s.selection;
  }, [map, s.selection]);

  // ------------------------------------------------------------------ GeoJSON overlays
  const setData = (m: MlMap, id: string, data: GeoJSON.FeatureCollection | GeoJSON.Feature) => (m.getSource(id) as GeoJSONSource | undefined)?.setData(data);
  useEffect(() => {
    if (!map) return;
    const toneColor = { cyan: '#19C5F0', amber: '#FFB547', red: '#FF5B68', green: '#45D6A5' };
    const items = [...s.markers];
    if (s.placement) items.push({ lon: s.placement.lon, lat: s.placement.lat, label: 'Hypothetical facility', tone: 'amber' });
    setData(map, 'markers', {
      type: 'FeatureCollection',
      features: items.map((m) => ({ type: 'Feature', properties: { label: m.label, color: toneColor[m.tone || 'cyan'] }, geometry: { type: 'Point', coordinates: [m.lon, m.lat] } })),
    });
  }, [map, s.markers, s.placement]);
  useEffect(() => {
    if (map) setData(map, 'routes', s.routes ?? EMPTY_FC);
  }, [map, s.routes]);
  useEffect(() => {
    if (map) setData(map, 'closed', s.closedGeo ?? EMPTY_FC);
  }, [map, s.closedGeo]);
  useEffect(() => {
    if (!map) return;
    const pts = s.drawPoints;
    const feats: GeoJSON.Feature[] = pts.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: p } }));
    if (pts.length >= 3) feats.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...pts, pts[0]]] } });
    else if (pts.length === 2) feats.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } });
    setData(map, 'draw', { type: 'FeatureCollection', features: feats });
  }, [map, s.drawPoints]);

  // ------------------------------------------------------------------ camera requests
  useEffect(() => {
    if (!map || !s.flyTarget) return;
    const t = s.flyTarget;
    map.flyTo({ center: t.center, zoom: t.zoom ?? Math.max(map.getZoom(), 14), pitch: t.pitch ?? (s.is3D ? 64 : 0),
      bearing: t.bearing ?? map.getBearing(), duration: s.reduceMotion ? 0 : t.duration ?? 1800, essential: true });
  }, [map, s.flyTarget]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!map) return;
    if (!useAtlas.getState().introDone) return;
    map.easeTo({ pitch: s.is3D ? 66 : 0, duration: s.reduceMotion ? 0 : 900 });
  }, [map, s.is3D]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={container} className="absolute inset-0" aria-label="3D map of the study area" role="application" />;
}
