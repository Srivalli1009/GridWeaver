import { useEffect, useMemo, useState } from 'react';
import { Activity, Pause, Play, Search } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';

export default function EventsPage({ events }) {
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [paused, setPaused] = useState(false);
  const [frozenEvents, setFrozenEvents] = useState([]);

  useEffect(() => {
    if (!paused) {
      setFrozenEvents(events || []);
    }
  }, [events, paused]);

  const sourceEvents = paused ? frozenEvents : events || [];

  const displayEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sourceEvents.filter((evt) => {
      if (severityFilter !== 'ALL' && evt.severity !== severityFilter) return false;
      if (
        q &&
        !String(evt.deviceId || '').toLowerCase().includes(q) &&
        !String(evt.eventType || '').toLowerCase().includes(q) &&
        !String(evt.description || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sourceEvents, severityFilter, search]);

  return (
    <div className="space-y-4">
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Device ID, Event Type, or Description..."
            className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'CRITICAL', 'WARNING', 'INFO'].map((sev) => (
            <button
              key={sev}
              onClick={() => setSeverityFilter(sev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                severityFilter === sev
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-[#0a101d] border-[#1e2b45] text-slate-400 hover:text-white'
              }`}
            >
              {sev}
            </button>
          ))}

          <button
            onClick={() => setPaused((p) => !p)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
              paused
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            }`}
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {paused ? 'Paused' : 'Live Stream'}
          </button>
        </div>
      </div>

      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1e2b45] flex items-center justify-between text-xs text-slate-400">
          <span className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            Showing {displayEvents.length} live microgrid & state-machine events
          </span>
          <span className="font-mono text-[11px]">WebSocket Real-Time Feed</span>
        </div>

        <div className="overflow-x-auto max-h-[620px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#0a101d] z-10 border-b border-[#1e2b45] text-slate-400 uppercase tracking-wider font-mono text-[11px]">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Device ID</th>
                <th className="py-3 px-4">Event Type</th>
                <th className="py-3 px-4">Previous State</th>
                <th className="py-3 px-4">New State</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Severity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2b45]/70">
              {displayEvents.map((evt) => (
                <tr key={evt.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                    {new Date(evt.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-cyan-300 whitespace-nowrap">
                    {evt.deviceId}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-200 whitespace-nowrap">
                    {evt.eventType}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                    {evt.previousState}
                  </td>
                  <td className="py-3 px-4 font-mono text-white whitespace-nowrap">
                    {evt.newState}
                  </td>
                  <td className="py-3 px-4 text-slate-200 min-w-[260px]">
                    {evt.description}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <StatusBadge value={evt.severity} />
                  </td>
                </tr>
              ))}
              {displayEvents.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No events matching current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
