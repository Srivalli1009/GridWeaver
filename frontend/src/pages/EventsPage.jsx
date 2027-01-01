import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle,
  CheckCircle2,
  Download,
  Eye,
  MapPin,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { extractErrorMessage, gridApi } from '../api/gridApi';
import StatusBadge from '../components/StatusBadge';
import { EmptyState } from '../components/UiPrimitives';
import { useDebounce } from '../hooks/useDebounce';

export default function EventsPage({
  events,
  eventSummary,
  onEventMutated,
  onViewDevice,
}) {
  const [filterMode, setFilterMode] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 200);
  const [fromTime, setFromTime] = useState('');
  const [toTime, setToTime] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const summary = useMemo(() => {
    if (eventSummary) return eventSummary;
    const list = events || [];
    return {
      totalEvents: list.length,
      activeAlerts: list.filter((e) => e.severity === 'CRITICAL' && !e.resolved).length,
      criticalAlerts: list.filter((e) => e.severity === 'CRITICAL').length,
      unacknowledgedEvents: list.filter((e) => !e.acknowledged).length,
      resolvedEvents: list.filter((e) => e.resolved).length,
    };
  }, [eventSummary, events]);

  useEffect(() => {
    if (!selectedEvent) return;
    const updated = (events || []).find((e) => e.id === selectedEvent.id);
    if (updated) setSelectedEvent(updated);
  }, [events, selectedEvent]);

  const filteredEvents = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const fromMs = fromTime ? new Date(fromTime).getTime() : null;
    const toMs = toTime ? new Date(toTime).getTime() : null;

    return (events || []).filter((evt) => {
      if (filterMode === 'CRITICAL' && evt.severity !== 'CRITICAL') return false;
      if (filterMode === 'WARNING' && evt.severity !== 'WARNING') return false;
      if (filterMode === 'INFO' && evt.severity !== 'INFO') return false;
      if (filterMode === 'SUCCESS' && evt.severity !== 'SUCCESS') return false;
      if (filterMode === 'BATTERY' && evt.category !== 'BATTERY') return false;
      if (filterMode === 'DEVICE' && evt.category !== 'DEVICE') return false;
      if (filterMode === 'GRID' && evt.category !== 'GRID') return false;
      if (filterMode === 'SYSTEM' && evt.category !== 'SYSTEM') return false;

      if (fromMs || toMs) {
        const evtMs = new Date(evt.timestamp).getTime();
        if (fromMs && evtMs < fromMs) return false;
        if (toMs && evtMs > toMs) return false;
      }

      if (
        q &&
        !String(evt.deviceId || '').toLowerCase().includes(q) &&
        !String(evt.title || '').toLowerCase().includes(q) &&
        !String(evt.description || '').toLowerCase().includes(q) &&
        !String(evt.zoneId || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [events, filterMode, debouncedSearch, fromTime, toTime]);

  async function handleAcknowledge(eventId) {
    setBusyId(eventId);
    setFeedback(null);
    try {
      const updated = await gridApi.acknowledgeEvent(eventId);
      setFeedback({ ok: true, text: `Acknowledged event ${updated.id} (resolution pending).` });
      await onEventMutated?.(updated);
    } catch (err) {
      setFeedback({ ok: false, text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleResolve(eventId) {
    setBusyId(eventId);
    setFeedback(null);
    try {
      const updated = await gridApi.resolveEvent(eventId);
      setFeedback({ ok: true, text: `Marked event ${updated.id} as resolved.` });
      await onEventMutated?.(updated);
    } catch (err) {
      setFeedback({ ok: false, text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  const filterChips = [
    { id: 'ALL', label: 'All Events' },
    { id: 'CRITICAL', label: 'Critical' },
    { id: 'WARNING', label: 'Warning' },
    { id: 'INFO', label: 'Information' },
    { id: 'SUCCESS', label: 'Success' },
    { id: 'BATTERY', label: 'Battery Events' },
    { id: 'DEVICE', label: 'Device Events' },
    { id: 'GRID', label: 'Grid Events' },
    { id: 'SYSTEM', label: 'System Events' },
  ];

  const isInspectableDevice = (deviceId) =>
    deviceId &&
    !['ALL', 'GRID-CORE', 'STORM-FRONT', 'DEMAND-SPIKE', 'SIMULATOR', 'STRESS-ENGINE'].includes(
      deviceId
    ) &&
    !deviceId.includes('->');

  return (
    <div className="space-y-5">
      {/* 5 Event Overview Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Total Events</p>
          <p className="mt-1.5 text-2xl font-bold font-mono text-white tabular-nums">
            {summary.totalEvents}
          </p>
        </div>
        <div className="bg-[#0d1424] border border-orange-500/30 rounded-xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Active Alerts</p>
          <p className="mt-1.5 text-2xl font-bold font-mono text-orange-400 tabular-nums">
            {summary.activeAlerts}
          </p>
        </div>
        <div className="bg-[#0d1424] border border-red-500/35 rounded-xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Critical Alerts</p>
          <p className="mt-1.5 text-2xl font-bold font-mono text-red-400 tabular-nums">
            {summary.criticalAlerts}
          </p>
        </div>
        <div className="bg-[#0d1424] border border-blue-500/30 rounded-xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Unacknowledged</p>
          <p className="mt-1.5 text-2xl font-bold font-mono text-blue-400 tabular-nums">
            {summary.unacknowledgedEvents}
          </p>
        </div>
        <div className="bg-[#0d1424] border border-emerald-500/30 rounded-xl p-4 col-span-2 sm:col-span-1">
          <p className="text-[11px] font-mono uppercase text-slate-400">Resolved Events</p>
          <p className="mt-1.5 text-2xl font-bold font-mono text-emerald-400 tabular-nums">
            {summary.resolvedEvents}
          </p>
        </div>
      </div>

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

      {/* Filtering, Search & Export Toolbar */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[230px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by Device ID, Event Title, or Description..."
              className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="datetime-local"
              value={fromTime}
              onChange={(e) => setFromTime(e.target.value)}
              className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-2.5 py-1.5 text-slate-300 font-mono text-[11px]"
              aria-label="Filter from date/time"
            />
            <span className="text-slate-500">to</span>
            <input
              type="datetime-local"
              value={toTime}
              onChange={(e) => setToTime(e.target.value)}
              className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-2.5 py-1.5 text-slate-300 font-mono text-[11px]"
              aria-label="Filter to date/time"
            />
            {(fromTime || toTime) && (
              <button
                onClick={() => {
                  setFromTime('');
                  setToTime('');
                }}
                className="px-2 py-1 rounded bg-slate-800 text-slate-300 hover:text-white text-[11px]"
              >
                Clear
              </button>
            )}
            <a
              href={gridApi.getEventsExportUrl(500)}
              download="gridweaver-events.csv"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-cyan-300 font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#1e2b45]">
          {filterChips.map((chip) => (
            <button
              key={chip.id}
              onClick={() => setFilterMode(chip.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                filterMode === chip.id
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-[#0a101d] border-[#1e2b45] text-slate-400 hover:text-white'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chronological Event Timeline */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#1e2b45]">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">
              Chronological Event Timeline ({filteredEvents.length})
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Persisted Ack & Resolution · WebSocket Live
          </span>
        </div>

        {filteredEvents.length === 0 ? (
          <EmptyState
            title="No events match the active criteria"
            description="Adjust severity/category filters or clear the date range to inspect live events."
          />
        ) : (
          <div className="space-y-3 max-h-[640px] overflow-y-auto pr-2">
            {filteredEvents.map((evt) => {
              const dotColor =
                evt.severity === 'CRITICAL'
                  ? 'bg-red-500'
                  : evt.severity === 'WARNING'
                  ? 'bg-orange-400'
                  : evt.severity === 'SUCCESS'
                  ? 'bg-emerald-400'
                  : 'bg-blue-400';

              return (
                <div
                  key={evt.id}
                  className={`relative pl-5 border-l-2 ${
                    evt.resolved
                      ? 'border-emerald-500/35 opacity-80'
                      : evt.severity === 'CRITICAL'
                      ? 'border-red-500/60'
                      : 'border-[#253454]'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${dotColor} absolute -left-[6px] top-4`}
                  />

                  <div className="bg-[#0a101d] border border-[#1e2b45] rounded-xl p-3.5 hover:border-slate-600/70 transition-colors space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {new Date(evt.timestamp).toLocaleTimeString()}
                        </span>
                        <span className="text-xs font-bold text-white tracking-wide">
                          {evt.title || evt.eventType}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700 font-mono text-[11px] text-cyan-300">
                          {evt.deviceId}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {evt.zoneId}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge value={evt.severity} />
                        {evt.acknowledged && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-blue-500/15 text-blue-300 border border-blue-500/30">
                            <CheckCircle className="w-3 h-3" />
                            ACK
                          </span>
                        )}
                        {evt.resolved && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            <CheckCircle2 className="w-3 h-3" />
                            RESOLVED
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-200 leading-relaxed">
                      {evt.description}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1.5 border-t border-[#1e2b45]/60 text-[11px]">
                      <div className="flex flex-wrap items-center gap-3 font-mono text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <span>{evt.previousState}</span>
                          <ArrowRight className="w-3 h-3 text-cyan-400" />
                          <span className="text-white">{evt.newState}</span>
                        </span>
                        <span>Source: {evt.source}</span>
                        <span>Category: {evt.category || 'SYSTEM'}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!evt.acknowledged && (
                          <button
                            disabled={busyId === evt.id}
                            onClick={() => handleAcknowledge(evt.id)}
                            className="px-2.5 py-1 rounded bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-blue-300 font-medium disabled:opacity-50"
                          >
                            Acknowledge
                          </button>
                        )}
                        {!evt.resolved && (
                          <button
                            disabled={busyId === evt.id}
                            onClick={() => handleResolve(evt.id)}
                            className="px-2.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-medium disabled:opacity-50"
                          >
                            Resolve
                          </button>
                        )}
                        {isInspectableDevice(evt.deviceId) && (
                          <button
                            onClick={() => onViewDevice?.(evt.deviceId, 'map')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d1424] hover:bg-slate-800 border border-[#1e2b45] text-cyan-300"
                          >
                            <MapPin className="w-3 h-3" />
                            View Device
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedEvent(evt)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d1424] hover:bg-slate-800 border border-[#1e2b45] text-slate-300 hover:text-white"
                        >
                          <Eye className="w-3 h-3" />
                          Details
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Event Details Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-[#0d1424] border border-[#283959] rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1e2b45] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-cyan-400" />
                <h4 className="text-sm font-semibold text-white">
                  Event Audit Details · {selectedEvent.id}
                </h4>
              </div>
              <button
                onClick={() => setSelectedEvent(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{selectedEvent.title}</span>
                <StatusBadge value={selectedEvent.severity} />
              </div>
              <p className="text-slate-200 bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3">
                {selectedEvent.description}
              </p>
              <div className="grid grid-cols-2 gap-2.5 bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3 font-mono">
                <span className="text-slate-400">Timestamp</span>
                <span className="text-right text-slate-200">
                  {new Date(selectedEvent.timestamp).toLocaleString()}
                </span>
                <span className="text-slate-400">Device ID</span>
                <span className="text-right text-cyan-300">{selectedEvent.deviceId}</span>
                <span className="text-slate-400">Zone</span>
                <span className="text-right text-slate-200">{selectedEvent.zoneId}</span>
                <span className="text-slate-400">Category</span>
                <span className="text-right text-slate-200">{selectedEvent.category}</span>
                <span className="text-slate-400">Transition</span>
                <span className="text-right text-white">
                  {selectedEvent.previousState} → {selectedEvent.newState}
                </span>
                <span className="text-slate-400">Source</span>
                <span className="text-right text-slate-200">{selectedEvent.source}</span>
                <span className="text-slate-400">Acknowledged</span>
                <span className="text-right text-blue-300">
                  {selectedEvent.acknowledged
                    ? `Yes (${selectedEvent.acknowledgedBy} @ ${new Date(
                        selectedEvent.acknowledgedAt
                      ).toLocaleTimeString()})`
                    : 'No'}
                </span>
                <span className="text-slate-400">Resolved</span>
                <span className="text-right text-emerald-300">
                  {selectedEvent.resolved
                    ? `Yes (${selectedEvent.resolvedBy} @ ${new Date(
                        selectedEvent.resolvedAt
                      ).toLocaleTimeString()})`
                    : 'No'}
                </span>
              </div>
            </div>
            <div className="px-5 py-3 bg-[#0a101d] border-t border-[#1e2b45] flex items-center justify-end gap-2">
              {!selectedEvent.acknowledged && (
                <button
                  onClick={() => handleAcknowledge(selectedEvent.id)}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                >
                  Acknowledge
                </button>
              )}
              {!selectedEvent.resolved && (
                <button
                  onClick={() => handleResolve(selectedEvent.id)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                >
                  Resolve
                </button>
              )}
              <button
                onClick={() => setSelectedEvent(null)}
                className="px-3 py-1.5 rounded-lg bg-[#111a2e] border border-[#1e2b45] text-xs text-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
