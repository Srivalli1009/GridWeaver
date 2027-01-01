import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  Tooltip as LeafletTooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import {
  Activity,
  ArrowRight,
  BatteryCharging,
  Expand,
  Info,
  Layers,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { gridApi } from '../api/gridApi';
import StatusBadge from '../components/StatusBadge';
import { useDebounce } from '../hooks/useDebounce';

const AUSTIN_CENTER = [30.2685, -97.734];

const FLOW_STYLES = {
  SOLAR_TO_GRID: { color: '#10b981', label: 'Solar → Grid', className: 'power-flow-line' },
  SOLAR_TO_BATTERY: { color: '#3b82f6', label: 'Solar → Battery', className: 'power-flow-line-slow' },
  BATTERY_TO_GRID: { color: '#f97316', label: 'Battery → Grid', className: 'power-flow-line' },
  INTER_ZONE: { color: '#22d3ee', label: 'Inter-Zone Transfer', className: 'power-flow-line' },
};

const iconCache = new Map();
const clusterIconCache = new Map();

function getDeviceColor(device) {
  if (device.operatingState === 'OFFLINE' || device.connectivityStatus === 'OFFLINE') {
    return '#64748b'; // Grey: Offline
  }
  if (device.operatingState === 'FAULT' || device.batteryState === 'FAULT') {
    return '#ef4444'; // Red: Fault
  }
  if (device.type === 'HOME_BATTERY') {
    if (device.batteryState === 'CHARGING' || device.operatingState === 'CHARGING') return '#3b82f6'; // Blue
    if (device.batteryState === 'DISCHARGING' || device.operatingState === 'DISCHARGING') return '#f97316'; // Orange
    return '#10b981'; // Green/Normal idle
  }
  if (device.type === 'SOLAR_PANEL') {
    return device.operatingState === 'LOW_GENERATION' ? '#eab308' : '#10b981'; // Yellow vs Green
  }
  return '#10b981'; // Green normal distribution node
}

function getRingClass(device, isSelected) {
  if (device.operatingState === 'FAULT' || device.batteryState === 'FAULT') return 'gw-ring-fault';
  if (device.type === 'HOME_BATTERY' && device.batteryState === 'CHARGING') return 'gw-ring-charging';
  if (device.type === 'HOME_BATTERY' && device.batteryState === 'DISCHARGING') return 'gw-ring-discharging';
  if (isSelected) return 'gw-ring-pulse';
  return '';
}

function getSvgGlyph(type, isFault, color) {
  if (isFault) {
    // Warning Triangle SVG
    return `<path d="M12 3L2 20h20L12 3zm0 5.5l1.1 5.5h-2.2L12 8.5zm0 8.5a1.2 1.2 0 110 2.4 1.2 1.2 0 010-2.4z" fill="${color}"/>`;
  }
  if (type === 'SOLAR_PANEL') {
    // Solar Sun SVG
    return `<circle cx="12" cy="12" r="4.2" fill="${color}"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (type === 'HOME_BATTERY') {
    // Battery Storage SVG
    return `<rect x="6" y="5" width="12" height="15" rx="2" stroke="${color}" stroke-width="2" fill="rgba(15,23,42,0.8)"/><rect x="9.5" y="2.5" width="5" height="2.5" rx="1" fill="${color}"/><rect x="8.5" y="9" width="7" height="8" rx="1" fill="${color}"/>`;
  }
  // Distribution Network Node SVG
  return `<circle cx="12" cy="12" r="3" fill="${color}"/><circle cx="5.5" cy="6.5" r="2" fill="${color}"/><circle cx="18.5" cy="6.5" r="2" fill="${color}"/><circle cx="12" cy="19" r="2" fill="${color}"/><path d="M7.2 7.8L10.3 10.6M16.8 7.8L13.7 10.6M12 15v2" stroke="${color}" stroke-width="1.6"/>`;
}

function getDeviceSvgIcon(device, isSelected) {
  const isFault = device.operatingState === 'FAULT' || device.batteryState === 'FAULT';
  const color = getDeviceColor(device);
  const ringClass = getRingClass(device, isSelected);
  const key = `${device.type}|${color}|${ringClass}|${isSelected ? 1 : 0}|${isFault ? 1 : 0}`;

  if (iconCache.has(key)) {
    return iconCache.get(key);
  }

  const size = isSelected ? 36 : 30;
  const glyph = getSvgGlyph(device.type, isFault, color);
  const bgBorder = isSelected ? '#ffffff' : color;
  const html = `
    <div class="gw-marker-shell" style="width:${size}px;height:${size}px;color:${color}">
      ${ringClass ? `<span class="${ringClass}"></span>` : ''}
      <div style="width:${size - 6}px;height:${size - 6}px;border-radius:9999px;background:#0a1120;border:1.8px solid ${bgBorder};display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.65);">
        <svg viewBox="0 0 24 24" width="${size - 14}" height="${size - 14}" fill="none">${glyph}</svg>
      </div>
    </div>
  `;

  const icon = L.divIcon({
    html,
    className: 'gw-svg-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2)],
  });
  iconCache.set(key, icon);
  return icon;
}

function getClusterIcon(count, faultCount, activeCount) {
  const key = `${count}|${faultCount > 0 ? 1 : 0}|${activeCount > 0 ? 1 : 0}`;
  if (clusterIconCache.has(key)) return clusterIconCache.get(key);

  const border = faultCount > 0 ? '#ef4444' : activeCount > 0 ? '#22d3ee' : '#10b981';
  const html = `
    <div style="width:46px;height:46px;border-radius:9999px;background:rgba(13,20,36,0.92);border:2.5px solid ${border};display:flex;flex-direction:column;align-items:center;justify-content:center;color:#f8fafc;box-shadow:0 0 18px rgba(6,182,212,0.28);">
      <span style="font-family:JetBrains Mono,monospace;font-size:13px;font-weight:700;line-height:1;">${count}</span>
      <span style="font-size:9px;color:#94a3b8;text-transform:uppercase;margin-top:2px;">nodes</span>
    </div>
  `;
  const icon = L.divIcon({
    html,
    className: 'gw-svg-marker',
    iconSize: [46, 46],
    iconAnchor: [23, 23],
  });
  clusterIconCache.set(key, icon);
  return icon;
}

function MapController({ mapRef, onZoomChange }) {
  const map = useMap();

  useEffect(() => {
    mapRef.current = map;
  }, [map, mapRef]);

  useMapEvents({
    zoomend: () => {
      onZoomChange(map.getZoom());
    },
  });

  return null;
}

export default function LiveMapPage({
  devices,
  overview,
  focusedDeviceId,
  onClearFocusedDevice,
  onNavigateToDevicePage,
}) {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 220);

  const [selectedId, setSelectedId] = useState(null);
  const [details, setDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [showFullDetails, setShowFullDetails] = useState(false);

  const [darkMap, setDarkMap] = useState(true);
  const [showLegend, setShowLegend] = useState(true);
  const [showFlows, setShowFlows] = useState(true);
  const [clusterMode, setClusterMode] = useState('AUTO'); // AUTO | CLUSTERED | INDIVIDUAL
  const [zoom, setZoom] = useState(12);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const mapRef = useRef(null);
  const containerRef = useRef(null);

  // Sync external focus request (e.g., clicking "Inspect Device" from Notification Bell or Events)
  useEffect(() => {
    if (!focusedDeviceId) return;
    setSelectedId(focusedDeviceId);
    setShowFullDetails(true);
    const dev = (devices || []).find((d) => d.deviceId === focusedDeviceId);
    if (dev && mapRef.current) {
      mapRef.current.setView([dev.latitude, dev.longitude], 15, { animate: true });
    }
  }, [focusedDeviceId, devices]);

  // Fetch detailed telemetry history + recent device events when selectedId changes or refreshes
  useEffect(() => {
    if (!selectedId) {
      setDetails(null);
      return;
    }
    let cancelled = false;
    setDetailsLoading(true);
    gridApi
      .getDeviceDetails(selectedId)
      .then((res) => {
        if (!cancelled) setDetails(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setDetailsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  // Append live WebSocket telemetry point into the selected device's historical chart
  const selectedDevice = useMemo(
    () => (devices || []).find((d) => d.deviceId === selectedId) || null,
    [devices, selectedId]
  );

  useEffect(() => {
    if (!selectedDevice || !details) return;
    setDetails((prev) => {
      if (!prev || prev.device?.deviceId !== selectedDevice.deviceId) return prev;
      const prevHistory = prev.telemetryHistory || [];
      const lastTs = prevHistory[prevHistory.length - 1]?.timestamp;
      if (lastTs === selectedDevice.lastUpdated) {
        return { ...prev, device: selectedDevice };
      }
      const nextPt = {
        timestamp: selectedDevice.lastUpdated,
        timeLabel: new Date(selectedDevice.lastUpdated).toLocaleTimeString(),
        powerGenerationKw: selectedDevice.currentGenerationKw,
        powerConsumptionKw: selectedDevice.currentConsumptionKw,
        batteryPercentage: selectedDevice.batteryPercentage,
        temperatureC: selectedDevice.temperatureC ?? 28,
        voltageV: selectedDevice.voltageV ?? 400,
        currentA: selectedDevice.currentA ?? 0,
      };
      return {
        ...prev,
        device: selectedDevice,
        telemetryHistory: [...prevHistory, nextPt].slice(-40),
      };
    });
  }, [selectedDevice?.lastUpdated]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredDevices = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return (devices || []).filter((d) => {
      if (statusFilter === 'SOLAR_PANEL' && d.type !== 'SOLAR_PANEL') return false;
      if (statusFilter === 'HOME_BATTERY' && d.type !== 'HOME_BATTERY') return false;
      if (statusFilter === 'GRID_MONITOR' && d.type !== 'GRID_MONITOR') return false;
      if (statusFilter === 'CHARGING' && d.batteryState !== 'CHARGING') return false;
      if (statusFilter === 'DISCHARGING' && d.batteryState !== 'DISCHARGING') return false;
      if (statusFilter === 'FAULT' && d.operatingState !== 'FAULT' && d.batteryState !== 'FAULT') return false;
      if (statusFilter === 'OFFLINE' && d.operatingState !== 'OFFLINE' && d.connectivityStatus !== 'OFFLINE') return false;
      if (zoneFilter !== 'ALL' && d.zoneId !== zoneFilter) return false;
      if (
        q &&
        !d.deviceId.toLowerCase().includes(q) &&
        !(d.name || '').toLowerCase().includes(q) &&
        !d.zoneId.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [devices, statusFilter, zoneFilter, debouncedSearch]);

  const shouldCluster =
    clusterMode === 'CLUSTERED' || (clusterMode === 'AUTO' && zoom < 13);

  const clusters = useMemo(() => {
    if (!shouldCluster) return [];
    const byCell = new Map();
    const cellSize = zoom <= 11 ? 0.032 : 0.018;
    for (const d of filteredDevices) {
      const gx = Math.floor(d.latitude / cellSize);
      const gy = Math.floor(d.longitude / cellSize);
      const key = `${gx}:${gy}`;
      let entry = byCell.get(key);
      if (!entry) {
        entry = {
          id: key,
          latSum: 0,
          lngSum: 0,
          count: 0,
          faults: 0,
          activeStorage: 0,
          zones: new Set(),
          items: [],
        };
        byCell.set(key, entry);
      }
      entry.latSum += d.latitude;
      entry.lngSum += d.longitude;
      entry.count += 1;
      entry.zones.add(d.zoneId);
      if (d.operatingState === 'FAULT' || d.batteryState === 'FAULT') entry.faults += 1;
      if (d.batteryState === 'CHARGING' || d.batteryState === 'DISCHARGING') entry.activeStorage += 1;
      entry.items.push(d);
    }
    return Array.from(byCell.values()).map((c) => ({
      ...c,
      lat: c.latSum / c.count,
      lng: c.lngSum / c.count,
      zoneLabel: Array.from(c.zones).join(', '),
    }));
  }, [filteredDevices, shouldCluster, zoom]);

  function toggleFullscreen() {
    if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
      containerRef.current
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => setIsFullscreen((v) => !v));
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => setIsFullscreen(false));
    } else {
      setIsFullscreen((v) => !v);
    }
  }

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const zones = overview?.zones || [];
  const energyFlows = overview?.energyFlows || [];

  const filterButtons = [
    { id: 'ALL', label: `All (${devices.length})` },
    { id: 'SOLAR_PANEL', label: 'Solar Nodes' },
    { id: 'HOME_BATTERY', label: 'Battery Nodes' },
    { id: 'GRID_MONITOR', label: 'Distribution Nodes' },
    { id: 'CHARGING', label: 'Charging' },
    { id: 'DISCHARGING', label: 'Discharging' },
    { id: 'FAULT', label: 'Faulty' },
    { id: 'OFFLINE', label: 'Offline' },
  ];

  return (
    <div
      ref={containerRef}
      className={`space-y-4 ${
        isFullscreen ? 'bg-[#070b14] p-4 fixed inset-0 z-[900] overflow-y-auto' : ''
      }`}
    >
      {/* Professional Map Filter Toolbar */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterButtons.map((btn) => (
              <button
                key={btn.id}
                onClick={() => setStatusFilter(btn.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  statusFilter === btn.id
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                    : 'bg-[#0a101d] text-slate-400 border-[#1e2b45] hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search ID / name..."
                className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {/* Zone Select */}
            <select
              value={zoneFilter}
              onChange={(e) => {
                const zId = e.target.value;
                setZoneFilter(zId);
                if (zId !== 'ALL') {
                  const found = zones.find((z) => z.zoneId === zId);
                  if (found && mapRef.current) {
                    mapRef.current.setView([found.centerLat, found.centerLng], 14, { animate: true });
                  }
                } else if (mapRef.current) {
                  mapRef.current.setView(AUSTIN_CENTER, 12, { animate: true });
                }
              }}
              className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="ALL">All Zones</option>
              {zones.map((z) => (
                <option key={z.zoneId} value={z.zoneId}>
                  {z.zoneId}
                </option>
              ))}
            </select>

            {/* Clustering Toggle */}
            <select
              value={clusterMode}
              onChange={(e) => setClusterMode(e.target.value)}
              className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
              title="Marker clustering mode"
            >
              <option value="AUTO">Clustering: Auto (Zoom {zoom})</option>
              <option value="INDIVIDUAL">Individual Markers</option>
              <option value="CLUSTERED">Force Clusters</option>
            </select>

            {/* Energy Flow Toggle */}
            <button
              onClick={() => setShowFlows((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs ${
                showFlows
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-[#0a101d] border-[#1e2b45] text-slate-400'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              Flows
            </button>

            <button
              onClick={() => setDarkMap((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0a101d] border border-[#1e2b45] text-xs text-slate-300 hover:text-white"
            >
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              {darkMap ? 'Dark OSM' : 'Light OSM'}
            </button>

            <button
              onClick={() => setShowLegend((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0a101d] border border-[#1e2b45] text-xs text-slate-300 hover:text-white"
            >
              <Info className="w-3.5 h-3.5 text-cyan-400" />
              Legend
            </button>

            <button
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0a101d] border border-[#1e2b45] text-xs text-slate-300 hover:text-white"
              title="Toggle fullscreen GIS map"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 text-cyan-400" />
              ) : (
                <Expand className="w-3.5 h-3.5 text-cyan-400" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible Map Legend */}
        {showLegend && (
          <div className="pt-2.5 border-t border-[#1e2b45] flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-300">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Normal
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                Charging
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                Discharging
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-yellow-500" />
                Low Generation
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                Fault
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                Offline
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {Object.entries(FLOW_STYLES).map(([k, v]) => (
                <span key={k} className="flex items-center gap-1.5">
                  <span
                    className="w-4 h-0.5 inline-block"
                    style={{ backgroundColor: v.color }}
                  />
                  {v.label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Map Grid + Right-Side Details Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div
          className={`relative ${
            selectedDevice ? 'xl:col-span-8' : 'xl:col-span-12'
          } ${isFullscreen ? 'h-[72vh]' : 'h-[610px]'} rounded-xl overflow-hidden border border-[#1e2b45] ${
            darkMap ? 'gridweaver-dark-map' : ''
          }`}
        >
          {/* Floating Zoom Controls */}
          <div className="absolute top-3 right-3 z-[400] flex flex-col gap-1.5">
            <button
              onClick={() => mapRef.current?.zoomIn()}
              className="w-8 h-8 rounded-lg bg-[#0d1424]/95 border border-[#283959] text-slate-200 hover:text-white flex items-center justify-center shadow-lg"
              title="Zoom in"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => mapRef.current?.zoomOut()}
              className="w-8 h-8 rounded-lg bg-[#0d1424]/95 border border-[#283959] text-slate-200 hover:text-white flex items-center justify-center shadow-lg"
              title="Zoom out"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              onClick={() => mapRef.current?.setView(AUSTIN_CENTER, 12, { animate: true })}
              className="w-8 h-8 rounded-lg bg-[#0d1424]/95 border border-[#283959] text-slate-200 hover:text-white flex items-center justify-center shadow-lg"
              title="Reset city view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Cluster / Zoom Hint Pill */}
          <div className="absolute bottom-3 left-3 z-[400] px-3 py-1.5 rounded-lg bg-[#0d1424]/90 border border-[#283959] text-[11px] font-mono text-slate-300">
            {shouldCluster
              ? `Clustered View (${clusters.length} clusters · ${filteredDevices.length} nodes) — zoom in for SVG nodes`
              : `Individual SVG View (${filteredDevices.length} nodes · zoom ${zoom})`}
          </div>

          <MapContainer
            center={AUSTIN_CENTER}
            zoom={12}
            zoomControl={false}
            className="h-full w-full"
            scrollWheelZoom={true}
          >
            <MapController mapRef={mapRef} onZoomChange={setZoom} />

            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* Distribution Zone Perimeters */}
            {zones.map((z) => (
              <Circle
                key={z.zoneId}
                center={[z.centerLat, z.centerLng]}
                radius={1900}
                pathOptions={{
                  color:
                    z.balancingStatus === 'DEFICIT'
                      ? '#f97316'
                      : z.balancingStatus === 'SURPLUS'
                      ? '#10b981'
                      : '#06b6d4',
                  weight: 1.5,
                  opacity: 0.48,
                  fillOpacity: 0.05,
                }}
              >
                <LeafletTooltip direction="top" sticky>
                  <div className="text-xs font-mono">
                    <strong>{z.zoneId}</strong> ({z.balancingStatus}) · Gen:{' '}
                    {z.solarGenerationKw.toFixed(1)} kW / Load:{' '}
                    {z.powerConsumptionKw.toFixed(1)} kW
                  </div>
                </LeafletTooltip>
              </Circle>
            ))}

            {/* Differentiated Directional Energy Flow Lines */}
            {showFlows &&
              energyFlows.map((flow) => {
                const st = FLOW_STYLES[flow.flowType] || FLOW_STYLES.INTER_ZONE;
                return (
                  <Polyline
                    key={flow.id}
                    positions={[
                      [flow.fromLat, flow.fromLng],
                      [flow.toLat, flow.toLng],
                    ]}
                    pathOptions={{
                      color: st.color,
                      weight: flow.flowType === 'INTER_ZONE' ? 4 : 2.5,
                      opacity: flow.flowType === 'INTER_ZONE' ? 0.92 : 0.72,
                      className: st.className,
                    }}
                  >
                    <LeafletTooltip sticky>
                      <div className="text-xs space-y-0.5">
                        <p className="font-semibold" style={{ color: st.color }}>
                          {st.label} · {flow.powerKw.toFixed(1)} kW
                        </p>
                        <p className="font-mono text-[11px] text-slate-300">
                          {flow.fromId} → {flow.toId}
                        </p>
                        <p className="text-[11px] text-slate-400">{flow.reason}</p>
                      </div>
                    </LeafletTooltip>
                  </Polyline>
                );
              })}

            {/* Clustered Markers at Lower Zoom Levels */}
            {shouldCluster &&
              clusters.map((c) => (
                <Marker
                  key={c.id}
                  position={[c.lat, c.lng]}
                  icon={getClusterIcon(c.count, c.faults, c.activeStorage)}
                  eventHandlers={{
                    click: () => {
                      mapRef.current?.setView([c.lat, c.lng], Math.max(14, zoom + 2), {
                        animate: true,
                      });
                    },
                  }}
                >
                  <LeafletTooltip direction="top">
                    <div className="text-xs font-mono">
                      <div>
                        <strong>{c.count} IoT Devices</strong> ({c.zoneLabel})
                      </div>
                      <div>
                        Faults: {c.faults} · Active BESS: {c.activeStorage}
                      </div>
                      <div className="text-cyan-300">Click to zoom in</div>
                    </div>
                  </LeafletTooltip>
                </Marker>
              ))}

            {/* Individual Custom SVG Device Markers */}
            {!shouldCluster &&
              filteredDevices.map((device) => {
                const isSelected = selectedId === device.deviceId;
                return (
                  <Marker
                    key={device.deviceId}
                    position={[device.latitude, device.longitude]}
                    icon={getDeviceSvgIcon(device, isSelected)}
                    eventHandlers={{
                      click: () => {
                        setSelectedId(device.deviceId);
                        setShowFullDetails(true);
                      },
                    }}
                  >
                    <Popup>
                      <div className="min-w-[245px] space-y-2 text-xs">
                        <div className="flex items-center justify-between border-b border-slate-700/70 pb-1.5">
                          <div>
                            <p className="font-mono font-bold text-cyan-300">
                              {device.deviceId}
                            </p>
                            <p className="text-[11px] text-slate-300">{device.name}</p>
                          </div>
                          <StatusBadge value={device.operatingState} />
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                          <span className="text-slate-400">Category</span>
                          <span className="font-mono text-right">{device.type}</span>
                          <span className="text-slate-400">Zone</span>
                          <span className="font-mono text-right">{device.zoneId}</span>
                          <span className="text-slate-400">Coordinates</span>
                          <span className="font-mono text-right">
                            {device.latitude.toFixed(4)}, {device.longitude.toFixed(4)}
                          </span>
                          <span className="text-slate-400">Generation</span>
                          <span className="font-mono text-right text-emerald-400">
                            {device.currentGenerationKw.toFixed(2)} kW
                          </span>
                          <span className="text-slate-400">Consumption</span>
                          <span className="font-mono text-right text-orange-400">
                            {device.currentConsumptionKw.toFixed(2)} kW
                          </span>
                          {device.type === 'HOME_BATTERY' && (
                            <>
                              <span className="text-slate-400">Battery SOC</span>
                              <span className="font-mono text-right text-blue-400">
                                {device.batteryPercentage.toFixed(1)}%
                              </span>
                            </>
                          )}
                          <span className="text-slate-400">Device Health</span>
                          <span className="font-mono text-right">
                            {(device.deviceHealthPct ?? device.stateOfHealthPct ?? 98).toFixed(1)}%
                          </span>
                          <span className="text-slate-400">Connectivity</span>
                          <span className="font-mono text-right">
                            {device.connectivityStatus || (device.connectionActive ? 'ONLINE' : 'OFFLINE')}
                          </span>
                          <span className="text-slate-400">Last Comm.</span>
                          <span className="font-mono text-right">
                            {new Date(device.lastUpdated).toLocaleTimeString()}
                          </span>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedId(device.deviceId);
                            setShowFullDetails(true);
                          }}
                          className="w-full py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs transition-colors"
                        >
                          View Full Details →
                        </button>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
          </MapContainer>
        </div>

        {/* Right-Side Live WebSocket Device Details Side Panel */}
        {selectedDevice && (
          <div className="xl:col-span-4 bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 flex flex-col gap-3.5 max-h-[610px] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#1e2b45]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm text-cyan-300">
                    {selectedDevice.deviceId}
                  </span>
                  <StatusBadge value={selectedDevice.operatingState} />
                </div>
                <p className="text-xs text-slate-300 mt-0.5">{selectedDevice.name}</p>
                <p className="text-[11px] text-slate-500 font-mono">
                  {selectedDevice.zoneName}
                </p>
              </div>
              <button
                onClick={() => {
                  setSelectedId(null);
                  setShowFullDetails(false);
                  onClearFocusedDevice?.();
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close device details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Device Overview & Health */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-2.5">
                <span className="text-[11px] text-slate-400 block">Device Health</span>
                <span className="text-base font-bold font-mono text-emerald-400 tabular-nums">
                  {(selectedDevice.deviceHealthPct ?? selectedDevice.stateOfHealthPct ?? 98).toFixed(1)}%
                </span>
              </div>
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-2.5">
                <span className="text-[11px] text-slate-400 block">Connectivity</span>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold font-mono text-white mt-0.5">
                  <Wifi className="w-3.5 h-3.5 text-cyan-400" />
                  {selectedDevice.connectivityStatus || 'ONLINE'}
                </span>
              </div>
            </div>

            {/* Current Telemetry */}
            <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3 space-y-2 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Live Electrical Telemetry
              </p>
              <div className="grid grid-cols-2 gap-y-1.5">
                <span className="text-slate-400">Generation</span>
                <span className="font-mono text-right text-emerald-400">
                  {selectedDevice.currentGenerationKw.toFixed(2)} kW
                </span>
                <span className="text-slate-400">Consumption</span>
                <span className="font-mono text-right text-orange-400">
                  {selectedDevice.currentConsumptionKw.toFixed(2)} kW
                </span>
                <span className="text-slate-400">Bus Voltage</span>
                <span className="font-mono text-right text-slate-200">
                  {(selectedDevice.voltageV ?? 400).toFixed(1)} V
                </span>
                <span className="text-slate-400">Current</span>
                <span className="font-mono text-right text-slate-200">
                  {(selectedDevice.currentA ?? 0).toFixed(1)} A
                </span>
                <span className="text-slate-400">Temperature</span>
                <span className="font-mono text-right text-slate-200">
                  {(selectedDevice.temperatureC ?? 28).toFixed(1)} °C
                </span>
                <span className="text-slate-400">Coordinates</span>
                <span className="font-mono text-right text-slate-300">
                  {selectedDevice.latitude.toFixed(4)}, {selectedDevice.longitude.toFixed(4)}
                </span>
                <span className="text-slate-400">Last Update</span>
                <span className="font-mono text-right text-slate-300">
                  {new Date(selectedDevice.lastUpdated).toLocaleTimeString()}
                </span>
              </div>
            </div>

            {/* Battery Status if Home Battery */}
            {selectedDevice.type === 'HOME_BATTERY' && (
              <div className="bg-[#0a101d] border border-blue-500/30 rounded-lg p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-blue-300">
                    <BatteryCharging className="w-4 h-4" />
                    BESS Storage Status
                  </span>
                  <StatusBadge value={selectedDevice.batteryState || 'IDLE'} />
                </div>
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-slate-400">
                    SOC: <strong className="text-white">{selectedDevice.batteryPercentage.toFixed(1)}%</strong>
                  </span>
                  <span className="text-slate-400">
                    SOH: <strong className="text-emerald-400">{(selectedDevice.stateOfHealthPct ?? 97).toFixed(1)}%</strong>
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-300"
                    style={{ width: `${Math.min(100, selectedDevice.batteryPercentage)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Historical Power Graph */}
            <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Historical Power Profile (kW)
              </p>
              {detailsLoading && !details ? (
                <div className="h-32 flex items-center justify-center text-xs text-slate-500">
                  Loading device history...
                </div>
              ) : (
                <div className="h-36">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={details?.telemetryHistory || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                      <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={10} />
                      <YAxis stroke="#64748b" fontSize={10} width={34} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#1e2b45',
                          borderRadius: 8,
                          fontSize: 11,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="powerGenerationKw"
                        name="Generation (kW)"
                        stroke="#10b981"
                        fill="#10b98133"
                        isAnimationActive={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="powerConsumptionKw"
                        name="Consumption (kW)"
                        stroke="#f97316"
                        fill="#f9731633"
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Recent Device Events */}
            {showFullDetails && (
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <Activity className="w-3.5 h-3.5 text-cyan-400" />
                    Recent Device Events
                  </span>
                  {onNavigateToDevicePage && (
                    <button
                      onClick={() => onNavigateToDevicePage(selectedDevice)}
                      className="text-[11px] text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
                    >
                      Open Console <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {(details?.recentEvents || []).length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    No isolated state events logged for this node yet.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {details.recentEvents.slice(0, 6).map((evt) => (
                      <div
                        key={evt.id}
                        className="p-2 rounded bg-[#0d1424] border border-[#1e2b45] text-[11px] space-y-0.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{evt.title}</span>
                          <StatusBadge value={evt.severity} />
                        </div>
                        <p className="text-slate-400">{evt.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
