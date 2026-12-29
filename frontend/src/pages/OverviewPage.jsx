import {
  Activity,
  ArrowRight,
  Battery,
  BatteryCharging,
  BatteryWarning,
  Cpu,
  Flame,
  ShieldCheck,
  Sun,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import KpiCard from '../components/KpiCard';
import StatusBadge from '../components/StatusBadge';

const BATTERY_PIE_COLORS = {
  CHARGING: '#3b82f6',
  DISCHARGING: '#f97316',
  IDLE: '#64748b',
  FAULT: '#ef4444',
};

export default function OverviewPage({ overview, analytics, onNavigate }) {
  if (!overview) {
    return (
      <div className="p-8 text-center text-slate-400 bg-[#0d1424] border border-[#1e2b45] rounded-xl">
        Loading microgrid overview telemetry...
      </div>
    );
  }

  const timeSeries = analytics?.timeSeries || [];
  const batteryData = [
    { name: 'CHARGING', value: overview.chargingBatteries || 0 },
    { name: 'DISCHARGING', value: overview.dischargingBatteries || 0 },
    { name: 'IDLE', value: overview.idleBatteries || 0 },
    {
      name: 'FAULT',
      value: analytics?.batteryStats?.fault ?? 0,
    },
  ].filter((d) => d.value > 0);

  const stabilityColor =
    overview.overallGridStabilityPct >= 85
      ? 'text-emerald-400'
      : overview.overallGridStabilityPct >= 70
      ? 'text-cyan-400'
      : overview.overallGridStabilityPct >= 50
      ? 'text-orange-400'
      : 'text-red-400';

  return (
    <div className="space-y-6">
      {/* 10 Required Real-Time KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          title="Total IoT Devices"
          value={overview.totalIoTDevices.toLocaleString()}
          subtitle="Connected edge nodes"
          icon={Cpu}
          accent="cyan"
        />
        <KpiCard
          title="Active Solar Panels"
          value={overview.activeSolarPanels.toLocaleString()}
          subtitle="Healthy solar arrays"
          icon={Sun}
          accent="emerald"
        />
        <KpiCard
          title="Total Battery Devices"
          value={overview.totalBatteryDevices.toLocaleString()}
          subtitle="Distributed home storage"
          icon={Battery}
          accent="blue"
        />
        <KpiCard
          title="Power Generation"
          value={overview.totalPowerGenerationKw.toFixed(1)}
          unit="kW"
          subtitle="Solar + battery output"
          icon={Zap}
          accent="emerald"
        />
        <KpiCard
          title="Power Consumption"
          value={overview.totalPowerConsumptionKw.toFixed(1)}
          unit="kW"
          subtitle="Zone feeder + charge load"
          icon={Flame}
          accent="orange"
        />
        <KpiCard
          title="Available Battery Cap."
          value={overview.availableBatteryCapacityKwh.toFixed(1)}
          unit="kWh"
          subtitle={`of ${overview.totalBatteryCapacityKwh.toFixed(0)} kWh total`}
          icon={Battery}
          accent="cyan"
        />
        <KpiCard
          title="Charging Batteries"
          value={overview.chargingBatteries}
          subtitle="Absorbing solar surplus"
          icon={BatteryCharging}
          accent="blue"
        />
        <KpiCard
          title="Discharging Batteries"
          value={overview.dischargingBatteries}
          subtitle="Stabilizing peak/storm load"
          icon={Zap}
          accent="orange"
        />
        <KpiCard
          title="Faulty Devices"
          value={overview.faultyDevices}
          subtitle="Isolated via State Machine"
          icon={BatteryWarning}
          accent={overview.faultyDevices > 0 ? 'red' : 'slate'}
        />
        <KpiCard
          title="Overall Grid Stability"
          value={`${overview.overallGridStabilityPct.toFixed(1)}%`}
          subtitle={`Health: ${overview.gridHealthStatus}`}
          icon={ShieldCheck}
          accent={
            overview.overallGridStabilityPct >= 85
              ? 'emerald'
              : overview.overallGridStabilityPct >= 70
              ? 'cyan'
              : 'red'
          }
        />
      </div>

      {/* Generation & Consumption Charts + Battery Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Power Generation</h3>
              <p className="text-xs text-slate-400">Real-time solar output (kW)</p>
            </div>
            <span className="text-xs font-mono text-emerald-400">
              {overview.totalPowerGenerationKw.toFixed(1)} kW
            </span>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeSeries}>
                <defs>
                  <linearGradient id="genGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#1e2b45',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="solarGenerationKw"
                  name="Solar Generation (kW)"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#genGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Power Consumption</h3>
              <p className="text-xs text-slate-400">Total grid demand (kW)</p>
            </div>
            <span className="text-xs font-mono text-orange-400">
              {overview.totalPowerConsumptionKw.toFixed(1)} kW
            </span>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeSeries}>
                <defs>
                  <linearGradient id="consGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#1e2b45',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="powerConsumptionKw"
                  name="Consumption (kW)"
                  stroke="#f97316"
                  strokeWidth={2}
                  fill="url(#consGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Battery State Distribution
              </h3>
              <p className="text-xs text-slate-400">Spring State Machine states</p>
            </div>
            <button
              onClick={() => onNavigate('batteries')}
              className="text-xs text-cyan-400 hover:text-cyan-300"
            >
              Manage →
            </button>
          </div>
          <div className="flex-1 min-h-[170px] flex items-center">
            <div className="w-1/2 h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={batteryData.length ? batteryData : [{ name: 'IDLE', value: 1 }]}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={66}
                    paddingAngle={3}
                    isAnimationActive={false}
                  >
                    {(batteryData.length ? batteryData : [{ name: 'IDLE', value: 1 }]).map(
                      (entry) => (
                        <Cell
                          key={entry.name}
                          fill={BATTERY_PIE_COLORS[entry.name] || '#64748b'}
                        />
                      )
                    )}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#1e2b45',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-1/2 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                  Charging
                </span>
                <span className="font-mono text-white">{overview.chargingBatteries}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                  Discharging
                </span>
                <span className="font-mono text-white">{overview.dischargingBatteries}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                  Idle
                </span>
                <span className="font-mono text-white">{overview.idleBatteries}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                  Fault
                </span>
                <span className="font-mono text-white">
                  {analytics?.batteryStats?.fault ?? 0}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grid Health, Regional Balancing & Zone Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Distribution Zones & Regional Balancing
              </h3>
              <p className="text-xs text-slate-400">
                Real-time net power balance across simulated city districts
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Grid Health:</span>
              <span className={`text-sm font-bold font-mono ${stabilityColor}`}>
                {overview.overallGridStabilityPct.toFixed(1)}%
              </span>
              <StatusBadge value={overview.gridHealthStatus} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(overview.zones || []).map((z) => (
              <div
                key={z.zoneId}
                className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono text-cyan-400">{z.zoneId}</p>
                    <p className="text-sm font-medium text-white truncate">
                      {z.zoneName.replace(`${z.zoneId} - `, '')}
                    </p>
                  </div>
                  <StatusBadge value={z.balancingStatus} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block">Solar Gen</span>
                    <span className="font-mono text-emerald-400">
                      {z.solarGenerationKw.toFixed(1)} kW
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Demand</span>
                    <span className="font-mono text-orange-400">
                      {z.powerConsumptionKw.toFixed(1)} kW
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Stability</span>
                    <span className="font-mono text-white">
                      {z.gridStabilityPct.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      z.currentLoadPct > 85
                        ? 'bg-red-500'
                        : z.currentLoadPct > 70
                        ? 'bg-orange-400'
                        : 'bg-cyan-400'
                    }`}
                    style={{ width: `${Math.min(100, z.currentLoadPct)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                  <span>Load: {z.currentLoadPct.toFixed(1)}%</span>
                  <span>
                    Net: {z.netPowerKw >= 0 ? '+' : ''}
                    {z.netPowerKw.toFixed(1)} kW
                  </span>
                </div>
              </div>
            ))}
          </div>

          {overview.activeRedistributions?.length > 0 && (
            <div className="pt-2 border-t border-[#1e2b45]">
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400 mb-2">
                Active Power Redistributions ({overview.activeRedistributions.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {overview.activeRedistributions.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between bg-cyan-950/25 border border-cyan-500/25 rounded-lg px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 font-mono text-slate-200">
                      <span className="text-emerald-400">{r.fromZoneId}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="text-orange-400">{r.toZoneId}</span>
                    </div>
                    <span className="font-mono font-semibold text-cyan-300">
                      {r.powerTransferredKw.toFixed(1)} kW
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Recent System Events */}
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white">Recent System Events</h3>
            </div>
            <button
              onClick={() => onNavigate('events')}
              className="text-xs text-cyan-400 hover:text-cyan-300"
            >
              View Log →
            </button>
          </div>
          <div className="space-y-2.5 overflow-y-auto max-h-[360px] pr-1">
            {(overview.recentEvents || []).slice(0, 10).map((evt) => (
              <div
                key={evt.id}
                className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-cyan-300 truncate">
                    {evt.deviceId}
                  </span>
                  <StatusBadge value={evt.severity} />
                </div>
                <p className="text-xs text-slate-200 leading-snug">{evt.description}</p>
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span>
                    {evt.previousState} → {evt.newState}
                  </span>
                  <span>{new Date(evt.timestamp).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
