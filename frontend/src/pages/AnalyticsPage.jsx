import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Battery,
  BatteryCharging,
  Flame,
  Sun,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { gridApi } from '../api/gridApi';
import KpiCard from '../components/KpiCard';

const TOOLTIP_STYLE = {
  backgroundColor: '#0f172a',
  borderColor: '#1e2b45',
  borderRadius: 8,
  fontSize: 12,
};

const TIME_RANGES = [
  { id: '15m', label: 'Last 15 minutes' },
  { id: '1h', label: 'Last hour' },
  { id: '24h', label: 'Last 24 hours' },
  { id: '7d', label: 'Last 7 days' },
];

export default function AnalyticsPage({ analytics: initialAnalytics, overview }) {
  const [timeRange, setTimeRange] = useState('1h');
  const [windowedAnalytics, setWindowedAnalytics] = useState(initialAnalytics);

  useEffect(() => {
    if (timeRange === '1h') {
      setWindowedAnalytics(initialAnalytics);
      return;
    }
    let cancelled = false;
    gridApi
      .getAnalytics(timeRange)
      .then((res) => {
        if (!cancelled) setWindowedAnalytics(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [timeRange, initialAnalytics]);

  const data = windowedAnalytics || initialAnalytics;
  const timeSeries = data?.timeSeries || [];
  const zoneStats = data?.zoneStats || [];

  const totalSolarKw = zoneStats.reduce((s, z) => s + (z.generationKw || 0), 0);
  const totalConsumptionKw = overview?.totalPowerConsumptionKw ?? 0;
  const totalChargingKw = data?.totalChargingKw ?? 0;
  const totalDischargingKw = data?.totalDischargingKw ?? 0;
  const availStoredKwh =
    data?.availableStoredEnergyKwh ?? overview?.availableBatteryCapacityKwh ?? 0;
  const gridImportKw = data?.gridImportKw ?? overview?.gridImportKw ?? 0;
  const gridExportKw = data?.gridExportKw ?? overview?.gridExportKw ?? 0;

  return (
    <div className="space-y-6">
      {/* Live Energy KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <KpiCard
          title="Solar Generation"
          value={totalSolarKw.toFixed(1)}
          unit="kW"
          subtitle="Active PV generation"
          icon={Sun}
          accent="emerald"
        />
        <KpiCard
          title="Consumption"
          value={totalConsumptionKw.toFixed(1)}
          unit="kW"
          subtitle="Zone feeder + charge"
          icon={Flame}
          accent="orange"
        />
        <KpiCard
          title="Battery Charging"
          value={totalChargingKw.toFixed(1)}
          unit="kW"
          subtitle="Absorbing solar surplus"
          icon={BatteryCharging}
          accent="blue"
        />
        <KpiCard
          title="Battery Discharging"
          value={totalDischargingKw.toFixed(1)}
          unit="kW"
          subtitle="Supporting peak/storm"
          icon={Zap}
          accent="orange"
        />
        <KpiCard
          title="Stored Energy"
          value={availStoredKwh.toFixed(1)}
          unit="kWh"
          subtitle="Available BESS reserve"
          icon={Battery}
          accent="cyan"
        />
        <KpiCard
          title="Grid Import / Export"
          value={
            gridExportKw > 0
              ? `+${gridExportKw.toFixed(1)}`
              : `-${gridImportKw.toFixed(1)}`
          }
          unit="kW"
          subtitle={`Import: ${gridImportKw.toFixed(1)} · Export: ${gridExportKw.toFixed(1)}`}
          icon={gridExportKw > 0 ? ArrowUpRight : ArrowDownLeft}
          accent={gridExportKw > 0 ? 'emerald' : 'amber'}
        />
      </div>

      {/* Time Filter Bar */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-white">
            Live Energy Analytics Window
          </p>
          <p className="text-[11px] text-slate-400">
            Showing {timeSeries.length} real backend telemetry snapshots within selected window
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {TIME_RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setTimeRange(r.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                timeRange === r.id
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-[#0a101d] border-[#1e2b45] text-slate-400 hover:text-white'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Row 1: Solar Generation & Electricity Consumption */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white">
            Solar Generation Over Time
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Aggregated PV output across active solar arrays (kW)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeSeries}>
                <defs>
                  <linearGradient id="solarArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="solarGenerationKw"
                  name="Solar Output (kW)"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#solarArea)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white">
            Electricity Consumption Over Time
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Total feeder demand and storage charging draw (kW)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeSeries}>
                <defs>
                  <linearGradient id="demandArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="powerConsumptionKw"
                  name="Consumption (kW)"
                  stroke="#f97316"
                  strokeWidth={2}
                  fill="url(#demandArea)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Battery Charging vs Discharging & Energy Storage Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white">
            Battery Charging vs Discharging
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            BESS charge intake vs grid support discharge (kW)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="batteryChargingKw"
                  name="Charging Power (kW)"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="batteryDischargingKw"
                  name="Discharging Power (kW)"
                  stroke="#f97316"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white">
            Energy Storage & Stability Trends
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Available stored energy (kWh) and microgrid stability (%)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={11} />
                <YAxis yAxisId="left" stroke="#06b6d4" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} stroke="#10b981" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="availableStoredKwh"
                  name="Stored Energy (kWh)"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="gridStabilityPct"
                  name="Grid Stability (%)"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Zone-wise Electricity Distribution */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white">
          Zone-Wise Electricity Distribution (Generation vs Demand)
        </h3>
        <p className="text-xs text-slate-400 mb-4">
          Current supply and demand comparison across Zone A – Zone D (kW)
        </p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={zoneStats}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
              <XAxis dataKey="zoneId" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar
                dataKey="generationKw"
                name="Solar Generation (kW)"
                fill="#10b981"
                radius={[6, 6, 0, 0]}
                isAnimationActive={false}
              />
              <Bar
                dataKey="demandKw"
                name="Electricity Demand (kW)"
                fill="#f97316"
                radius={[6, 6, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
