import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Info,
  Layers,
  Link2,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minus,
  Navigation,
  Pause,
  Pentagon,
  Play,
  Plus,
  Radio,
  Ruler,
  Satellite,
  Save,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Undo2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { CATEGORY_META } from '../../data/machineCatalog';
import { usePlatform } from '../../context/PlatformContext';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import {
  connectJt808Gateway,
  fetchFlespiEg01gTelemetry,
  generateBsjActivationCommands,
  HK_MO_APN_PRESETS,
  type FlespiDeviceResult,
} from '../../services/eg01gTracker';
import { safeArray } from '../../services/storage';
import type { CompanyName, CustomPinType, EngineeringCategory, MachineAsset } from '../../types/domain';
import { calculateRouteSegments, exportRowsToCsv, getPolygonCentroid, triggerFileDownload } from '../../utils/geo';

const HK_CENTER: [number, number] = [22.352, 114.135];
const HK_ZOOM = 11;

const LANDSD_BASEMAP = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/{z}/{x}/{y}.png';
const LANDSD_IMAGERY = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/imagery/WGS84/{z}/{x}/{y}.png';
const LANDSD_LABEL_TC = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/label/hk/tc/WGS84/{z}/{x}/{y}.png';
const OSM_FALLBACK = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const DISTRICT_VIEWS: { label: string; center: [number, number]; zoom: number }[] = [
  { label: '全港', center: HK_CENTER, zoom: 11 },
  { label: '港島', center: [22.266, 114.185], zoom: 13 },
  { label: '九龍', center: [22.313, 114.192], zoom: 13 },
  { label: '新界東', center: [22.462, 114.155], zoom: 12 },
  { label: '新界西', center: [22.418, 114.018], zoom: 12 },
  { label: '大嶼山', center: [22.306, 113.942], zoom: 13 },
];

const CUSTOM_PIN_TYPES: { type: CustomPinType; label: string; badge: string; color: string }[] = [
  { type: 'hq', label: '駐場指揮部', badge: 'HQ', color: '#191919' },
  { type: 'fuel', label: '油庫 / 加油站', badge: '油', color: '#d95b00' },
  { type: 'workshop', label: '現場維修區', badge: '修', color: '#0082a8' },
  { type: 'crane-pad', label: '吊裝企位', badge: '吊', color: '#6d28d9' },
  { type: 'gate', label: '工地出入口', badge: '門', color: '#15803d' },
  { type: 'power', label: '臨時電源箱', badge: '電', color: '#ca8a04' },
  { type: 'hazard', label: '風險警示點', badge: '險', color: '#d92d20' },
  { type: 'material', label: '物料堆放區', badge: '料', color: '#4d4d4d' },
];

// Simulated EG01G route crossing OUT of and INTO P4001 (啟德 4C) geofence
const SIM_TRACKER_ROUTE: [number, number][] = [
  [22.3135, 114.2055], // Inside P4001
  [22.3144, 114.2068], // Near NE edge of P4001
  [22.3168, 114.2096], // Exited P4001 -> triggers 離開圍欄
  [22.3195, 114.2128], // Transit road
  [22.3172, 114.2088], // Returning
  [22.3142, 114.2062], // Re-entered P4001 -> triggers 進入圍欄
  [22.3128, 114.2046], // Inside P4001
];

