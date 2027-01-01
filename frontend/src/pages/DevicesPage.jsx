import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  Plus,
  Power,
  PowerOff,
  Router,
  Search,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { extractErrorMessage, gridApi } from '../api/gridApi';
import StatusBadge from '../components/StatusBadge';
import { EmptyState } from '../components/UiPrimitives';
import { useDebounce } from '../hooks/useDebounce';

const PAGE_SIZE = 18;

export default function DevicesPage({ devices, onDataChanged, onViewOnMap }) {
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 220);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [showRegister, setShowRegister] = useState(false);
  const [newDevice, setNewDevice] = useState({
    deviceId: '',
    name: '',
    type: 'SOLAR_PANEL',
    zoneId: 'ZONE-A',
    latitude: 30.3125,
    longitude: -97.7415,
    ratedCapacityKw: 6.0,
    batteryCapacityKwh: 20.0,
    batteryPercentage: 65.0,
    simulated: true,
  });

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return (devices || []).filter((d) => {
      if (typeFilter !== 'ALL' && d.type !== typeFilter) return false;
      if (zoneFilter !== 'ALL' && d.zoneId !== zoneFilter) return false;
      if (stateFilter !== 'ALL' && d.operatingState !== stateFilter) return false;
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
  }, [devices, debouncedSearch, typeFilter, zoneFilter, stateFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  async function updateStatus(device, operatingState, connectionActive, reason) {
    setBusyId(device.deviceId);
    setFeedback(null);
    try {
      await gridApi.updateDeviceStatus(device.deviceId, {
        operatingState,
        connectionActive,
        reason,
      });
      setFeedback({
        ok: true,
        text: `Updated ${device.deviceId} status to ${operatingState} via Virtual Thread Ingestion.`,
      });
      await onDataChanged?.();
    } catch (err) {
      setFeedback({ ok: false, text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setBusyId('register');
    setFeedback(null);
    try {
      const created = await gridApi.registerDevice(newDevice);
      setFeedback({
        ok: true,
        text: `Registered new IoT node ${created.deviceId} via Project Loom Virtual Thread.`,
      });
      setShowRegister(false);
      setNewDevice((prev) => ({ ...prev, deviceId: '', name: '' }));
      await onDataChanged?.();
    } catch (err) {
      setFeedback({ ok: false, text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`flex items-center justify-between px-4 py-2.5 rounded-xl border text-xs ${
            feedback.ok
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : 'bg-red-950/40 border-red-500/40 text-red-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search, Filters & Register Button */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Debounced search by ID, name, or zone..."
            className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-2.5 py-2 text-slate-200"
          >
            <option value="ALL">All Categories</option>
            <option value="SOLAR_PANEL">Solar Panels</option>
            <option value="HOME_BATTERY">Battery Storage</option>
            <option value="GRID_MONITOR">Distribution Nodes</option>
          </select>

          <select
            value={zoneFilter}
            onChange={(e) => {
              setZoneFilter(e.target.value);
              setPage(1);
            }}
            className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-2.5 py-2 text-slate-200"
          >
            <option value="ALL">All Zones</option>
            <option value="ZONE-A">ZONE-A</option>
            <option value="ZONE-B">ZONE-B</option>
            <option value="ZONE-C">ZONE-C</option>
            <option value="ZONE-D">ZONE-D</option>
          </select>

          <select
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setPage(1);
            }}
            className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-2.5 py-2 text-slate-200"
          >
            <option value="ALL">All States</option>
            <option value="NORMAL">NORMAL</option>
            <option value="LOW_GENERATION">LOW GENERATION</option>
            <option value="CHARGING">CHARGING</option>
            <option value="DISCHARGING">DISCHARGING</option>
            <option value="IDLE">IDLE</option>
            <option value="FAULT">FAULT</option>
            <option value="OFFLINE">OFFLINE</option>
          </select>

          <button
            onClick={() => setShowRegister(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Register Device
          </button>
        </div>
      </div>

      {/* Paginated Device Table */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1e2b45] flex items-center justify-between text-xs text-slate-400">
          <span className="inline-flex items-center gap-2">
            <Router className="w-4 h-4 text-cyan-400" />
            Showing {pageItems.length} of {filtered.length} matching IoT nodes
          </span>
          <span className="font-mono">
            Page {safePage} / {totalPages}
          </span>
        </div>

        {pageItems.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No devices match current filters"
              description="Try clearing search keywords or switching category/zone filters."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0a101d] border-b border-[#1e2b45] text-slate-400 uppercase tracking-wider font-mono text-[11px]">
                  <th className="py-3 px-4">Device ID</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Zone</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Generation</th>
                  <th className="py-3 px-4">Consumption</th>
                  <th className="py-3 px-4">Health</th>
                  <th className="py-3 px-4">Connectivity</th>
                  <th className="py-3 px-4">Updated</th>
                  <th className="py-3 px-4 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2b45]/70">
                {pageItems.map((d) => (
                  <tr key={d.deviceId} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono font-semibold text-cyan-300">{d.deviceId}</div>
                      <div className="text-[11px] text-slate-400">{d.name}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300">{d.type}</td>
                    <td className="py-3 px-4 font-mono text-slate-300">{d.zoneId}</td>
                    <td className="py-3 px-4">
                      <StatusBadge value={d.operatingState} />
                    </td>
                    <td className="py-3 px-4 font-mono text-emerald-400 tabular-nums">
                      {d.currentGenerationKw.toFixed(2)} kW
                    </td>
                    <td className="py-3 px-4 font-mono text-orange-400 tabular-nums">
                      {d.currentConsumptionKw.toFixed(2)} kW
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-200 tabular-nums">
                      {(d.deviceHealthPct ?? d.stateOfHealthPct ?? 98).toFixed(1)}%
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge value={d.connectivityStatus || (d.connectionActive ? 'ONLINE' : 'OFFLINE')} />
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400">
                      {new Date(d.lastUpdated).toLocaleTimeString()}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onViewOnMap?.(d.deviceId, 'map')}
                          className="p-1.5 rounded bg-[#0a101d] hover:bg-slate-800 border border-[#1e2b45] text-cyan-300"
                          title="Locate on GIS Map"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                        </button>
                        {d.operatingState !== 'OFFLINE' ? (
                          <button
                            disabled={busyId === d.deviceId}
                            onClick={() =>
                              updateStatus(d, 'OFFLINE', false, 'Operator marked node offline')
                            }
                            className="p-1.5 rounded bg-slate-700/40 hover:bg-slate-700 border border-slate-600 text-slate-300"
                            title="Set Offline"
                          >
                            <PowerOff className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            disabled={busyId === d.deviceId}
                            onClick={() =>
                              updateStatus(
                                d,
                                d.type === 'HOME_BATTERY' ? 'IDLE' : 'NORMAL',
                                true,
                                'Operator restored node online'
                              )
                            }
                            className="p-1.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300"
                            title="Bring Online"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {d.operatingState !== 'FAULT' ? (
                          <button
                            disabled={busyId === d.deviceId}
                            onClick={() =>
                              updateStatus(d, 'FAULT', true, 'Manual fault check')
                            }
                            className="p-1.5 rounded bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300"
                            title="Simulate Fault"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            disabled={busyId === d.deviceId}
                            onClick={() =>
                              updateStatus(
                                d,
                                d.type === 'HOME_BATTERY' ? 'IDLE' : 'NORMAL',
                                true,
                                'Operator recovered device'
                              )
                            }
                            className="p-1.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300"
                            title="Recover Fault"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        <div className="px-4 py-3 bg-[#0a101d] border-t border-[#1e2b45] flex items-center justify-between text-xs">
          <span className="text-slate-400 font-mono">
            {filtered.length} total devices
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d1424] border border-[#1e2b45] text-slate-300 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <span className="font-mono text-slate-300 px-2">
              {safePage} / {totalPages}
            </span>
            <button
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d1424] border border-[#1e2b45] text-slate-300 disabled:opacity-40"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Register Device Modal */}
      {showRegister && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form
            onSubmit={handleRegister}
            className="w-full max-w-lg bg-[#0d1424] border border-[#283959] rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#1e2b45] flex items-center justify-between">
              <h4 className="text-sm font-semibold text-white">
                Register Simulated IoT Node
              </h4>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 block">Device ID</span>
                <input
                  required
                  value={newDevice.deviceId}
                  onChange={(e) => setNewDevice({ ...newDevice, deviceId: e.target.value })}
                  placeholder="SOLAR-101"
                  className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Name</span>
                <input
                  required
                  value={newDevice.name}
                  onChange={(e) => setNewDevice({ ...newDevice, name: e.target.value })}
                  placeholder="North Solar Rooftop"
                  className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Category</span>
                <select
                  value={newDevice.type}
                  onChange={(e) => setNewDevice({ ...newDevice, type: e.target.value })}
                  className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 text-white"
                >
                  <option value="SOLAR_PANEL">SOLAR_PANEL</option>
                  <option value="HOME_BATTERY">HOME_BATTERY</option>
                  <option value="GRID_MONITOR">GRID_MONITOR</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Zone</span>
                <select
                  value={newDevice.zoneId}
                  onChange={(e) => setNewDevice({ ...newDevice, zoneId: e.target.value })}
                  className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 text-white"
                >
                  <option value="ZONE-A">ZONE-A</option>
                  <option value="ZONE-B">ZONE-B</option>
                  <option value="ZONE-C">ZONE-C</option>
                  <option value="ZONE-D">ZONE-D</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Latitude</span>
                <input
                  type="number"
                  step="0.0001"
                  value={newDevice.latitude}
                  onChange={(e) =>
                    setNewDevice({ ...newDevice, latitude: Number(e.target.value) })
                  }
                  className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Longitude</span>
                <input
                  type="number"
                  step="0.0001"
                  value={newDevice.longitude}
                  onChange={(e) =>
                    setNewDevice({ ...newDevice, longitude: Number(e.target.value) })
                  }
                  className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Rated Capacity (kW)</span>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={newDevice.ratedCapacityKw}
                  onChange={(e) =>
                    setNewDevice({ ...newDevice, ratedCapacityKw: Number(e.target.value) })
                  }
                  className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
                />
              </label>
              {newDevice.type === 'HOME_BATTERY' && (
                <label className="space-y-1">
                  <span className="text-slate-400 block">Initial Battery %</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={newDevice.batteryPercentage}
                    onChange={(e) =>
                      setNewDevice({
                        ...newDevice,
                        batteryPercentage: Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
                  />
                </label>
              )}
            </div>
            <div className="px-5 py-3 bg-[#0a101d] border-t border-[#1e2b45] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="px-3.5 py-1.5 rounded-lg bg-[#111a2e] border border-[#1e2b45] text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === 'register'}
                className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
              >
                Register Node
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
