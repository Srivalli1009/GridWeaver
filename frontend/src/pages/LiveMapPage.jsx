import { useMemo, useState } from 'react';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  Tooltip as LeafletTooltip,
} from 'react-leaflet';
import { ArrowRight, Layers, MapPin, Zap } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';

const AUSTIN_CENTER = [30.2685, -97.734];

function getDeviceMarkerColor(device) {
  if (device.operatingState === 'FAULT' || device.batteryState === 'FAULT') {
    return '#ef4444'; // Red: Faulty device
  }
  if (device.type === 'SOLAR_PANEL') {
    return device.operatingState === 'LOW_GENERATION' ? '#eab308' : '#10b981'; // Yellow vs Green
  }
  if (device.type === 'HOME_BATTERY') {
    if (device.batteryState === 'CHARGING') return '#3b82f6'; // Blue
    if (device.batteryState === 'DISCHARGING') return '#f97316'; // Orange
    return '#94a3b8'; // Idle
  }
  return '#06b6d4'; // Cyan: Distribution Zone Feeder Monitor
}

export default function LiveMapPage({ devices, overview }) {
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState(null);
  const [darkMap, setDarkMap] = useState(true);

  const filteredDevices = useMemo(() => {
    return (devices || []).filter((d) => {
      if (typeFilter === 'FAULT') {
        if (d.operatingState !== 'FAULT' && d.batteryState !== 'FAULT') return false;
      } else if (typeFilter !== 'ALL' && d.type !== typeFilter) {
        return false;
      }
      if (zoneFilter !== 'ALL' && d.zoneId !== zoneFilter) return false;
      return true;
    });
  }, [devices, typeFilter, zoneFilter]);

  const selectedDevice = useMemo(
    () => (devices || []).find((d) => d.deviceId === selectedId) || null,
    [devices, selectedId]
  );

  const zones = overview?.zones || [];
  const redistributions = overview?.activeRedistributions || [];

  return (
    <div className="space-y-4">
      {/* Controls & Legend */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'ALL', label: `All Nodes (${devices.length})` },
            { id: 'SOLAR_PANEL', label: 'Solar Panels' },
            { id: 'HOME_BATTERY', label: 'Home Batteries' },
            { id: 'GRID_MONITOR', label: 'Zone Monitors' },
            { id: 'FAULT', label: 'Faulty Only' },
          ].map((btn) => (
            <button
              key={btn.id}
              onClick={() => setTypeFilter(btn.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                typeFilter === btn.id
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                  : 'bg-[#0a101d] text-slate-400 border-[#1e2b45] hover:text-white'
              }`}
            >
              {btn.label}
            </button>
          ))}

          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            <option value="ALL">All Zones</option>
            {zones.map((z) => (
              <option key={z.zoneId} value={z.zoneId}>
                {z.zoneId}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => setDarkMap((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0a101d] border border-[#1e2b45] text-xs text-slate-300 hover:text-white"
        >
          <Layers className="w-3.5 h-3.5 text-cyan-400" />
          {darkMap ? 'Dark OSM Grid' : 'Standard OSM'}
        </button>
      </div>

      {/* Required Color Legend */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-300">
        <span className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-emerald-500" />
          Green: Normal Solar Node
        </span>
        <span className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-yellow-500" />
          Yellow: Low Power Generation
        </span>
        <span className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-blue-500" />
          Blue: Charging Battery
        </span>
        <span className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-orange-500" />
          Orange: Discharging Battery
        </span>
        <span className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-red-500" />
          Red: Faulty Device
        </span>
        <span className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-cyan-400" />
          Cyan: Zone Feeder Monitor
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        {/* Interactive OpenStreetMap Canvas */}
        <div
          className={`xl:col-span-3 h-[580px] rounded-xl overflow-hidden border border-[#1e2b45] ${
            darkMap ? 'gridweaver-dark-map' : ''
          }`}
        >
          <MapContainer
            center={AUSTIN_CENTER}
            zoom={12}
            className="h-full w-full"
            scrollWheelZoom={true}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* Electricity Distribution Zone Boundaries */}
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
                  opacity: 0.55,
                  fillOpacity: 0.06,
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

            {/* Animated Power Redistribution Flow Lines */}
            {redistributions.map((flow) => (
              <Polyline
                key={flow.id}
                positions={[
                  [flow.fromLat, flow.fromLng],
                  [flow.toLat, flow.toLng],
                ]}
                pathOptions={{
                  color: '#22d3ee',
                  weight: 4,
                  opacity: 0.9,
                  className: 'power-flow-line',
                }}
              >
                <Popup>
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-cyan-300">
                      Power Redistribution: {flow.fromZoneId} → {flow.toZoneId}
                    </p>
                    <p>Transfer: {flow.powerTransferredKw.toFixed(1)} kW</p>
                    <p className="text-slate-400">{flow.reason}</p>
                  </div>
                </Popup>
              </Polyline>
            ))}

            {/* Live IoT Device Markers */}
            {filteredDevices.map((device) => {
              const color = getDeviceMarkerColor(device);
              const isBattery = device.type === 'HOME_BATTERY';
              const isMonitor = device.type === 'GRID_MONITOR';
              return (
                <CircleMarker
                  key={device.deviceId}
                  center={[device.latitude, device.longitude]}
                  radius={isMonitor ? 8 : isBattery ? 6.5 : 5.5}
                  pathOptions={{
                    color: selectedId === device.deviceId ? '#ffffff' : color,
                    weight: selectedId === device.deviceId ? 2.5 : 1.5,
                    fillColor: color,
                    fillOpacity: 0.88,
                  }}
                  eventHandlers={{
                    click: () => setSelectedId(device.deviceId),
                  }}
                >
                  <Popup>
                    <div className="min-w-[220px] space-y-1.5 text-xs">
                      <div className="flex items-center justify-between border-b border-slate-700 pb-1">
                        <span className="font-mono font-bold text-cyan-300">
                          {device.deviceId}
                        </span>
                        <span className="font-semibold text-white">
                          {device.operatingState}
                        </span>
                      </div>
                      <p>
                        <span className="text-slate-400">Type:</span> {device.type}
                      </p>
                      <p>
                        <span className="text-slate-400">Generation:</span>{' '}
                        {device.currentGenerationKw.toFixed(2)} kW
                      </p>
                      <p>
                        <span className="text-slate-400">Consumption:</span>{' '}
                        {device.currentConsumptionKw.toFixed(2)} kW
                      </p>
                      {device.type === 'HOME_BATTERY' && (
                        <p>
                          <span className="text-slate-400">Battery %:</span>{' '}
                          {device.batteryPercentage.toFixed(1)}%
                        </p>
                      )}
                      <p>
                        <span className="text-slate-400">Location:</span> {device.zoneId}{' '}
                        ({device.latitude.toFixed(4)}, {device.longitude.toFixed(4)})
                      </p>
                      <p>
                        <span className="text-slate-400">Last Update:</span>{' '}
                        {new Date(device.lastUpdated).toLocaleTimeString()}
                      </p>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
          </MapContainer>
        </div>

        {/* Side Device & Redistribution Inspector */}
        <div className="space-y-4">
          <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <MapPin className="w-4 h-4 text-cyan-400" />
              Selected Node Telemetry
            </div>

            {selectedDevice ? (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-cyan-300 text-sm">
                    {selectedDevice.deviceId}
                  </span>
                  <StatusBadge value={selectedDevice.operatingState} />
                </div>
                <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Device Type</span>
                    <span className="font-mono text-slate-200">{selectedDevice.type}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Power Generation</span>
                    <span className="font-mono text-emerald-400">
                      {selectedDevice.currentGenerationKw.toFixed(2)} kW
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Power Consumption</span>
                    <span className="font-mono text-orange-400">
                      {selectedDevice.currentConsumptionKw.toFixed(2)} kW
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Battery Charge</span>
                    <span className="font-mono text-blue-400">
                      {selectedDevice.type === 'HOME_BATTERY'
                        ? `${selectedDevice.batteryPercentage.toFixed(1)}%`
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Operating State</span>
                    <span className="font-mono text-white">
                      {selectedDevice.operatingState}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Zone</span>
                    <span className="font-mono text-slate-200">
                      {selectedDevice.zoneId}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Coordinates</span>
                    <span className="font-mono text-slate-200">
                      {selectedDevice.latitude.toFixed(4)}, {selectedDevice.longitude.toFixed(4)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Last Update</span>
                    <span className="font-mono text-slate-300">
                      {new Date(selectedDevice.lastUpdated).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
                {selectedDevice.faultReason && (
                  <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-500/40 text-red-300">
                    Fault: {selectedDevice.faultReason}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 leading-relaxed">
                Click any marker on the OpenStreetMap grid to inspect real-time device
                generation, battery SoC, state, and GPS coordinates.
              </p>
            )}
          </div>

          <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Zap className="w-4 h-4 text-cyan-400" />
              Active Grid Flows
            </div>
            {redistributions.length === 0 ? (
              <p className="text-xs text-slate-400">
                All zones currently self-balanced; no inter-zone power redistribution active.
              </p>
            ) : (
              <div className="space-y-2">
                {redistributions.map((flow) => (
                  <div
                    key={flow.id}
                    className="bg-[#0a101d] border border-cyan-500/30 rounded-lg p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="flex items-center gap-1.5 text-white">
                        <span className="text-emerald-400">{flow.fromZoneId}</span>
                        <ArrowRight className="w-3 h-3 text-cyan-400" />
                        <span className="text-orange-400">{flow.toZoneId}</span>
                      </span>
                      <span className="text-cyan-300 font-semibold">
                        {flow.powerTransferredKw.toFixed(1)} kW
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{flow.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