export const EquipmentMapModule: React.FC = () => {
  const {
    machines,
    machineTypes,
    sites,
    trackers,
    geofenceLogs,
    customPins,
    companyFilter,
    eg01gConfig,
    setEg01gConfig,
    intent,
    clearIntent,
    navigateToMachineDetail,
    updateMachine,
    toggleMachineRepairStatus,
    recordMeterReadings,
    addSiteGeofence,
    updateSiteGeofence,
    deleteSiteGeofence,
    addCustomPin,
    updateCustomPin,
    deleteCustomPin,
    updateTrackerTelemetry,
    exportMapBackupJson,
    importMapBackupJson,
    pushToast,
  } = usePlatform();

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const labelLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const fenceLayerRef = useRef<L.LayerGroup | null>(null);
  const editLayerRef = useRef<L.LayerGroup | null>(null);
  const linkLayerRef = useRef<L.LayerGroup | null>(null);
  const pinLayerRef = useRef<L.LayerGroup | null>(null);
  const measureLayerRef = useRef<L.LayerGroup | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  const [zoomLevel, setZoomLevel] = useState(HK_ZOOM);
  const [basemapMode, setBasemapMode] = useState<'basemap' | 'imagery'>('basemap');
  const [showTcLabel, setShowTcLabel] = useState(true);
  const [tileFallbackActive, setTileFallbackActive] = useState(false);
  const [leftOpen, setLeftOpen] = useState(true);
  const [leftTab, setLeftTab] = useState<'filter' | 'fence'>('filter');
  const [openAccordion, setOpenAccordion] = useState<EngineeringCategory | null>('BP');

  const [search, setSearch] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<Set<EngineeringCategory>>(
    () => new Set(['BP', 'DTH', 'SI', 'General'])
  );
  const [selectedTypeId, setSelectedTypeId] = useState<string>('all');
  const [onlyRepair, setOnlyRepair] = useState(false);
  const [showFences, setShowFences] = useState(true);
  const [showTrackers, setShowTrackers] = useState(true);
  const [showLinkedLines, setShowLinkedLines] = useState(true);

  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
  const [drawerGaugeInput, setDrawerGaugeInput] = useState('');
  const [drawerRemarks, setDrawerRemarks] = useState('');
  const [newLinkCode, setNewLinkCode] = useState('');

  const [mapRuntimeError, setMapRuntimeError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [pinPaletteOpen, setPinPaletteOpen] = useState(false);

  // Interactive Map Tool States (Stage 2C)
  const [placingPinType, setPlacingPinType] = useState<CustomPinType | null>(null);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<[number, number][]>([]);
  const [drawFenceMode, setDrawFenceMode] = useState(false);
  const [drawFencePoints, setDrawFencePoints] = useState<[number, number][]>([]);
  const [newFenceCode, setNewFenceCode] = useState('');
  const [newFenceName, setNewFenceName] = useState('');
  const [newFenceCompany, setNewFenceCompany] = useState<CompanyName>('建榮');
  const [editingFenceId, setEditingFenceId] = useState<string | null>(null);

  // BSJ HW-EG01G Runtime State (Stage 2C)
  const [flespiTesting, setFlespiTesting] = useState(false);
  const [flespiResult, setFlespiResult] = useState<FlespiDeviceResult | null>(null);
  const [flespiPolling, setFlespiPolling] = useState(false);
  const [jt808Connected, setJt808Connected] = useState(false);
  const [jt808StatusText, setJt808StatusText] = useState('尚未連線（可執行 npm run gateway:jt808 啟動本機 TCP 6688 閘道）');
  const jt808DisconnectRef = useRef<(() => void) | null>(null);
  const [simRunning, setSimRunning] = useState(false);
  const simStepRef = useRef(0);

  // Mobile bottom sheet state (<768px)
  const [mobileTab, setMobileTab] = useState<'overview' | 'filter' | 'eg01g'>('overview');
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const selectedMachine = useMemo(
    () => (selectedMachineId ? machines.find((m) => m.id === selectedMachineId) || null : null),
    [machines, selectedMachineId]
  );

  // Keep drawer inputs synced when switching selected machine; auto-collapse left filter on narrow desktop
  useEffect(() => {
    if (selectedMachine) {
      setDrawerGaugeInput(String(selectedMachine.lastGaugeReading + 8));
      setDrawerRemarks(selectedMachine.remarks || '');
      setNewLinkCode('');
      if (typeof window !== 'undefined' && window.innerWidth < 1200) {
        setLeftOpen(false);
      }
    }
  }, [selectedMachine?.id, selectedMachine?.lastGaugeReading]);

  // Cross-module navigation intent: locate specific machine on map
  useEffect(() => {
    if (intent.mapMachineId) {
      const target = machines.find((m) => m.id === intent.mapMachineId);
      if (target) {
        setSelectedMachineId(target.id);
        mapRef.current?.flyTo([target.lat, target.lng], 16, { duration: 0.7 });
      }
      clearIntent('mapMachineId');
    }
  }, [intent.mapMachineId, machines, clearIntent]);

  // Refs for map click handler so it never needs re-binding on state changes
  const mapClickStateRef = useRef({ placingPinType, measureMode, drawFenceMode });
  mapClickStateRef.current = { placingPinType, measureMode, drawFenceMode };

  const filteredMachines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return machines.filter((m) => {
      if (companyFilter !== '全部' && m.company !== companyFilter) return false;
      if (!selectedCategories.has(m.category)) return false;
      if (selectedTypeId !== 'all' && m.typeId !== selectedTypeId) return false;
      if (onlyRepair && m.status !== '維修中') return false;
      if (
        q &&
        !m.code.toLowerCase().includes(q) &&
        !m.typeName.toLowerCase().includes(q) &&
        !m.siteName.toLowerCase().includes(q) &&
        !m.model.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [machines, companyFilter, selectedCategories, selectedTypeId, onlyRepair, search]);

  const countsByType = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of machines) {
      if (companyFilter !== '全部' && m.company !== companyFilter) continue;
      map[m.typeId] = (map[m.typeId] || 0) + 1;
    }
    return map;
  }, [machines, companyFilter]);

  const overviewStats = useMemo(() => {
    const total = filteredMachines.length;
    const repair = filteredMachines.filter((m) => m.status === '維修中').length;
    const certWarn = filteredMachines.filter((m) => m.compliance !== '合規').length;
    return { total, active: total - repair, repair, certWarn };
  }, [filteredMachines]);

  // 1) Initialize Leaflet Map with HK LandsD WGS84 Tiles (NO crossOrigin: true)
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    try {
      const map = L.map(mapContainerRef.current, {
        center: HK_CENTER,
        zoom: HK_ZOOM,
        minZoom: 10,
        maxZoom: 20,
        zoomControl: false,
        attributionControl: false,
      });

      markersLayerRef.current = L.layerGroup().addTo(map);
      fenceLayerRef.current = L.layerGroup().addTo(map);
      editLayerRef.current = L.layerGroup().addTo(map);
      linkLayerRef.current = L.layerGroup().addTo(map);
      pinLayerRef.current = L.layerGroup().addTo(map);
      measureLayerRef.current = L.layerGroup().addTo(map);

      map.on('zoomend', () => setZoomLevel(map.getZoom()));
      map.on('click', (ev: L.LeafletMouseEvent) => {
        const { placingPinType: pType, measureMode: mMode, drawFenceMode: dMode } = mapClickStateRef.current;
        const lat = Number(ev.latlng.lat.toFixed(6));
        const lng = Number(ev.latlng.lng.toFixed(6));
        if (dMode) {
          setDrawFencePoints((prev) => [...prev, [lat, lng]]);
          return;
        }
        if (mMode) {
          setMeasurePoints((prev) => [...prev, [lat, lng]]);
          return;
        }
        if (pType) {
          const meta = CUSTOM_PIN_TYPES.find((c) => c.type === pType) || CUSTOM_PIN_TYPES[0];
          addCustomPin({
            id: `pin-${Date.now()}`,
            type: pType,
            label: meta.label,
            note: `放置於 ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
            lat,
            lng,
          });
          setPlacingPinType(null);
          pushToast(`已放置「${meta.label}」，可直接拖曳標記微調位置`, 'signal');
        }
      });
      mapRef.current = map;

      const resizeTimer = window.setTimeout(() => map.invalidateSize(), 120);
      let ro: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
        ro = new ResizeObserver(() => map.invalidateSize());
        ro.observe(mapContainerRef.current);
      }
      return () => {
        window.clearTimeout(resizeTimer);
        ro?.disconnect();
        baseLayerRef.current = null;
        labelLayerRef.current = null;
        markersLayerRef.current = null;
        fenceLayerRef.current = null;
        editLayerRef.current = null;
        linkLayerRef.current = null;
        pinLayerRef.current = null;
        measureLayerRef.current = null;
        map.remove();
        mapRef.current = null;
      };
    } catch (err) {
      console.error('[EquipmentMapModule] Leaflet init error:', err);
      setMapRuntimeError(String(err));
    }
  }, []);

  // 2) Manage HK LandsD Basemap + TC Label + Automatic tileerror Fallback
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    try {
      if (baseLayerRef.current && map.hasLayer(baseLayerRef.current)) {
        map.removeLayer(baseLayerRef.current);
      }
      if (labelLayerRef.current && map.hasLayer(labelLayerRef.current)) {
        map.removeLayer(labelLayerRef.current);
      }

      let errorCount = 0;
      const primaryUrl = tileFallbackActive
        ? OSM_FALLBACK
        : basemapMode === 'basemap'
          ? LANDSD_BASEMAP
          : LANDSD_IMAGERY;
      const baseLayer = L.tileLayer(primaryUrl, {
        minZoom: 10,
        maxZoom: 20,
        // Explicitly omit crossOrigin (do NOT set crossOrigin: true for HK LandsD API)
      });

      if (!tileFallbackActive) {
        baseLayer.on('tileerror', () => {
          errorCount += 1;
          if (errorCount === 4) {
            setTileFallbackActive(true);
          }
        });
      }

      baseLayer.addTo(map);
      baseLayerRef.current = baseLayer;

      if (showTcLabel && !tileFallbackActive) {
        const lblLayer = L.tileLayer(LANDSD_LABEL_TC, {
          minZoom: 10,
          maxZoom: 20,
          opacity: 0.96,
        });
        lblLayer.addTo(map);
        labelLayerRef.current = lblLayer;
      } else {
        labelLayerRef.current = null;
      }
    } catch (err) {
      console.error('[EquipmentMapModule] Tile layer error:', err);
      setMapRuntimeError(String(err));
    }
  }, [basemapMode, showTcLabel, tileFallbackActive]);

  // 3) Render Polygon Electronic Geofences + Draggable Vertex Editing & Drawing Preview
  useEffect(() => {
    const layer = fenceLayerRef.current;
    const editLayer = editLayerRef.current;
    if (!layer || !editLayer) return;
    try {
      layer.clearLayers();
      editLayer.clearLayers();

      if (showFences) {
        safeArray(sites).forEach((site) => {
          const isEditing = editingFenceId === site.id;
          const poly = L.polygon(site.polygon, {
            color: isEditing ? '#fffa00' : '#191919',
            weight: isEditing ? 3 : 2,
            dashArray: isEditing ? undefined : '6 4',
            fillColor: site.color,
            fillOpacity: isEditing ? 0.28 : 0.16,
          });
          poly.bindTooltip(`${site.code} ${site.shortName} 電子圍欄${isEditing ? '（拖曳頂點編輯中）' : ''}`, {
            direction: 'center',
          });
          poly.addTo(layer);

          // Render draggable vertex handles when editing this fence
          if (isEditing) {
            site.polygon.forEach((pt, idx) => {
              const handleIcon = L.divIcon({
                html: `<div style="width:14px;height:14px;transform:translate(-50%,-50%);background:#fffa00;border:2px solid #191919;box-shadow:0 2px 6px rgba(0,0,0,0.5);cursor:move;"></div>`,
                className: 'leaflet-div-icon',
                iconSize: [0, 0],
              });
              const handle = L.marker([pt[0], pt[1]], { icon: handleIcon, draggable: true, zIndexOffset: 1200 });
              handle.on('dragend', () => {
                const pos = handle.getLatLng();
                const nextPoly = site.polygon.map((orig, i) =>
                  i === idx ? ([Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6))] as [number, number]) : orig
                );
                const [cLat, cLng] = getPolygonCentroid(nextPoly);
                updateSiteGeofence(site.id, { polygon: nextPoly, lat: cLat, lng: cLng });
              });
              handle.addTo(editLayer);
            });
          }
        });
      }

      // Live polygon preview while creating a new geofence
      if (drawFenceMode && drawFencePoints.length > 0) {
        if (drawFencePoints.length >= 3) {
          L.polygon(drawFencePoints, {
            color: '#fffa00',
            weight: 3,
            dashArray: '6 4',
            fillColor: '#fffa00',
            fillOpacity: 0.2,
          }).addTo(editLayer);
        } else if (drawFencePoints.length === 2) {
          L.polyline(drawFencePoints, { color: '#fffa00', weight: 3, dashArray: '6 4' }).addTo(editLayer);
        }
        drawFencePoints.forEach((pt, idx) => {
          const vIcon = L.divIcon({
            html: `<div style="transform:translate(-50%,-50%);width:20px;height:20px;display:grid;place-items:center;background:#191919;color:#fffa00;border:2px solid #fffa00;font-family:JetBrains Mono,monospace;font-size:10px;font-weight:700;">${idx + 1}</div>`,
            className: 'leaflet-div-icon',
            iconSize: [0, 0],
          });
          L.marker(pt, { icon: vIcon, zIndexOffset: 1250 }).addTo(editLayer);
        });
      }
    } catch (err) {
      setMapRuntimeError(String(err));
    }
  }, [sites, showFences, editingFenceId, drawFenceMode, drawFencePoints, updateSiteGeofence]);

  // 4) Render High-Contrast Zero-Overlap Markers (Site Cluster <14, Single Units >=14, EG01G Pulsing)
  useEffect(() => {
    const layer = markersLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    try {
      layer.clearLayers();

      if (zoomLevel < 14) {
        const bySite = new Map<string, MachineAsset[]>();
        for (const m of filteredMachines) {
          const arr = bySite.get(m.siteId) || [];
          arr.push(m);
          bySite.set(m.siteId, arr);
        }

        sites.forEach((site) => {
          const units = bySite.get(site.id) || [];
          if (units.length === 0) return;
          const repairN = units.filter((u) => u.status === '維修中').length;
          const alertN = units.filter((u) => u.compliance !== '合規').length;
          const statusParts: string[] = [];
          if (repairN > 0) statusParts.push(`修 ${repairN}`);
          if (alertN > 0) statusParts.push(`警 ${alertN}`);
          const subText = statusParts.length > 0 ? `${site.shortName} · ${statusParts.join(' / ')}` : `${site.shortName} · 全線正常`;

          const html = `
            <div class="ef-map-cluster">
              <div class="ef-map-cluster__pill">
                <span class="ef-map-cluster__code">${site.code}</span>
                <span class="ef-map-cluster__count">${units.length}</span>
              </div>
              <div class="ef-map-cluster__sub">${subText}</div>
            </div>
          `;
          const icon = L.divIcon({ html, className: 'leaflet-div-icon', iconSize: [0, 0] });
          const marker = L.marker([site.lat, site.lng], { icon });
          marker.on('click', () => {
            map.flyTo([site.lat, site.lng], 16, { duration: 0.65 });
          });
          marker.addTo(layer);
        });
      } else {
        filteredMachines.forEach((m) => {
          const isSel = selectedMachine?.id === m.id;
          const hasRedDot = m.status === '維修中' || m.compliance === '已過期';
          const html = `
            <div class="ef-map-unit ef-map-unit--${m.category} ${isSel ? 'is-selected' : ''}">
              ${m.code}
              ${hasRedDot ? '<span class="ef-map-unit__alert" aria-hidden="true"></span>' : ''}
            </div>
          `;
          const icon = L.divIcon({ html, className: 'leaflet-div-icon', iconSize: [0, 0] });
          const marker = L.marker([m.lat, m.lng], { icon, zIndexOffset: isSel ? 900 : 100 });
          marker.on('click', () => setSelectedMachineId(m.id));
          marker.addTo(layer);
        });
      }

      if (showTrackers) {
        safeArray(trackers).forEach((tr) => {
          const tamper = Boolean(tr.tamperAlert);
          const html = `
            <div class="ef-eg01g-wrap">
              <div class="ef-eg01g-dot ${tamper ? 'is-tamper' : ''}"></div>
              <div class="ef-eg01g-label ${tamper ? 'is-tamper' : ''}">
                ${tr.name} → ${tr.boundMachineCode} · ${tr.batteryPct}% · ${tr.speedKmh} km/h${tamper ? ' · 防拆警報!' : ''}
              </div>
            </div>
          `;
          const icon = L.divIcon({ html, className: 'leaflet-div-icon', iconSize: [0, 0] });
          const marker = L.marker([tr.lat + 0.00045, tr.lng + 0.00045], { icon, zIndexOffset: 1000 });
          marker.on('click', () => {
            const target = machines.find((x) => x.code === tr.boundMachineCode);
            if (target) {
              setSelectedMachineId(target.id);
              map.flyTo([tr.lat, tr.lng], 16, { duration: 0.6 });
            }
          });
          marker.addTo(layer);
        });
      }
    } catch (err) {
      setMapRuntimeError(String(err));
    }
  }, [filteredMachines, sites, trackers, zoomLevel, selectedMachine, showTrackers, machines]);

  // 5) Render 1-2-3 Linked Equipment Polylines when selected machine has linked assets
  useEffect(() => {
    const layer = linkLayerRef.current;
    if (!layer) return;
    try {
      layer.clearLayers();
      if (!showLinkedLines || !selectedMachine || !selectedMachine.linkedAssetCodes?.length) return;

      const pts: [number, number][] = [[selectedMachine.lat, selectedMachine.lng]];
      selectedMachine.linkedAssetCodes.forEach((code) => {
        const target = machines.find((m) => m.code === code);
        if (target) pts.push([target.lat, target.lng]);
      });
      if (pts.length > 1) {
        L.polyline(pts, { color: '#fffa00', weight: 4, dashArray: '8 6' }).addTo(layer);
      }
    } catch (err) {
      setMapRuntimeError(String(err));
    }
  }, [selectedMachine, showLinkedLines, machines]);

  // 6) Render 8-Type Draggable Custom Site Pins (dragend saves position + popup delete)
  useEffect(() => {
    const layer = pinLayerRef.current;
    if (!layer) return;
    try {
      layer.clearLayers();
      safeArray(customPins).forEach((pin) => {
        const meta = CUSTOM_PIN_TYPES.find((p) => p.type === pin.type) || CUSTOM_PIN_TYPES[0];
        const html = `
          <div style="transform:translate(-50%,-50%); display:inline-flex; align-items:center; gap:5px; padding:2px 8px 2px 4px; background:#ffffff; border:2px solid ${meta.color}; box-shadow:0 3px 10px rgba(0,0,0,0.3); white-space:nowrap;">
            <span style="padding:1px 5px; background:${meta.color}; color:#fffa00; font-family:JetBrains Mono,monospace; font-size:0.68rem; font-weight:700;">${meta.badge}</span>
            <span style="font-size:0.72rem; font-weight:700; color:#191919;">${pin.label}</span>
          </div>
        `;
        const icon = L.divIcon({ html, className: 'leaflet-div-icon', iconSize: [0, 0] });
        const m = L.marker([pin.lat, pin.lng], { icon, draggable: true });
        m.on('dragend', () => {
          const pos = m.getLatLng();
          updateCustomPin(pin.id, {
            lat: Number(pos.lat.toFixed(6)),
            lng: Number(pos.lng.toFixed(6)),
            note: `已移動至 ${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`,
          });
          pushToast(`已儲存「${pin.label}」最新座標`, 'protocol');
        });
        const popupDiv = document.createElement('div');
        popupDiv.style.fontFamily = 'var(--ef-font-sans, sans-serif)';
        popupDiv.style.fontSize = '12px';
        popupDiv.innerHTML = `<div style="font-weight:700;margin-bottom:3px;">${pin.label}</div><div style="color:#666;margin-bottom:6px;">${pin.note || ''}</div>`;
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = '移除此標記';
        delBtn.style.cssText = 'padding:3px 8px;background:#d92d20;color:#fff;border:none;cursor:pointer;font-size:11px;font-weight:700;';
        delBtn.onclick = () => {
          deleteCustomPin(pin.id);
          pushToast(`已移除工地標記「${pin.label}」`, 'protocol');
        };
        popupDiv.appendChild(delBtn);
        m.bindPopup(popupDiv);
        m.addTo(layer);
      });
    } catch (err) {
      setMapRuntimeError(String(err));
    }
  }, [customPins, updateCustomPin, deleteCustomPin, pushToast]);

  // 7) Render Multi-Segment Transport Distance Measurement Layer
  const routeMetrics = useMemo(() => calculateRouteSegments(measurePoints), [measurePoints]);

  useEffect(() => {
    const layer = measureLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (measurePoints.length === 0) return;

    if (measurePoints.length >= 2) {
      L.polyline(measurePoints, { color: '#00ffa2', weight: 4, dashArray: '8 5' }).addTo(layer);
      for (let i = 1; i < measurePoints.length; i++) {
        const a = measurePoints[i - 1];
        const b = measurePoints[i];
        const segKm = routeMetrics.segmentsKm[i - 1] ?? 0;
        const midLat = (a[0] + b[0]) / 2;
        const midLng = (a[1] + b[1]) / 2;
        const lbl = segKm < 1 ? `${Math.round(segKm * 1000)} m` : `${segKm.toFixed(2)} km`;
        const segIcon = L.divIcon({
          html: `<div style="transform:translate(-50%,-50%);padding:2px 6px;background:#131315;color:#00ffa2;border:1px solid #00ffa2;font-family:JetBrains Mono,monospace;font-size:11px;font-weight:700;white-space:nowrap;">段 ${i}: ${lbl}</div>`,
          className: 'leaflet-div-icon',
          iconSize: [0, 0],
        });
        L.marker([midLat, midLng], { icon: segIcon, interactive: false, zIndexOffset: 1100 }).addTo(layer);
      }
    }

    measurePoints.forEach((pt, idx) => {
      const dotIcon = L.divIcon({
        html: `<div style="transform:translate(-50%,-50%);width:18px;height:18px;border-radius:999px;background:#00ffa2;color:#131315;border:2px solid #131315;display:grid;place-items:center;font-family:JetBrains Mono,monospace;font-size:10px;font-weight:700;">${idx + 1}</div>`,
        className: 'leaflet-div-icon',
        iconSize: [0, 0],
      });
      L.marker(pt, { icon: dotIcon, interactive: false, zIndexOffset: 1150 }).addTo(layer);
    });
  }, [measurePoints, routeMetrics]);

  // 8) BSJ HW-EG01G Simulation Loop (moves tracker across P4001 fence boundary)
  useEffect(() => {
    if (!simRunning) return;
    const primaryTracker = trackers[0];
    if (!primaryTracker) return;
    const timer = window.setInterval(() => {
      simStepRef.current = (simStepRef.current + 1) % SIM_TRACKER_ROUTE.length;
      const [lat, lng] = SIM_TRACKER_ROUTE[simStepRef.current];
      const speedKmh = simStepRef.current === 0 || simStepRef.current === 6 ? 4 : 28;
      updateTrackerTelemetry(primaryTracker.deviceId, {
        lat,
        lng,
        speedKmh,
        connected: true,
        batteryPct: Math.max(45, primaryTracker.batteryPct - (simStepRef.current === 3 ? 1 : 0)),
      });
    }, 1800);
    return () => window.clearInterval(timer);
  }, [simRunning, trackers, updateTrackerTelemetry]);

  // 9) Optional flespi auto-polling
  useEffect(() => {
    if (!flespiPolling || eg01gConfig.mode !== 'flespi') return;
    const intervalMs = Math.max(5, eg01gConfig.pollIntervalSec || 10) * 1000;
    const timer = window.setInterval(() => {
      void handleTestFlespi(true);
    }, intervalMs);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flespiPolling, eg01gConfig.mode, eg01gConfig.flespiToken, eg01gConfig.flespiSelector, eg01gConfig.pollIntervalSec]);

  // Cleanup JT808 WebSocket on unmount
  useEffect(() => {
    return () => {
      jt808DisconnectRef.current?.();
    };
  }, []);

  const handleTestFlespi = async (silent = false) => {
    setFlespiTesting(true);
    try {
      const res = await fetchFlespiEg01gTelemetry(eg01gConfig.flespiToken, eg01gConfig.flespiSelector);
      setFlespiResult(res);
      if (res.ok && res.telemetry && trackers[0]) {
        updateTrackerTelemetry(trackers[0].deviceId, {
          ident: res.device?.ident || trackers[0].ident,
          name: res.device?.name || trackers[0].name,
          boundMachineCode: eg01gConfig.boundMachineCode || trackers[0].boundMachineCode,
          lat: res.telemetry.lat,
          lng: res.telemetry.lng,
          speedKmh: res.telemetry.speedKmh,
          batteryPct: res.telemetry.batteryPct,
          tamperAlert: res.telemetry.tamperAlert,
          connected: Boolean(res.device?.connected),
          lastUpdate: res.telemetry.timestamp,
        });
        if (!silent) {
          mapRef.current?.flyTo([res.telemetry.lat, res.telemetry.lng], 16, { duration: 0.7 });
          pushToast(`flespi 遙測同步成功：${res.device?.name}`, 'protocol');
        }
      } else if (!silent) {
        pushToast(res.statusText, res.ok ? 'protocol' : 'danger');
      }
    } finally {
      setFlespiTesting(false);
    }
  };

  const handleToggleJt808 = () => {
    if (jt808Connected) {
      jt808DisconnectRef.current?.();
      jt808DisconnectRef.current = null;
      setJt808Connected(false);
      setJt808StatusText('已中斷 JT808 閘道連線');
      return;
    }
    setJt808StatusText(`正在連線至 ${eg01gConfig.jt808WsUrl}…`);
    jt808DisconnectRef.current = connectJt808Gateway(eg01gConfig.jt808WsUrl, {
      onOpen: () => {
        setJt808Connected(true);
        setJt808StatusText(`已連線至 ${eg01gConfig.jt808WsUrl}（等待 TCP 6688 實機封包）`);
        pushToast('已連線至自架 JT808 TCP 6688 閘道', 'protocol');
      },
      onMessage: (msg) => {
        if (msg.type === 'status' && msg.message) {
          setJt808StatusText(msg.message);
        }
        if (msg.type === 'telemetry' && typeof msg.lat === 'number' && typeof msg.lng === 'number' && trackers[0]) {
          updateTrackerTelemetry(trackers[0].deviceId, {
            ident: msg.ident || trackers[0].ident,
            boundMachineCode: eg01gConfig.boundMachineCode || trackers[0].boundMachineCode,
            lat: msg.lat,
            lng: msg.lng,
            speedKmh: msg.speedKmh ?? 0,
            batteryPct: msg.batteryPct ?? trackers[0].batteryPct,
            tamperAlert: Boolean(msg.tamperAlert),
            connected: true,
            lastUpdate: msg.timestamp,
          });
          setJt808StatusText(`收到 JT808 0x0200 封包（${msg.ident || 'EG01G'}）· ${msg.lat.toFixed(5)}, ${msg.lng.toFixed(5)}`);
        }
      },
      onError: (errText) => {
        setJt808Connected(false);
        setJt808StatusText(errText);
      },
      onClose: () => {
        setJt808Connected(false);
      },
    });
  };

  const handleSaveNewFence = () => {
    if (drawFencePoints.length < 3) {
      pushToast('多邊形電子圍欄至少需要 3 個頂點', 'danger');
      return;
    }
    const code = newFenceCode.trim().toUpperCase() || `P40${sites.length + 11}`;
    const shortName = newFenceName.trim() || `自訂地盤 ${code}`;
    const [cLat, cLng] = getPolygonCentroid(drawFencePoints);
    addSiteGeofence({
      id: `site-custom-${Date.now()}`,
      code,
      name: `${shortName}（自建電子圍欄）`,
      shortName,
      district: '九龍',
      company: newFenceCompany,
      lat: cLat,
      lng: cLng,
      polygon: drawFencePoints,
      color: newFenceCompany === '建榮' ? '#fffa00' : newFenceCompany === '鑽達' ? '#d95b00' : '#0082a8',
    });
    setDrawFenceMode(false);
    setDrawFencePoints([]);
    setNewFenceCode('');
    setNewFenceName('');
  };

  const handleExportCsv = () => {
    const headers = ['機械編號', '機種', '類別', '廠商', '型號', '所屬公司', '目前位置', '累計機鐘', '運作狀態', '合規燈號', '掛載引擎', '緯度', '經度'];
    const rows = filteredMachines.map((m) => [
      m.code,
      m.typeName,
      m.category,
      m.brand,
      m.model,
      m.company,
      m.siteName,
      m.supportsMeter ? m.totalHours : '',
      m.status,
      m.compliance,
      m.mountedEngineCode || '',
      m.lat,
      m.lng,
    ]);
    const csv = exportRowsToCsv(headers, rows);
    triggerFileDownload(`hk-plant-map-fleet-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    pushToast(`已匯出 ${filteredMachines.length} 台篩選設備 CSV`, 'protocol');
  };

  const handleDrawerMeterUpdate = () => {
    if (!selectedMachine) return;
    if (!selectedMachine.supportsMeter) {
      pushToast(`${selectedMachine.code} 不支援機鐘記錄`, 'danger');
      return;
    }
    const val = Number(drawerGaugeInput);
    if (!Number.isFinite(val) || val < 0) {
      pushToast('請輸入有效非負錶面讀數', 'danger');
      return;
    }
    const res = recordMeterReadings([{ machineId: selectedMachine.id, newGauge: val, note: '於地圖點位抽屜即時更新' }]);
    if (res.recordedCount > 0) {
      pushToast(
        `${selectedMachine.code} 機鐘已更新${res.replacedCount > 0 ? '（自動判定換新錶）' : ''}${res.syncedEngineCount > 0 ? `，並同步引擎 ${selectedMachine.mountedEngineCode}` : ''}`,
        'signal'
      );
    }
  };

  const handleAddLinkedAsset = () => {
    if (!selectedMachine) return;
    const code = newLinkCode.trim().toUpperCase();
    if (!code) return;
    const exists = machines.find((m) => m.code.toUpperCase() === code);
    if (!exists) {
      pushToast(`找不到機械編號「${code}」`, 'danger');
      return;
    }
    if (exists.id === selectedMachine.id) return;
    const cur = safeArray<string>(selectedMachine.linkedAssetCodes);
    if (!cur.includes(exists.code)) {
      updateMachine(selectedMachine.id, { linkedAssetCodes: [...cur, exists.code] });
      pushToast(`已連線 ${selectedMachine.code} → ${exists.code}`, 'signal');
    }
    setNewLinkCode('');
  };

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      pushToast(`已複製指令：${cmd}`, 'protocol');
    } catch {
      pushToast(`請手動複製：${cmd}`, 'signal');
    }
  };

  const toggleCategory = (cat: EngineeringCategory) => {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const { configCmd: activationCmd, checkCmd } = generateBsjActivationCommands({
    uri: eg01gConfig.tcpHost,
    port: eg01gConfig.tcpPort,
    apn: eg01gConfig.apn,
  });
  const primaryTracker = trackers[0] || null;

  return (
    <div className="plt-map-stage">
      {mapRuntimeError && (
        <div style={{ position: 'absolute', top: 64, left: '50%', transform: 'translateX(-50%)', zIndex: 999, background: '#d92d20', color: '#fff', padding: '8px 14px', fontFamily: 'monospace', fontSize: 12 }}>
          MAP_ERR: {mapRuntimeError}
        </div>
      )}
      {/* 100% Full-Bleed Leaflet Canvas */}
      <div ref={mapContainerRef} className="plt-map-canvas" />

      {/* Desktop Top-Left Floating Re-open Toggle when Panel Collapsed */}
      {!leftOpen && (
        <button
          type="button"
          className="plt-map-left-toggle"
          onClick={() => setLeftOpen(true)}
        >
          <ChevronRight size={16} /> 篩選與電子圍欄
        </button>
      )}

      {/* Desktop Top-Left Collapsible Floating Filter & Geofence Panel */}
      <aside className={`plt-map-left ${leftOpen ? '' : 'is-collapsed'}`} aria-label="地圖篩選與電子圍欄面板">
        <div className="ef-chromabar" />
        <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--ef-border-default)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="ef-segmented" style={{ padding: 2 }}>
            <button type="button" className={`ef-segmented__item ${leftTab === 'filter' ? 'is-active' : ''}`} style={{ minHeight: 30, padding: '0 10px', fontSize: '0.76rem' }} onClick={() => setLeftTab('filter')}>
              設備篩選
            </button>
            <button type="button" className={`ef-segmented__item ${leftTab === 'fence' ? 'is-active' : ''}`} style={{ minHeight: 30, padding: '0 10px', fontSize: '0.76rem' }} onClick={() => setLeftTab('fence')}>
              電子圍欄 ({sites.length})
            </button>
          </div>
          <button type="button" className="ef-btn ef-btn--ghost ef-btn--sm" style={{ minHeight: 30, padding: '0 6px' }} onClick={() => setLeftOpen(false)} aria-label="收合篩選面板">
            <ChevronLeft size={16} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 12 }} className="plt-stack">
          {leftTab === 'filter' ? (
            <>
              {/* District Quick Jump */}
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ef-ink-muted)', marginBottom: 6 }}>香港分區快速跳轉</div>
                <div className="plt-row" style={{ gap: 5 }}>
                  {DISTRICT_VIEWS.map((d) => (
                    <button
                      key={d.label}
                      type="button"
                      className="plt-map-type-card"
                      style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                      onClick={() => mapRef.current?.flyTo(d.center, d.zoom, { duration: 0.6 })}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Search */}
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--ef-ink-muted)' }} />
                <input
                  type="search"
                  className="ef-input"
                  style={{ minHeight: 36, padding: '5px 10px 5px 30px', fontSize: '0.8rem' }}
                  placeholder="搜尋機號 (CC01 / SD-01) 或地盤..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              {/* Quick Layer Switches */}
              <div className="plt-row" style={{ justifyContent: 'space-between' }}>
                <label className="ef-switch ef-switch--sm">
                  <input type="checkbox" checked={onlyRepair} onChange={(e) => setOnlyRepair(e.target.checked)} />
                  <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
                  <span>僅看維修中</span>
                </label>
                <label className="ef-switch ef-switch--sm">
                  <input type="checkbox" checked={showTrackers} onChange={(e) => setShowTrackers(e.target.checked)} />
                  <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
                  <span>顯示 EG01G</span>
                </label>
              </div>

              {/* Engineering Category Accordion + 2-Column Machine Type Cards */}
              <div className="plt-stack" style={{ gap: 8 }}>
                {(['BP', 'DTH', 'SI', 'General'] as EngineeringCategory[]).map((cat) => {
                  const types = machineTypes.filter((t) => t.category === cat);
                  const isOpen = openAccordion === cat;
                  const checked = selectedCategories.has(cat);
                  return (
                    <div key={cat} style={{ border: '1px solid var(--ef-border-default)', background: 'var(--ef-bg-surface)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 10px' }}>
                        <label className="plt-row" style={{ gap: 7, cursor: 'pointer' }}>
                          <input type="checkbox" className="ef-checkbox" checked={checked} onChange={() => toggleCategory(cat)} />
                          <span className={`plt-cat-tag plt-cat-tag--${cat}`}>{cat}</span>
                          <strong style={{ fontSize: '0.8rem' }}>{CATEGORY_META[cat].label}</strong>
                        </label>
                        <button
                          type="button"
                          className="ef-btn ef-btn--ghost ef-btn--sm"
                          style={{ minHeight: 24, padding: '0 4px' }}
                          onClick={() => setOpenAccordion(isOpen ? null : cat)}
                        >
                          {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </button>
                      </div>
                      {isOpen && (
                        <div style={{ padding: '0 8px 8px' }}>
                          <div className="plt-map-type-grid">
                            {types.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                className={`plt-map-type-card ${selectedTypeId === t.id ? 'is-active' : ''}`}
                                onClick={() => setSelectedTypeId(selectedTypeId === t.id ? 'all' : t.id)}
                              >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  <strong className="ef-mono">{t.code}</strong> {t.name}
                                </span>
                                <span className="ef-mono" style={{ color: 'var(--ef-ink-muted)', fontSize: '0.7rem' }}>
                                  {countsByType[t.id] || 0}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="plt-stack" style={{ gap: 10 }}>
              <div className="plt-row" style={{ justifyContent: 'space-between' }}>
                <label className="ef-switch ef-switch--sm">
                  <input type="checkbox" checked={showFences} onChange={(e) => setShowFences(e.target.checked)} />
                  <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
                  <span>顯示多邊形電子圍欄</span>
                </label>
                <button
                  type="button"
                  className={`ef-btn ${drawFenceMode ? 'ef-btn--danger' : 'ef-btn--signal'} ef-btn--sm`}
                  style={{ minHeight: 30, padding: '0 10px', fontSize: '0.75rem' }}
                  onClick={() => {
                    if (drawFenceMode) {
                      setDrawFenceMode(false);
                      setDrawFencePoints([]);
                    } else {
                      setEditingFenceId(null);
                      setMeasureMode(false);
                      setPlacingPinType(null);
                      setShowFences(true);
                      setDrawFencePoints([]);
                      setDrawFenceMode(true);
                      pushToast('請於地圖依序點擊至少 3 個頂點繪製多邊形電子圍欄', 'signal');
                    }
                  }}
                >
                  <Pentagon size={13} /> {drawFenceMode ? '取消繪製' : '新增圍欄'}
                </button>
              </div>

              {sites.map((site) => {
                const isEditing = editingFenceId === site.id;
                return (
                  <div key={site.id} className="ef-panel" style={{ padding: '9px 10px', borderColor: isEditing ? 'var(--ef-signal)' : undefined }}>
                    <div className="plt-row" style={{ justifyContent: 'space-between' }}>
                      <button
                        type="button"
                        style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
                        onClick={() => mapRef.current?.flyTo([site.lat, site.lng], 16, { duration: 0.65 })}
                      >
                        <strong className="ef-mono" style={{ fontSize: '0.8rem' }}>{site.code} · {site.shortName}</strong>
                      </button>
                      <span className="plt-company-pill" style={{ fontSize: '0.68rem' }}>{site.company}</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)', marginTop: 2 }}>{site.name}</div>
                    <div className="plt-row" style={{ marginTop: 7, gap: 6 }}>
                      <button
                        type="button"
                        className={`ef-btn ${isEditing ? 'ef-btn--signal' : 'ef-btn--light'} ef-btn--sm`}
                        style={{ minHeight: 26, padding: '0 8px 0 18px', fontSize: '0.7rem' }}
                        onClick={() => {
                          setDrawFenceMode(false);
                          setShowFences(true);
                          if (isEditing) {
                            setEditingFenceId(null);
                            pushToast(`已儲存 ${site.code} 圍欄頂點變更`, 'protocol');
                          } else {
                            setEditingFenceId(site.id);
                            mapRef.current?.flyTo([site.lat, site.lng], 16, { duration: 0.55 });
                            pushToast(`已開啟 ${site.code} 頂點編輯，拖曳黃色方塊調整圍欄邊界`, 'signal');
                          }
                        }}
                      >
                        <Edit3 size={11} /> {isEditing ? '完成編輯' : '編輯頂點'}
                      </button>
                      {site.id.startsWith('site-custom-') && (
                        <button
                          type="button"
                          className="ef-btn ef-btn--ghost ef-btn--sm"
                          style={{ minHeight: 26, padding: '0 6px', fontSize: '0.7rem', color: 'var(--ef-danger)' }}
                          onClick={() => {
                            if (isEditing) setEditingFenceId(null);
                            deleteSiteGeofence(site.id);
                          }}
                        >
                          <Trash2 size={11} /> 刪除
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ padding: '10px 12px', borderTop: '1px solid var(--ef-border-default)', display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="ef-btn ef-btn--tactical ef-btn--sm ef-btn--block"
            style={{ minHeight: 34, fontSize: '0.78rem' }}
            onClick={handleExportCsv}
          >
            <Download size={13} /> 匯出篩選清單 CSV ({filteredMachines.length})
          </button>
        </div>
      </aside>

      {/* Top Center Overview Capsule (Auto-shrinks into `i` when detail drawer opens) */}
      <div
        className={`plt-map-overview ${selectedMachine ? 'is-compact' : ''}`}
        onClick={() => {
          if (selectedMachine) setSelectedMachineId(null);
        }}
        title={selectedMachine ? '關閉詳情以展開總覽膠囊' : '設備分佈即時總覽'}
      >
        {selectedMachine ? (
          <Info size={18} color="#fffa00" />
        ) : (
          <>
            <span className="ef-mono" style={{ color: '#fffa00', fontWeight: 700 }}>
              Z{zoomLevel} {zoomLevel < 14 ? '地盤聚合態' : '單機徽章態'}
            </span>
            <span>顯示 <strong>{overviewStats.total}</strong> 台</span>
            <span style={{ color: '#00ffa2' }}>服役 {overviewStats.active}</span>
            <span style={{ color: '#ff7a1a' }}>修 {overviewStats.repair}</span>
            <span style={{ color: '#ff453a' }}>警 {overviewStats.certWarn}</span>
          </>
        )}
      </div>

      {/* Right Floating Grouped Dark Capsule Toolbar (Smoothly shifts left when right detail drawer opens) */}
      <div className={`plt-map-toolbar ${selectedMachine ? 'is-shifted' : ''}`} aria-label="地圖工具列">
        {/* Capsule 1: Settings & Layers */}
        <div className="plt-map-capsule">
          <button
            type="button"
            className={`plt-map-tool-btn ${settingsOpen ? 'is-active' : ''}`}
            onClick={() => {
              setLayersOpen(false);
              setPinPaletteOpen(false);
              setSettingsOpen(true);
            }}
            title="BSJ HW-EG01G 追蹤設定與開卡精靈"
          >
            <Settings size={19} />
          </button>
          <button
            type="button"
            className={`plt-map-tool-btn ${layersOpen ? 'is-active' : ''}`}
            onClick={() => {
              setPinPaletteOpen(false);
              setLayersOpen((v) => !v);
            }}
            title="地圖圖層設定（地形圖／航拍圖／繁中地名標籤）"
            aria-expanded={layersOpen}
          >
            <Layers size={19} />
          </button>
        </div>

        {/* Capsule 2: Zoom & Reset */}
        <div className="plt-map-capsule">
          <button type="button" className="plt-map-tool-btn" onClick={() => mapRef.current?.zoomIn()} title="放大">
            <Plus size={19} />
          </button>
          <button type="button" className="plt-map-tool-btn" onClick={() => mapRef.current?.zoomOut()} title="縮小">
            <Minus size={19} />
          </button>
          <button
            type="button"
            className="plt-map-tool-btn"
            onClick={() => mapRef.current?.flyTo(HK_CENTER, HK_ZOOM)}
            title="重置全港視角"
          >
            <Maximize2 size={17} />
          </button>
        </div>

        {/* Capsule 3: Site Pins, Measure & Quick Locate */}
        <div className="plt-map-capsule">
          <button
            type="button"
            className={`plt-map-tool-btn ${pinPaletteOpen ? 'is-active' : ''}`}
            onClick={() => {
              setLayersOpen(false);
              setPinPaletteOpen((v) => !v);
            }}
            title="8 種可拖曳自訂工地標記"
          >
            <MapPin size={18} />
          </button>
          <button
            type="button"
            className={`plt-map-tool-btn ${measureMode ? 'is-active' : ''}`}
            onClick={() => {
              const next = !measureMode;
              setMeasureMode(next);
              if (next) {
                setDrawFenceMode(false);
                setPlacingPinType(null);
                setPinPaletteOpen(false);
                setLayersOpen(false);
                pushToast('測距模式已啟動：依序點擊地圖建立調運路徑與逐段距離', 'protocol');
              } else {
                setMeasurePoints([]);
              }
            }}
            title="調運路徑逐段測距"
          >
            <Ruler size={18} />
          </button>
          <button
            type="button"
            className="plt-map-tool-btn"
            onClick={() => {
              const first = filteredMachines[0];
              if (first) {
                setSelectedMachineId(first.id);
                mapRef.current?.flyTo([first.lat, first.lng], 16, { duration: 0.65 });
              }
            }}
            title="定位首筆篩選單機詳情"
          >
            <Navigation size={17} />
          </button>
        </div>

        {/* Zoom Percentage Pill */}
        <div
          className="plt-map-zoom-pill ef-mono"
          title={`目前地圖縮放層級 Z${zoomLevel}（支援 Z10–Z20）`}
        >
          {Math.min(100, Math.max(10, Math.round(((zoomLevel - 9) / 11) * 100)))}%
        </div>
      </div>

      {/* Floating Map Layers Popover Card */}
      {layersOpen && (
        <div
          className={`plt-map-layer-popover ${selectedMachine ? 'is-shifted' : ''}`}
          role="dialog"
          aria-label="地圖圖層設定"
        >
          <div className="plt-map-layer-popover__head">
            <div className="plt-map-layer-popover__title">
              <Layers size={18} />
              <span>地圖圖層設定</span>
            </div>
            <button
              type="button"
              className="plt-map-layer-popover__close"
              onClick={() => setLayersOpen(false)}
              aria-label="關閉圖層設定"
            >
              <X size={18} />
            </button>
          </div>

          <div className="plt-map-layer-popover__sub">香港地政總署官方底圖</div>

          <div className="plt-map-layer-grid">
            <button
              type="button"
              className={`plt-map-layer-card ${basemapMode === 'basemap' ? 'is-active' : ''}`}
              onClick={() => setBasemapMode('basemap')}
            >
              <div className="plt-map-layer-card__top">
                <MapIcon size={20} />
                {basemapMode === 'basemap' && (
                  <span className="plt-map-layer-card__check" aria-hidden="true">
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
              </div>
              <div className="plt-map-layer-card__name">香港地政地形圖</div>
              <div className="plt-map-layer-card__desc">官方路網、樓宇輪廓與等高線</div>
            </button>

            <button
              type="button"
              className={`plt-map-layer-card ${basemapMode === 'imagery' ? 'is-active' : ''}`}
              onClick={() => setBasemapMode('imagery')}
            >
              <div className="plt-map-layer-card__top">
                <Satellite size={20} />
                {basemapMode === 'imagery' && (
                  <span className="plt-map-layer-card__check" aria-hidden="true">
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
              </div>
              <div className="plt-map-layer-card__name">香港航拍鳥瞰圖</div>
              <div className="plt-map-layer-card__desc">地政總署高清正射航空影像</div>
            </button>
          </div>

          <button
            type="button"
            className="plt-map-layer-toggle"
            onClick={() => setShowTcLabel((v) => !v)}
            role="switch"
            aria-checked={showTcLabel}
          >
            <span>疊加香港繁體中文地名及街道標籤</span>
            <span className={`plt-map-layer-checkbox ${showTcLabel ? 'is-checked' : ''}`} aria-hidden="true">
              {showTcLabel && <Check size={13} strokeWidth={3} />}
            </span>
          </button>
        </div>
      )}

      {/* 8-Type Custom Site Pin Palette Popover */}
      {pinPaletteOpen && (
        <div
          className={`plt-map-pin-popover ${selectedMachine ? 'is-shifted' : ''}`}
          role="dialog"
          aria-label="8 種可拖曳自訂工地標記"
        >
          <div className="plt-map-pin-popover__head">
            <span className="plt-map-pin-popover__title">
              <MapPin size={15} />
              <span>8 種可拖曳自訂工地標記</span>
            </span>
            <button
              type="button"
              className="plt-map-pin-popover__close"
              onClick={() => setPinPaletteOpen(false)}
              aria-label="關閉自訂工地標記面板"
            >
              <X size={16} />
            </button>
          </div>
          <div className="plt-map-pin-grid">
            {CUSTOM_PIN_TYPES.map((p) => (
              <button
                key={p.type}
                type="button"
                className="plt-map-pin-item"
                style={placingPinType === p.type ? { borderColor: '#f5b800', background: 'rgba(245,184,0,0.16)' } : undefined}
                onClick={() => {
                  setMeasureMode(false);
                  setDrawFenceMode(false);
                  setPlacingPinType(p.type);
                  setPinPaletteOpen(false);
                  pushToast(`請點擊地圖放置「${p.label}」（放置後可自由拖曳與刪除）`, 'signal');
                }}
              >
                <span className="plt-map-pin-badge" style={{ background: p.color }}>
                  {p.badge}
                </span>
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Tool Floating HUD (Fence Drawing / Distance Measure / Pin Placement) */}
      {(drawFenceMode || measureMode || placingPinType) && (
        <div
          style={{
            position: 'absolute',
            bottom: 42,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 470,
            background: 'rgba(24, 27, 32, 0.94)',
            color: '#f5f6f8',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            borderRadius: 14,
            padding: '10px 14px',
            boxShadow: '0 10px 28px rgba(0,0,0,0.4)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 10,
            maxWidth: '92vw',
          }}
        >
          {drawFenceMode && (
            <>
              <span className="ef-mono" style={{ color: '#fffa00', fontWeight: 700, fontSize: '0.8rem' }}>
                繪製電子圍欄 · 已點 {drawFencePoints.length} 個頂點
              </span>
              <input
                className="ef-input ef-mono"
                style={{ width: 92, minHeight: 30, padding: '3px 8px', fontSize: '0.76rem', background: '#111', color: '#fff', borderColor: '#444' }}
                placeholder="編號 P4020"
                value={newFenceCode}
                onChange={(e) => setNewFenceCode(e.target.value)}
              />
              <input
                className="ef-input"
                style={{ width: 132, minHeight: 30, padding: '3px 8px', fontSize: '0.76rem', background: '#111', color: '#fff', borderColor: '#444' }}
                placeholder="地盤簡稱"
                value={newFenceName}
                onChange={(e) => setNewFenceName(e.target.value)}
              />
              <div style={{ width: 96 }}>
                <EfFilterSelect<CompanyName>
                  ariaLabel="圍欄所屬公司"
                  hideIcon
                  fullWidth
                  value={newFenceCompany}
                  onChange={setNewFenceCompany}
                  options={[
                    { value: '建榮', label: '建榮' },
                    { value: '鑽達', label: '鑽達' },
                    { value: '永峰', label: '永峰' },
                  ]}
                />
              </div>
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                style={{ minHeight: 30, padding: '0 8px 0 18px', fontSize: '0.74rem' }}
                disabled={drawFencePoints.length === 0}
                onClick={() => setDrawFencePoints((p) => p.slice(0, -1))}
              >
                <Undo2 size={12} /> 撤銷
              </button>
              <button
                type="button"
                className="ef-btn ef-btn--signal ef-btn--sm"
                style={{ minHeight: 30, fontSize: '0.74rem' }}
                disabled={drawFencePoints.length < 3}
                onClick={handleSaveNewFence}
              >
                <Save size={12} /> 完成建立
              </button>
              <button
                type="button"
                className="ef-btn ef-btn--danger ef-btn--sm"
                style={{ minHeight: 30, fontSize: '0.74rem' }}
                onClick={() => {
                  setDrawFenceMode(false);
                  setDrawFencePoints([]);
                }}
              >
                取消
              </button>
            </>
          )}

          {measureMode && (
            <>
              <span className="ef-mono" style={{ color: '#00ffa2', fontWeight: 700, fontSize: '0.82rem' }}>
                調運路徑測距 · {measurePoints.length} 點 · 總計 {routeMetrics.totalKm < 1 ? `${Math.round(routeMetrics.totalKm * 1000)} m` : `${routeMetrics.totalKm.toFixed(2)} km`}
              </span>
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                style={{ minHeight: 28, padding: '0 8px 0 18px', fontSize: '0.74rem' }}
                disabled={measurePoints.length === 0}
                onClick={() => setMeasurePoints((p) => p.slice(0, -1))}
              >
                <Undo2 size={12} /> 退回一點
              </button>
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                style={{ minHeight: 28, padding: '0 8px 0 18px', fontSize: '0.74rem' }}
                disabled={measurePoints.length === 0}
                onClick={() => setMeasurePoints([])}
              >
                清除
              </button>
              <button
                type="button"
                className="ef-btn ef-btn--signal ef-btn--sm"
                style={{ minHeight: 28, fontSize: '0.74rem' }}
                onClick={() => {
                  setMeasureMode(false);
                  setMeasurePoints([]);
                }}
              >
                結束測距
              </button>
            </>
          )}

          {placingPinType && (
            <>
              <span style={{ color: '#fffa00', fontWeight: 700, fontSize: '0.82rem' }}>
                點擊地圖任意位置放置「{CUSTOM_PIN_TYPES.find((c) => c.type === placingPinType)?.label}」
              </span>
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                style={{ minHeight: 28, padding: '0 10px 0 18px', fontSize: '0.74rem' }}
                onClick={() => setPlacingPinType(null)}
              >
                取消放置
              </button>
            </>
          )}
        </div>
      )}

      {/* Right Non-Blocking Point Detail Drawer */}
      <aside className={`plt-map-drawer ${selectedMachine ? 'is-open' : ''}`} aria-label="地圖點位詳情抽屜">
        {selectedMachine && (
          <>
            <div className="ef-chromabar" />
            <div className="ef-modal__header" style={{ padding: '12px 14px' }}>
              <div>
                <div className="plt-row" style={{ gap: 6 }}>
                  <span className={`plt-cat-tag plt-cat-tag--${selectedMachine.category}`}>{selectedMachine.category}</span>
                  <strong className="ef-mono" style={{ fontSize: '1.05rem' }}>{selectedMachine.code}</strong>
                  <span className="plt-company-pill">{selectedMachine.company}</span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--ef-ink-secondary)', marginTop: 2 }}>
                  {selectedMachine.typeName} · {selectedMachine.brand} {selectedMachine.model}
                </div>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 32, height: 32 }} onClick={() => setSelectedMachineId(null)}>
                <X size={15} />
              </button>
            </div>

            <div className="ef-modal__body plt-stack" style={{ flex: 1, padding: 14, gap: 12 }}>
              <div className="plt-grid-2" style={{ gap: 8 }}>
                <div className="ef-kv"><span className="ef-kv__key">地盤</span><span className="ef-kv__val">{selectedMachine.siteName}</span></div>
                <div className="ef-kv ef-kv--yellow"><span className="ef-kv__key">累計機鐘</span><span className="ef-kv__val ef-mono">{selectedMachine.totalHours.toLocaleString()}h</span></div>
              </div>

              {/* Quick Meter Update Syncing Mounted Engine */}
              <div className="ef-panel" style={{ padding: 10 }}>
                <div className="ef-label" style={{ marginBottom: 6 }}>
                  <span>即時更新機鐘（上次 {selectedMachine.lastGaugeReading}）</span>
                  <span className="ef-label__meta">{selectedMachine.mountedEngineCode ? `同步 ${selectedMachine.mountedEngineCode}` : '無掛載引擎'}</span>
                </div>
                <div className="plt-row">
                  <input
                    type="number"
                    className="ef-input ef-mono"
                    style={{ flex: 1, minHeight: 34, padding: '4px 10px' }}
                    disabled={!selectedMachine.supportsMeter}
                    value={drawerGaugeInput}
                    onChange={(e) => setDrawerGaugeInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className="ef-btn ef-btn--signal ef-btn--sm"
                    style={{ minHeight: 34 }}
                    disabled={!selectedMachine.supportsMeter}
                    onClick={handleDrawerMeterUpdate}
                  >
                    更新
                  </button>
                </div>
              </div>

              {/* Repair Status Toggle & 1-2-3 Linked Polylines */}
              <div className="plt-row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className={`ef-btn ${selectedMachine.status === '維修中' ? 'ef-btn--danger' : 'ef-btn--tactical'} ef-btn--sm`}
                  style={{ flex: 1, minHeight: 36, fontSize: '0.78rem' }}
                  onClick={() => toggleMachineRepairStatus(selectedMachine.id)}
                >
                  <Wrench size={13} /> {selectedMachine.status === '維修中' ? '標記修復回役' : '切為故障維修'}
                </button>
                <button
                  type="button"
                  className={`ef-btn ${showLinkedLines ? 'ef-btn--signal' : 'ef-btn--light'} ef-btn--sm`}
                  style={{ minHeight: 36, fontSize: '0.78rem' }}
                  onClick={() => setShowLinkedLines((v) => !v)}
                >
                  <Link2 size={13} /> 1-2-3 連線
                </button>
              </div>

              {/* Key Tech Specs & 1-2-3 Linked Equipment Editor */}
              <div className="ef-panel" style={{ padding: 10 }}>
                <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 6 }}>技術規格與 1-2-3 關聯設備</strong>
                <div className="plt-stack" style={{ gap: 4, fontSize: '0.78rem' }}>
                  {Object.entries(selectedMachine.specs).map(([k, v]) => (
                    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--ef-border-subtle)', paddingBottom: 3 }}>
                      <span style={{ color: 'var(--ef-ink-muted)' }}>{k}</span>
                      <strong className="ef-mono">{v}</strong>
                    </div>
                  ))}
                  <div style={{ marginTop: 6 }}>
                    <div style={{ color: 'var(--ef-ink-muted)', marginBottom: 4 }}>1-2-3 關聯配套設備（連線顯示於地圖）：</div>
                    <div className="plt-row" style={{ gap: 5, marginBottom: 6 }}>
                      {safeArray<string>(selectedMachine.linkedAssetCodes).length === 0 ? (
                        <span style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>尚未設定關聯設備</span>
                      ) : (
                        safeArray<string>(selectedMachine.linkedAssetCodes).map((code) => (
                          <span key={code} className="ef-news-card__cat ef-mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            {code}
                            <button
                              type="button"
                              style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: 'inherit', lineHeight: 1 }}
                              onClick={() =>
                                updateMachine(selectedMachine.id, {
                                  linkedAssetCodes: safeArray<string>(selectedMachine.linkedAssetCodes).filter((c) => c !== code),
                                })
                              }
                              aria-label={`移除連線 ${code}`}
                            >
                              ×
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                    <div className="plt-row" style={{ gap: 6 }}>
                      <input
                        className="ef-input ef-mono"
                        style={{ flex: 1, minHeight: 30, padding: '3px 8px', fontSize: '0.76rem' }}
                        placeholder="輸入機號新增連線 (如 GE01)"
                        value={newLinkCode}
                        onChange={(e) => setNewLinkCode(e.target.value)}
                      />
                      <button type="button" className="ef-btn ef-btn--light ef-btn--sm" style={{ minHeight: 30, padding: '0 10px 0 18px', fontSize: '0.74rem' }} onClick={handleAddLinkedAsset}>
                        加入
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Site Remarks */}
              <div className="ef-field">
                <label className="ef-label">現場備註</label>
                <textarea
                  className="ef-input"
                  rows={3}
                  value={drawerRemarks}
                  onChange={(e) => setDrawerRemarks(e.target.value)}
                  style={{ fontSize: '0.8rem', padding: 8 }}
                />
                <div className="plt-row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
                  <button
                    type="button"
                    className="ef-btn ef-btn--light ef-btn--sm"
                    style={{ minHeight: 30, padding: '0 10px 0 20px', fontSize: '0.74rem' }}
                    onClick={() => navigateToMachineDetail(selectedMachine.id)}
                  >
                    <ExternalLink size={12} /> 完整單機檔案
                  </button>
                  <button
                    type="button"
                    className="ef-btn ef-btn--tactical ef-btn--sm"
                    style={{ minHeight: 30, fontSize: '0.74rem' }}
                    onClick={() => {
                      updateMachine(selectedMachine.id, { remarks: drawerRemarks });
                      pushToast(`已儲存 ${selectedMachine.code} 現場備註`, 'protocol');
                    }}
                  >
                    <Save size={12} /> 儲存備註
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </aside>

      {/* Mobile (<768px) Dual-Adapted Overlay: Top Search + Quick Filter Chips */}
      <div className="plt-map-mobile-top">
        <div style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--ef-ink-muted)' }} />
          <input
            type="search"
            className="ef-input"
            style={{ minHeight: 40, padding: '6px 12px 6px 34px', backgroundColor: 'var(--ef-bg-elevated)', borderColor: 'var(--ef-border-ink)', fontSize: 'var(--ef-text-sm)' }}
            placeholder="搜尋機號、機種或香港地盤..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="plt-map-mobile-chips">
          {(['BP', 'DTH', 'SI', 'General'] as EngineeringCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              className={`plt-map-mobile-chip ${selectedCategories.has(cat) ? 'is-active' : ''}`}
              onClick={() => toggleCategory(cat)}
            >
              {cat} {CATEGORY_META[cat].label}
            </button>
          ))}
          <button
            type="button"
            className={`plt-map-mobile-chip ${onlyRepair ? 'is-active' : ''}`}
            onClick={() => setOnlyRepair((v) => !v)}
          >
            僅維修中
          </button>
        </div>
      </div>

      {/* Mobile (<768px) Bottom 3-Tab Expandable Bottom Sheet */}
      <div className="plt-map-mobile-bottom" style={{ height: mobileExpanded ? '78%' : '136px' }}>
        <div
          style={{ padding: '6px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--ef-border-default)', cursor: 'pointer' }}
          onClick={() => setMobileExpanded((e) => !e)}
        >
          <span className="ef-mono" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
            顯示 {overviewStats.total} 台 · 修 {overviewStats.repair} · 警 {overviewStats.certWarn}
          </span>
          <span className="ef-mono" style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>
            {mobileExpanded ? '▼ 收合' : '▲ 展開全屏面板'}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', borderBottom: '1px solid var(--ef-border-default)' }}>
          {([
            ['overview', '總覽 / 詳情'],
            ['filter', '地盤與圍欄'],
            ['eg01g', 'EG01G 追蹤'],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              style={{
                height: 36,
                border: 'none',
                background: mobileTab === k ? 'var(--ef-bg-active)' : 'transparent',
                fontWeight: mobileTab === k ? 700 : 600,
                fontSize: '0.78rem',
                color: 'var(--ef-ink-primary)',
                borderBottom: mobileTab === k ? '3px solid var(--ef-signal)' : '3px solid transparent',
              }}
              onClick={() => setMobileTab(k)}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
          {mobileTab === 'overview' && (
            <div style={{ fontSize: '0.8rem' }}>
              {selectedMachine ? (
                <div>
                  <strong className="ef-mono">{selectedMachine.code}</strong> · {selectedMachine.typeName} ({selectedMachine.siteName}) · {selectedMachine.totalHours}h
                </div>
              ) : (
                <div style={{ color: 'var(--ef-ink-secondary)' }}>
                  雙指放大地圖至 Z14 以上檢視單機徽章，或點擊任一地盤聚合膠囊自動聚焦。
                </div>
              )}
            </div>
          )}
          {mobileTab === 'filter' && (
            <div className="plt-stack" style={{ gap: 6 }}>
              {sites.slice(0, 6).map((s) => (
                <button key={s.id} type="button" className="ef-card-action" style={{ padding: '8px 10px' }} onClick={() => { mapRef.current?.flyTo([s.lat, s.lng], 16); setMobileExpanded(false); }}>
                  <strong className="ef-mono">{s.code}</strong> {s.shortName}
                </button>
              ))}
            </div>
          )}
          {mobileTab === 'eg01g' && (
            <div className="plt-stack" style={{ gap: 6 }}>
              {trackers.map((t) => (
                <div key={t.deviceId} className="ef-panel" style={{ padding: 8, fontSize: '0.78rem' }}>
                  <strong className="ef-mono">{t.name} → {t.boundMachineCode}</strong> · 電量 {t.batteryPct}% · {t.currentFenceName}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Permanent Bottom-Right Official HK LandsD Attribution */}
      <div className={`plt-map-attrib ${selectedMachine ? 'is-shifted' : ''}`}>
        {tileFallbackActive
          ? '備援底圖：OpenStreetMap（地政總署圖磚暫時無法連線）'
          : '地圖資料來源：香港特別行政區政府地政總署 © Lands Department, HKSAR'}
      </div>

      {/* BSJ HW-EG01G Real-Time Tracking, Activation Wizard & JSON Backup Modal */}
      {settingsOpen && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSettingsOpen(false);
          }}
        >
          <div className="ef-modal" style={{ width: 'min(740px, 96vw)' }}>
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code">[ BSJ HW-EG01G // REAL-TIME TRACKING &amp; BACKUP ]</div>
                <strong>實機 GPS 追蹤模組（flespi / JT808 TCP 6688 / 模擬模式）與資料備份</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setSettingsOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              {/* Mode Selector */}
              <div className="ef-segmented">
                <button
                  type="button"
                  className={`ef-segmented__item ${eg01gConfig.mode === 'flespi' ? 'is-active' : ''}`}
                  onClick={() => setEg01gConfig((c) => ({ ...c, mode: 'flespi' }))}
                >
                  flespi 雲端兩段式 API
                </button>
                <button
                  type="button"
                  className={`ef-segmented__item ${eg01gConfig.mode === 'jt808' ? 'is-active' : ''}`}
                  onClick={() => setEg01gConfig((c) => ({ ...c, mode: 'jt808' }))}
                >
                  自架 Node.js JT808 TCP 6688
                </button>
                <button
                  type="button"
                  className={`ef-segmented__item ${eg01gConfig.mode === 'simulation' ? 'is-active' : ''}`}
                  onClick={() => setEg01gConfig((c) => ({ ...c, mode: 'simulation' }))}
                >
                  實機模擬模式
                </button>
              </div>

              {eg01gConfig.mode === 'flespi' && (
                <div className="ef-panel plt-stack" style={{ padding: 14 }}>
                  <div className="plt-grid-2">
                    <div className="ef-field">
                      <label className="ef-label">Flespi Token（自動清除 FlespiToken 前綴與 #）</label>
                      <input
                        className="ef-input ef-mono"
                        value={eg01gConfig.flespiToken}
                        onChange={(e) => setEg01gConfig((c) => ({ ...c, flespiToken: e.target.value }))}
                        placeholder="貼上 FlespiToken 或純金鑰..."
                      />
                    </div>
                    <div className="ef-field">
                      <label className="ef-label">Device ID 或 12–15 位 IMEI (configuration.ident)</label>
                      <input
                        className="ef-input ef-mono"
                        value={eg01gConfig.flespiSelector}
                        onChange={(e) => setEg01gConfig((c) => ({ ...c, flespiSelector: e.target.value }))}
                        placeholder="例如 5432198 或 868728061234567"
                      />
                    </div>
                  </div>
                  <div className="plt-row" style={{ justifyContent: 'space-between' }}>
                    <div className="plt-row" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className="ef-btn ef-btn--tactical ef-btn--sm"
                        disabled={flespiTesting}
                        onClick={() => void handleTestFlespi(false)}
                      >
                        <Radio size={14} /> {flespiTesting ? '兩段式查詢中…' : '測試兩段式 API 連線'}
                      </button>
                      <label className="ef-switch ef-switch--sm">
                        <input
                          type="checkbox"
                          checked={flespiPolling}
                          onChange={(e) => setFlespiPolling(e.target.checked)}
                        />
                        <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
                        <span>每 {eg01gConfig.pollIntervalSec}s 自動輪詢</span>
                      </label>
                    </div>
                  </div>
                  {/* Real-Time Auth / Online / Error Status Directly Below Test Button */}
                  <div
                    className="ef-mono"
                    style={{
                      padding: '8px 10px',
                      fontSize: '0.76rem',
                      border: '1px solid var(--ef-border-default)',
                      borderLeftWidth: 4,
                      borderLeftColor: flespiResult
                        ? flespiResult.ok
                          ? 'var(--ef-nominal)'
                          : 'var(--ef-danger)'
                        : 'var(--ef-protocol)',
                      background: 'var(--ef-bg-surface)',
                    }}
                  >
                    {flespiResult
                      ? flespiResult.statusText
                      : '狀態：待測試（GET /gw/devices/{selector}?fields=id,name,connected,configuration → telemetry/all）'}
                  </div>
                </div>
              )}

              {eg01gConfig.mode === 'jt808' && (
                <div className="ef-panel plt-stack" style={{ padding: 14 }}>
                  <div className="plt-grid-2">
                    <div className="ef-field">
                      <label className="ef-label">WebSocket 閘道位址（對應 TCP 6688）</label>
                      <input
                        className="ef-input ef-mono"
                        value={eg01gConfig.jt808WsUrl}
                        onChange={(e) => setEg01gConfig((c) => ({ ...c, jt808WsUrl: e.target.value }))}
                      />
                    </div>
                    <div className="ef-field">
                      <label className="ef-label">綁定機械編號</label>
                      <input
                        className="ef-input ef-mono"
                        value={eg01gConfig.boundMachineCode}
                        onChange={(e) => setEg01gConfig((c) => ({ ...c, boundMachineCode: e.target.value.toUpperCase() }))}
                      />
                    </div>
                  </div>
                  <div className="plt-row">
                    <button
                      type="button"
                      className={`ef-btn ${jt808Connected ? 'ef-btn--danger' : 'ef-btn--tactical'} ef-btn--sm`}
                      onClick={handleToggleJt808}
                    >
                      <Radio size={14} /> {jt808Connected ? '中斷閘道連線' : '連線至 JT808 TCP 6688 閘道'}
                    </button>
                    <span className="ef-mono" style={{ fontSize: '0.75rem', color: jt808Connected ? 'var(--ef-nominal)' : 'var(--ef-ink-secondary)' }}>
                      {jt808StatusText}
                    </span>
                  </div>
                  <div className="ef-mono" style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>
                    於專案目錄執行 <code>npm run gateway:jt808</code> 即可啟動 <code>server/jt808-gateway.mjs</code>（監聽 TCP 6688 並透過 WS 6689 推送 0x0200 位置與防拆封包）。
                  </div>
                </div>
              )}

              {eg01gConfig.mode === 'simulation' && (
                <div className="ef-panel plt-stack" style={{ padding: 14 }}>
                  <div className="plt-row" style={{ justifyContent: 'space-between' }}>
                    <strong>實機模擬遙測與圍欄進出事件測試</strong>
                    <div className="plt-row" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className={`ef-btn ${simRunning ? 'ef-btn--signal' : 'ef-btn--tactical'} ef-btn--sm`}
                        onClick={() => {
                          setSimRunning((v) => !v);
                          if (!simRunning && primaryTracker) {
                            mapRef.current?.flyTo([primaryTracker.lat, primaryTracker.lng], 15, { duration: 0.6 });
                            pushToast(`已啟動 ${primaryTracker.name} 模擬行駛，將自動穿越 P4001 圍欄並寫入日誌`, 'signal');
                          }
                        }}
                      >
                        {simRunning ? <Pause size={14} /> : <Play size={14} />}
                        {simRunning ? '暫停模擬行駛' : '啟動模擬進出圍欄'}
                      </button>
                      <button
                        type="button"
                        className={`ef-btn ${primaryTracker?.tamperAlert ? 'ef-btn--danger' : 'ef-btn--light'} ef-btn--sm`}
                        onClick={() => {
                          if (!primaryTracker) return;
                          const next = !primaryTracker.tamperAlert;
                          updateTrackerTelemetry(primaryTracker.deviceId, { tamperAlert: next });
                          pushToast(next ? '光感防拆觸發！標記已轉為紅色急促脈動' : '已解除光感防拆警報', next ? 'danger' : 'protocol');
                        }}
                      >
                        <ShieldAlert size={14} /> {primaryTracker?.tamperAlert ? '解除光感防拆警報' : '測試光感防拆紅脈動'}
                      </button>
                    </div>
                  </div>
                  <div className="ef-table-wrap" style={{ maxHeight: 190, overflowY: 'auto' }}>
                    <table className="ef-table ef-table--compact">
                      <thead>
                        <tr><th>時間</th><th>追蹤器</th><th>機號</th><th>事件</th><th>圍欄</th></tr>
                      </thead>
                      <tbody>
                        {safeArray(geofenceLogs).slice(0, 12).map((log) => (
                          <tr key={log.id}>
                            <td className="ef-mono">{log.timestamp.slice(11)}</td>
                            <td className="ef-mono">{log.trackerName}</td>
                            <td className="ef-mono" style={{ fontWeight: 700 }}>{log.machineCode}</td>
                            <td style={{ color: log.event === '光感防拆觸發' ? 'var(--ef-danger)' : undefined, fontWeight: 600 }}>{log.event}</td>
                            <td>{log.fenceName}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Activation SMS Command Wizard (HK / Macau APNs) */}
              <div className="ef-panel plt-stack" style={{ padding: 14, borderLeft: '4px solid var(--ef-signal)' }}>
                <strong>BSJ HW-EG01G 港澳 APN 開卡指令精靈</strong>
                <div className="plt-grid-3" style={{ gap: 10 }}>
                  <div className="ef-field">
                    <label className="ef-label">港澳電訊商 APN</label>
                    <EfFilterSelect
                      ariaLabel="港澳電訊商 APN"
                      hideIcon
                      fullWidth
                      value={eg01gConfig.apn}
                      onChange={(apn) => setEg01gConfig((c) => ({ ...c, apn }))}
                      options={HK_MO_APN_PRESETS.map((a) => ({
                        value: a.apn,
                        label: `${a.carrier} (${a.region})`,
                        meta: a.apn,
                      }))}
                    />
                  </div>
                  <div className="ef-field">
                    <label className="ef-label">伺服器 URI / IP</label>
                    <input
                      className="ef-input ef-mono"
                      value={eg01gConfig.tcpHost}
                      onChange={(e) => setEg01gConfig((c) => ({ ...c, tcpHost: e.target.value }))}
                    />
                  </div>
                  <div className="ef-field">
                    <label className="ef-label">連接埠 PORT</label>
                    <input
                      className="ef-input ef-mono"
                      value={eg01gConfig.tcpPort}
                      onChange={(e) => setEg01gConfig((c) => ({ ...c, tcpPort: e.target.value }))}
                    />
                  </div>
                </div>
                <div style={{ background: '#131315', color: '#fffa00', padding: '10px 12px', fontFamily: 'var(--ef-font-mono)', fontSize: '0.8rem', lineHeight: 1.8 }}>
                  <div className="plt-row" style={{ justifyContent: 'space-between' }}>
                    <span>開卡指令：{activationCmd}</span>
                    <button
                      type="button"
                      className="ef-btn ef-btn--light ef-btn--sm"
                      style={{ minHeight: 24, padding: '0 8px 0 18px', fontSize: '0.7rem' }}
                      onClick={() => void copyCommand(activationCmd)}
                    >
                      <Copy size={11} /> 複製
                    </button>
                  </div>
                  <div className="plt-row" style={{ justifyContent: 'space-between', color: '#00ffa2', marginTop: 4 }}>
                    <span>狀態查詢：{checkCmd}</span>
                    <button
                      type="button"
                      className="ef-btn ef-btn--light ef-btn--sm"
                      style={{ minHeight: 24, padding: '0 8px 0 18px', fontSize: '0.7rem' }}
                      onClick={() => void copyCommand(checkCmd)}
                    >
                      <Copy size={11} /> 複製
                    </button>
                  </div>
                </div>
              </div>

              {/* JSON Backup & Restore */}
              <div className="plt-row" style={{ justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid var(--ef-border-default)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--ef-ink-secondary)' }}>圍欄、自訂工地標記與追蹤綁定 JSON 備份還原（含空值防護）</span>
                <div className="plt-row">
                  <input
                    ref={backupFileInputRef}
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = () => importMapBackupJson(String(reader.result || ''));
                      reader.readAsText(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    className="ef-btn ef-btn--light ef-btn--sm"
                    onClick={() => {
                      const json = exportMapBackupJson();
                      triggerFileDownload(`hk-plant-map-backup-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json;charset=utf-8');
                      pushToast('已下載地圖圍欄、標記與 EG01G 設定 JSON 備份', 'protocol');
                    }}
                  >
                    <Download size={13} /> 匯出 JSON
                  </button>
                  <button
                    type="button"
                    className="ef-btn ef-btn--light ef-btn--sm"
                    onClick={() => backupFileInputRef.current?.click()}
                  >
                    <Upload size={13} /> 還原 JSON
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
