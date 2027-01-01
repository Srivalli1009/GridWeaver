const STYLES = {
  NORMAL: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  OPTIMAL: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  SUCCESS: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  UP: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  ONLINE: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  BALANCED: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  READY: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  SURPLUS: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  LOW_GENERATION: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  CHARGING: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  INFO: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  DISCHARGING: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  WARNING: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  DEFICIT: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  STRAINED: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  DEGRADED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  IDLE: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  OFFLINE: 'bg-slate-600/20 text-slate-400 border-slate-600/40',
  FAULT: 'bg-red-500/15 text-red-400 border-red-500/40',
  CRITICAL: 'bg-red-500/15 text-red-400 border-red-500/40',
  DOWN: 'bg-red-500/15 text-red-400 border-red-500/40',
  STORM: 'bg-red-500/20 text-red-300 border-red-500/50',
  HIGH_DEMAND: 'bg-orange-500/20 text-orange-300 border-orange-500/50',
  DEVICE_FAULT: 'bg-red-500/20 text-red-300 border-red-500/50',
  STRESS_TEST: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
};

export default function StatusBadge({ value, className = '' }) {
  const key = String(value || 'UNKNOWN').toUpperCase();
  const style = STYLES[key] || 'bg-slate-700/40 text-slate-300 border-slate-600/40';
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border tracking-wide whitespace-nowrap ${style} ${className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-85" />
      {key.replaceAll('_', ' ')}
    </span>
  );
}
