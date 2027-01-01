import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BatteryCharging,
  CheckCircle2,
  Cpu,
  History,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Square,
  Thermometer,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { extractErrorMessage, gridApi } from '../api/gridApi';
import StatusBadge from '../components/StatusBadge';
import { ConfirmDialog, EmptyState } from '../components/UiPrimitives';
import { useDebounce } from '../hooks/useDebounce';

function CircularSocGauge({ percentage, state }) {
  const pct = Math.max(0, Math.min(100, percentage || 0));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  const strokeColor =
    state === 'FAULT'
      ? '#ef4444'
      : state === 'CHARGING'
      ? '#3b82f6'
      : state === 'DISCHARGING'
      ? '#f97316'
      : '#10b981';

  return (
    <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
      <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
        <circle
          cx="32"
          cy="32"
          r={radius}
          stroke="#1e293b"
          strokeWidth="5"
          fill="none"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          stroke={strokeColor}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          fill="none"
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xs font-bold font-mono text-white tabular-nums">
          {pct.toFixed(0)}%
        </span>
        <span className="text-[9px] text-slate-400 uppercase">SOC</span>
      </div>
    </div>
  );
}

export default function BatteriesPage({ batteries, onDataChanged }) {
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 200);
  const [stateFilter, setStateFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');

  const [selectedBatteryId, setSelectedBatteryId] = useState(null);
  const [details, setDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [confirmState, setConfirmState] = useState(null);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return (batteries || []).filter((b) => {
      if (stateFilter !== 'ALL' && b.batteryState !== stateFilter) return false;
      if (zoneFilter !== 'ALL' && b.zoneId !== zoneFilter) return false;
      if (
        q &&
        !b.deviceId.toLowerCase().includes(q) &&
        !(b.name || '').toLowerCase().includes(q) &&
        !b.zoneId.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [batteries, debouncedSearch, stateFilter, zoneFilter]);

  const counts = useMemo(() => {
    const map = { CHARGING: 0, DISCHARGING: 0, IDLE: 0, FAULT: 0 };
    (batteries || []).forEach((b) => {
      if (map[b.batteryState] !== undefined) map[b.batteryState] += 1;
    });
    return map;
  }, [batteries]);

  const selectedBattery = useMemo(
    () => (batteries || []).find((b) => b.deviceId === selectedBatteryId) || null,
    [batteries, selectedBatteryId]
  );

  function loadBatteryDetails(batteryId) {
    setSelectedBatteryId(batteryId);
    setDetailsLoading(true);
    gridApi
      .getBatteryDetails(batteryId)
      .then((res) => setDetails(res))
      .catch(() => {})
      .finally(() => setDetailsLoading(false));
  }

  // Keep detail panel synchronized when selected battery updates via WebSocket
  useEffect(() => {
    if (!selectedBatteryId || !selectedBattery) return;
    gridApi
      .getBatteryDetails(selectedBatteryId)
      .then((res) => setDetails(res))
      .catch(() => {});
  }, [selectedBattery?.lastUpdated, selectedBattery?.batteryState]); // eslint-disable-line react-hooks/exhaustive-deps

  async function executeTransition(batteryId, event, reason) {
    setBusyId(batteryId);
    setFeedback(null);
    try {
      const res = await gridApi.transitionBattery(batteryId, event, reason);
      setFeedback({
        ok: res.accepted,
        text: `${res.batteryId}: ${res.previousState} → ${res.newState} (${res.message})`,
      });
      await onDataChanged?.();
      if (selectedBatteryId === batteryId) {
        loadBatteryDetails(batteryId);
      }
    } catch (err) {
      const data = err?.response?.data;
      if (data && data.batteryId) {
        setFeedback({
          ok: false,
          text: `Spring State Machine denied ${data.event} for ${data.batteryId}: ${data.message}`,
        });
      } else {
        setFeedback({ ok: false, text: extractErrorMessage(err) });
      }
    } finally {
      setBusyId(null);
    }
  }

  function requestTransition(battery, event, requiresConfirm = false) {
    const labelMap = {
      START_CHARGING: 'Start Charging',
      STOP_CHARGING: 'Stop Charging',
      START_DISCHARGING: 'Start Discharging',
      STOP_DISCHARGING: 'Stop Discharging',
      DEVICE_FAILURE: 'Simulate Fault',
      RECOVER_DEVICE: 'Reset Fault',
    };
    if (!requiresConfirm) {
      executeTransition(
        battery.deviceId,
        event,
        `Manual BESS operator command: ${labelMap[event] || event}`
      );
      return;
    }
    setConfirmState({
      title: `Confirm ${labelMap[event] || event}`,
      message: `Send "${event}" through Spring State Machine for ${battery.deviceId} (current state: ${battery.batteryState}, SOC: ${battery.batteryPercentage.toFixed(1)}%)?`,
      danger: event === 'DEVICE_FAILURE' || event === 'RECOVER_DEVICE',
      confirmLabel: labelMap[event] || 'Confirm',
      onConfirm: () => {
        setConfirmState(null);
        executeTransition(
          battery.deviceId,
          event,
          `Confirmed manual operator action: ${labelMap[event] || event}`
        );
      },
    });
  }

  return (
    <div className="space-y-5">
      {/* State Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { key: 'CHARGING', label: 'CHARGING', accent: 'border-blue-500/35 text-blue-400' },
          { key: 'DISCHARGING', label: 'DISCHARGING', accent: 'border-orange-500/35 text-orange-400' },
          { key: 'IDLE', label: 'IDLE', accent: 'border-emerald-500/30 text-emerald-400' },
          { key: 'FAULT', label: 'FAULT', accent: 'border-red-500/35 text-red-400' },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setStateFilter((cur) => (cur === item.key ? 'ALL' : item.key))}
            className={`text-left bg-[#0d1424] border rounded-xl p-4 transition-all ${
              stateFilter === item.key
                ? 'border-cyan-400 shadow-lg shadow-cyan-500/10'
                : item.accent
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase text-slate-400">{item.label}</span>
              <StatusBadge value={item.key} />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
              {counts[item.key]}
            </p>
          </button>
        ))}
      </div>

      {/* API / State Machine Notification */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
            feedback.ok
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : 'bg-amber-950/40 border-amber-500/40 text-amber-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search Battery ID, Name, or Zone..."
            className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            <option value="ALL">All Zones</option>
            <option value="ZONE-A">ZONE-A</option>
            <option value="ZONE-B">ZONE-B</option>
            <option value="ZONE-C">ZONE-C</option>
            <option value="ZONE-D">ZONE-D</option>
          </select>

          {['ALL', 'CHARGING', 'DISCHARGING', 'IDLE', 'FAULT'].map((st) => (
            <button
              key={st}
              onClick={() => setStateFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                stateFilter === st
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-[#0a101d] border-[#1e2b45] text-slate-400 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* BESS Overview Cards + Detail Side Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={selectedBattery ? 'xl:col-span-7' : 'xl:col-span-12'}>
          {filtered.length === 0 ? (
            <EmptyState
              title="No battery storage units match your filter"
              description="Try clearing the search query or switching the state/zone filter."
            />
          ) : (
            <div
              className={`grid grid-cols-1 ${
                selectedBattery ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'
              } gap-4`}
            >
              {filtered.map((bat) => {
                const state = bat.batteryState || 'IDLE';
                const pct = bat.batteryPercentage || 0;
                const soh = bat.stateOfHealthPct ?? 97.0;
                const temp = bat.temperatureC ?? 27.5;
                const availEnergy = (bat.batteryCapacityKwh * pct) / 100.0;
                const powerKw =
                  state === 'DISCHARGING'
                    ? bat.currentGenerationKw
                    : state === 'CHARGING'
                    ? bat.currentConsumptionKw
                    : 0;
                const selected = selectedBatteryId === bat.deviceId;

                const cardBorder = selected
                  ? 'border-cyan-400 shadow-lg shadow-cyan-500/10'
                  : state === 'FAULT'
                  ? 'border-red-500/50'
                  : state === 'DISCHARGING'
                  ? 'border-orange-500/40'
                  : state === 'CHARGING'
                  ? 'border-blue-500/40'
                  : 'border-[#1e2b45]';

                return (
                  <div
                    key={bat.deviceId}
                    onClick={() => loadBatteryDetails(bat.deviceId)}
                    className={`cursor-pointer bg-[#0d1424] border ${cardBorder} rounded-xl p-4 space-y-3.5 hover:border-slate-500/80 transition-all`}
                  >
                    {/* Top Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-cyan-300">
                            {bat.deviceId}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400">
                            <Wifi
                              className={`w-3 h-3 ${
                                bat.connectivityStatus === 'OFFLINE'
                                  ? 'text-slate-500'
                                  : bat.connectivityStatus === 'DEGRADED'
                                  ? 'text-amber-400'
                                  : 'text-emerald-400'
                              }`}
                            />
                            {bat.connectivityStatus || 'ONLINE'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 font-mono mt-0.5">
                          {bat.zoneId}
                        </p>
                      </div>
                      <StatusBadge value={state} />
                    </div>

                    {/* Circular SOC + Capacity Bar */}
                    <div className="flex items-center gap-4">
                      <CircularSocGauge percentage={pct} state={state} />
                      <div className="flex-1 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Energy Stored</span>
                          <span className="font-mono text-white tabular-nums">
                            {availEnergy.toFixed(1)} / {bat.batteryCapacityKwh.toFixed(1)} kWh
                          </span>
                        </div>
                        <div className="relative w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 ${
                              state === 'FAULT'
                                ? 'bg-red-500'
                                : state === 'CHARGING'
                                ? 'bg-blue-500'
                                : state === 'DISCHARGING'
                                ? 'bg-orange-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                          {(state === 'CHARGING' || state === 'DISCHARGING') && (
                            <div className="absolute inset-0 w-1/3 bg-white/25 blur-[2px] bess-charge-sweep" />
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="text-slate-400">
                            SOH: <strong className="text-emerald-400">{soh.toFixed(1)}%</strong>
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 ${
                              temp > 45
                                ? 'text-red-400'
                                : temp > 35
                                ? 'text-orange-300'
                                : 'text-cyan-300'
                            }`}
                          >
                            <Thermometer className="w-3 h-3" />
                            {temp.toFixed(1)}°C
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Power & Quick Controls */}
                    <div className="pt-2.5 border-t border-[#1e2b45] flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="text-[11px] text-slate-400 block">
                          {state === 'CHARGING'
                            ? 'Charging Draw'
                            : state === 'DISCHARGING'
                            ? 'Discharge Output'
                            : 'Active Power'}
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            state === 'CHARGING'
                              ? 'text-blue-400'
                              : state === 'DISCHARGING'
                              ? 'text-orange-400'
                              : 'text-slate-300'
                          }`}
                        >
                          {state === 'CHARGING' ? '-' : state === 'DISCHARGING' ? '+' : ''}
                          {powerKw.toFixed(2)} kW
                        </span>
                      </div>

                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {state !== 'CHARGING' && state !== 'FAULT' && (
                          <button
                            disabled={busyId === bat.deviceId}
                            onClick={() => requestTransition(bat, 'START_CHARGING', false)}
                            className="px-2 py-1 rounded bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-[11px] text-blue-300"
                          >
                            Charge
                          </button>
                        )}
                        {state === 'CHARGING' && (
                          <button
                            disabled={busyId === bat.deviceId}
                            onClick={() => requestTransition(bat, 'STOP_CHARGING', false)}
                            className="px-2 py-1 rounded bg-slate-700/50 hover:bg-slate-700 border border-slate-600 text-[11px] text-slate-200"
                          >
                            Stop
                          </button>
                        )}
                        {state !== 'DISCHARGING' && state !== 'FAULT' && (
                          <button
                            disabled={busyId === bat.deviceId}
                            onClick={() => requestTransition(bat, 'START_DISCHARGING', true)}
                            className="px-2 py-1 rounded bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/35 text-[11px] text-orange-300"
                          >
                            Discharge
                          </button>
                        )}
                        {state === 'FAULT' && (
                          <button
                            disabled={busyId === bat.deviceId}
                            onClick={() => requestTransition(bat, 'RECOVER_DEVICE', true)}
                            className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] text-emerald-300"
                          >
                            Reset Fault
                          </button>
                        )}
                        <button
                          onClick={() => loadBatteryDetails(bat.deviceId)}
                          className="p-1.5 rounded bg-[#0a101d] hover:bg-slate-800 border border-[#1e2b45] text-slate-300"
                          title="View History & Specs"
                        >
                          <History className="w-3.5 h-3.5 text-cyan-400" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* BESS Detailed Side Panel */}
        {selectedBattery && (
          <div className="xl:col-span-5 bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 space-y-4 sticky top-20 max-h-[82vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#1e2b45]">
              <div>
                <div className="flex items-center gap-2">
                  <BatteryCharging className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-base font-bold font-mono text-white">
                    {selectedBattery.deviceId}
                  </h3>
                  <StatusBadge value={selectedBattery.batteryState || 'IDLE'} />
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {selectedBattery.name} · {selectedBattery.zoneName}
                </p>
              </div>
              <button
                onClick={() => setSelectedBatteryId(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Electrical Specifications */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-2.5">
                <span className="text-[10px] text-slate-400 uppercase block">SOC</span>
                <span className="text-sm font-bold font-mono text-white">
                  {selectedBattery.batteryPercentage.toFixed(1)}%
                </span>
              </div>
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-2.5">
                <span className="text-[10px] text-slate-400 uppercase block">SOH</span>
                <span className="text-sm font-bold font-mono text-emerald-400">
                  {(selectedBattery.stateOfHealthPct ?? 97).toFixed(1)}%
                </span>
              </div>
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-2.5">
                <span className="text-[10px] text-slate-400 uppercase block">Voltage</span>
                <span className="text-sm font-bold font-mono text-cyan-300">
                  {(selectedBattery.voltageV ?? 410).toFixed(1)} V
                </span>
              </div>
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-2.5">
                <span className="text-[10px] text-slate-400 uppercase block">Current</span>
                <span className="text-sm font-bold font-mono text-slate-200">
                  {(selectedBattery.currentA ?? 0).toFixed(1)} A
                </span>
              </div>
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-2.5">
                <span className="text-[10px] text-slate-400 uppercase block">Temp</span>
                <span className="text-sm font-bold font-mono text-amber-300">
                  {(selectedBattery.temperatureC ?? 27.5).toFixed(1)} °C
                </span>
              </div>
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-2.5">
                <span className="text-[10px] text-slate-400 uppercase block">Capacity</span>
                <span className="text-sm font-bold font-mono text-white">
                  {selectedBattery.batteryCapacityKwh.toFixed(1)} kWh
                </span>
              </div>
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-2.5">
                <span className="text-[10px] text-slate-400 uppercase block">Charge Pwr</span>
                <span className="text-sm font-bold font-mono text-blue-400">
                  {selectedBattery.batteryState === 'CHARGING'
                    ? selectedBattery.currentConsumptionKw.toFixed(2)
                    : '0.00'}{' '}
                  kW
                </span>
              </div>
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-2.5">
                <span className="text-[10px] text-slate-400 uppercase block">Disch. Pwr</span>
                <span className="text-sm font-bold font-mono text-orange-400">
                  {selectedBattery.batteryState === 'DISCHARGING'
                    ? selectedBattery.currentGenerationKw.toFixed(2)
                    : '0.00'}{' '}
                  kW
                </span>
              </div>
            </div>

            {/* Spring State Machine Controls */}
            <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3 space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Spring State Machine Controls
              </p>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  disabled={busyId === selectedBattery.deviceId}
                  onClick={() => requestTransition(selectedBattery, 'START_CHARGING', false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-blue-300"
                >
                  <Play className="w-3.5 h-3.5" />
                  Start Charging
                </button>
                <button
                  disabled={busyId === selectedBattery.deviceId}
                  onClick={() =>
                    requestTransition(
                      selectedBattery,
                      selectedBattery.batteryState === 'DISCHARGING'
                        ? 'STOP_DISCHARGING'
                        : 'STOP_CHARGING',
                      false
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700/40 hover:bg-slate-700/70 border border-slate-600 text-slate-200"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop Charging / Standby
                </button>
                <button
                  disabled={busyId === selectedBattery.deviceId}
                  onClick={() => requestTransition(selectedBattery, 'START_DISCHARGING', true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/35 border border-orange-500/40 text-orange-300"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Start Discharging
                </button>
                <button
                  disabled={busyId === selectedBattery.deviceId}
                  onClick={() => requestTransition(selectedBattery, 'RECOVER_DEVICE', true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-emerald-300"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Fault
                </button>
                <button
                  disabled={busyId === selectedBattery.deviceId}
                  onClick={() => requestTransition(selectedBattery, 'DEVICE_FAILURE', true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 border border-red-500/40 text-red-300"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Test Fault
                </button>
              </div>
            </div>

            {/* Historical SOC & Temperature Charts */}
            <div className="grid grid-cols-1 gap-3">
              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Historical State of Charge (SOC %)
                </p>
                <div className="h-32">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={details?.telemetryHistory || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                      <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={10} />
                      <YAxis domain={[0, 100]} stroke="#64748b" fontSize={10} width={32} />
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
                        dataKey="batteryPercentage"
                        name="SOC %"
                        stroke="#3b82f6"
                        fill="#3b82f633"
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Historical Battery Temperature (°C)
                </p>
                <div className="h-32">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={details?.telemetryHistory || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                      <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={10} />
                      <YAxis stroke="#64748b" fontSize={10} width={32} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#1e2b45',
                          borderRadius: 8,
                          fontSize: 11,
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="temperatureC"
                        name="Temp (°C)"
                        stroke="#f97316"
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Visual State Transition Timeline */}
            <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                  <Cpu className="w-3.5 h-3.5" />
                  Spring State Machine Transition Timeline
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  {detailsLoading ? 'Refreshing...' : `${(details?.transitionHistory || []).length} transitions`}
                </span>
              </div>

              {(details?.transitionHistory || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No state transitions recorded for {selectedBattery.deviceId} yet. Trigger a
                  control or Storm simulation to inspect live State Machine transitions.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {details.transitionHistory.map((t) => (
                    <div
                      key={t.id}
                      className="relative pl-4 border-l-2 border-cyan-500/40 space-y-1 text-xs"
                    >
                      <span className="w-2 h-2 rounded-full bg-cyan-400 absolute -left-[5px] top-1.5" />
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 font-mono">
                          <StatusBadge value={t.previousState} />
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                          <StatusBadge value={t.newState} />
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                            t.automatic
                              ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                              : 'bg-purple-500/10 border-purple-500/30 text-purple-300'
                          }`}
                        >
                          {t.automatic ? 'AUTOMATIC' : 'MANUAL'}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-300">
                        Event: <strong className="text-white">{t.triggeringEvent}</strong>{' '}
                        {!t.accepted && (
                          <span className="text-red-400 font-semibold">(DENIED)</span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400 leading-snug">{t.reason}</p>
                      <p className="text-[10px] font-mono text-slate-500">
                        {new Date(t.timestamp).toLocaleString()} · Source: {t.source}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Battery Events */}
            <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3 space-y-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Activity className="w-3.5 h-3.5 text-cyan-400" />
                Recent Battery Events
              </span>
              {(details?.recentEvents || []).length === 0 ? (
                <p className="text-xs text-slate-500">No battery events yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {details.recentEvents.slice(0, 6).map((evt) => (
                    <div
                      key={evt.id}
                      className="p-2 rounded bg-[#0d1424] border border-[#1e2b45] text-[11px] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-white truncate">{evt.title}</p>
                        <p className="text-slate-400 truncate">{evt.description}</p>
                      </div>
                      <StatusBadge value={evt.severity} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!confirmState}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        danger={confirmState?.danger || false}
        onConfirm={() => confirmState?.onConfirm?.()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
