import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Search } from 'lucide-react';
import { extractErrorMessage, gridApi } from '../api/gridApi';
import StatusBadge from '../components/StatusBadge';

export default function BatteriesPage({ batteries, onDataChanged }) {
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [feedback, setFeedback] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const filtered = useMemo(() => {
    return (batteries || []).filter((b) => {
      if (stateFilter !== 'ALL' && b.batteryState !== stateFilter) return false;
      if (
        search &&
        !b.deviceId.toLowerCase().includes(search.toLowerCase()) &&
        !b.zoneId.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [batteries, search, stateFilter]);

  const counts = useMemo(() => {
    const map = { CHARGING: 0, DISCHARGING: 0, IDLE: 0, FAULT: 0 };
    (batteries || []).forEach((b) => {
      if (map[b.batteryState] !== undefined) map[b.batteryState] += 1;
    });
    return map;
  }, [batteries]);

  async function handleTransition(batteryId, event) {
    setBusyId(batteryId);
    setFeedback(null);
    try {
      const res = await gridApi.transitionBattery(
        batteryId,
        event,
        `Manual operator command ${event}`
      );
      setFeedback({
        ok: res.accepted,
        text: `${res.batteryId}: ${res.previousState} → ${res.newState} (${res.message})`,
      });
      await onDataChanged?.();
    } catch (err) {
      const data = err?.response?.data;
      if (data && data.batteryId) {
        setFeedback({
          ok: false,
          text: `Denied by Spring State Machine for ${data.batteryId}: ${data.message}`,
        });
      } else {
        setFeedback({ ok: false, text: extractErrorMessage(err) });
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* State Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { key: 'CHARGING', label: 'CHARGING', color: 'border-blue-500/30 text-blue-400' },
          { key: 'DISCHARGING', label: 'DISCHARGING', color: 'border-orange-500/30 text-orange-400' },
          { key: 'IDLE', label: 'IDLE', color: 'border-slate-500/30 text-slate-300' },
          { key: 'FAULT', label: 'FAULT', color: 'border-red-500/30 text-red-400' },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setStateFilter((cur) => (cur === item.key ? 'ALL' : item.key))}
            className={`text-left bg-[#0d1424] border rounded-xl p-4 transition-colors ${
              stateFilter === item.key ? 'border-cyan-400' : item.color
            }`}
          >
            <p className="text-xs font-mono uppercase text-slate-400">{item.label}</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-white">
              {counts[item.key]}
            </p>
          </button>
        ))}
      </div>

      {/* State Machine Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-xs ${
            feedback.ok
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : 'bg-amber-950/40 border-amber-500/40 text-amber-300'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by Battery ID or Zone (e.g. BAT-001, ZONE-A)..."
            className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex flex-wrap gap-2">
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

      {/* Battery Table */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0a101d] border-b border-[#1e2b45] text-slate-400 uppercase tracking-wider font-mono text-[11px]">
                <th className="py-3.5 px-4">Battery ID</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4">Battery Capacity</th>
                <th className="py-3.5 px-4">Current Charge %</th>
                <th className="py-3.5 px-4">Current State</th>
                <th className="py-3.5 px-4">Power Output</th>
                <th className="py-3.5 px-4">Last Updated</th>
                <th className="py-3.5 px-4 text-right">State Machine Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2b45]/70">
              {filtered.map((bat) => {
                const pct = bat.batteryPercentage || 0;
                const powerOutput =
                  bat.batteryState === 'DISCHARGING'
                    ? `+${bat.currentGenerationKw.toFixed(2)} kW`
                    : bat.batteryState === 'CHARGING'
                    ? `-${bat.currentConsumptionKw.toFixed(2)} kW`
                    : '0.00 kW';
                return (
                  <tr key={bat.deviceId} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-cyan-300">
                      {bat.deviceId}
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      <div>{bat.zoneId}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {bat.latitude.toFixed(4)}, {bat.longitude.toFixed(4)}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-200">
                      {bat.batteryCapacityKwh.toFixed(1)} kWh
                    </td>
                    <td className="py-3 px-4 min-w-[150px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              pct < 20
                                ? 'bg-red-500'
                                : pct < 45
                                ? 'bg-amber-400'
                                : 'bg-emerald-400'
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                        <span className="font-mono text-slate-200 w-12 text-right tabular-nums">
                          {pct.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge value={bat.batteryState || 'IDLE'} />
                    </td>
                    <td
                      className={`py-3 px-4 font-mono tabular-nums ${
                        bat.batteryState === 'DISCHARGING'
                          ? 'text-orange-400'
                          : bat.batteryState === 'CHARGING'
                          ? 'text-blue-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {powerOutput}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400">
                      {new Date(bat.lastUpdated).toLocaleTimeString()}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        <button
                          disabled={busyId === bat.deviceId}
                          onClick={() => handleTransition(bat.deviceId, 'START_CHARGING')}
                          className="px-2 py-1 rounded bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-blue-300 disabled:opacity-40"
                        >
                          Charge
                        </button>
                        <button
                          disabled={busyId === bat.deviceId}
                          onClick={() => handleTransition(bat.deviceId, 'START_DISCHARGING')}
                          className="px-2 py-1 rounded bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 text-orange-300 disabled:opacity-40"
                        >
                          Discharge
                        </button>
                        {bat.batteryState === 'CHARGING' && (
                          <button
                            disabled={busyId === bat.deviceId}
                            onClick={() => handleTransition(bat.deviceId, 'STOP_CHARGING')}
                            className="px-2 py-1 rounded bg-slate-700/40 hover:bg-slate-700 border border-slate-600 text-slate-200 disabled:opacity-40"
                          >
                            Stop
                          </button>
                        )}
                        {bat.batteryState === 'DISCHARGING' && (
                          <button
                            disabled={busyId === bat.deviceId}
                            onClick={() => handleTransition(bat.deviceId, 'STOP_DISCHARGING')}
                            className="px-2 py-1 rounded bg-slate-700/40 hover:bg-slate-700 border border-slate-600 text-slate-200 disabled:opacity-40"
                          >
                            Stop
                          </button>
                        )}
                        {bat.batteryState !== 'FAULT' ? (
                          <button
                            disabled={busyId === bat.deviceId}
                            onClick={() => handleTransition(bat.deviceId, 'DEVICE_FAILURE')}
                            className="px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 disabled:opacity-40"
                          >
                            Fault
                          </button>
                        ) : (
                          <button
                            disabled={busyId === bat.deviceId}
                            onClick={() => handleTransition(bat.deviceId, 'RECOVER_DEVICE')}
                            className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 disabled:opacity-40"
                          >
                            Recover
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
