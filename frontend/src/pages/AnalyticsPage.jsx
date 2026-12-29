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

const TOOLTIP_STYLE = {
  backgroundColor: '#0f172a',
  borderColor: '#1e2b45',
  borderRadius: 8,
  fontSize: 12,
};

export default function AnalyticsPage({ analytics }) {
  const timeSeries = analytics?.timeSeries || [];
  const zoneStats = analytics?.zoneStats || [];

  return (
    <div className="space-y-6">
      {/* Row 1: Solar Generation & Electricity Consumption Over Time */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white">
            Solar Energy Generation Over Time
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Aggregated PV output across active solar arrays (kW)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeSeries}>
                <defs>
                  <linearGradient id="solarArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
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
            Total commercial, residential & charging demand (kW)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeSeries}>
                <defs>
                  <linearGradient id="demandArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.4} />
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
                  name="Demand (kW)"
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

      {/* Row 2: Battery Charging/Discharging & Grid Stability Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white">
            Battery Charging & Discharging Statistics
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Battery charge absorption vs emergency discharge power (kW)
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
          <h3 className="text-sm font-semibold text-white">Grid Stability Trends</h3>
          <p className="text-xs text-slate-400 mb-4">
            Real-time microgrid stability score (%) over telemetry ticks
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Line
                  type="monotone"
                  dataKey="gridStabilityPct"
                  name="Stability %"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Zone-wise Generation & Zone-wise Demand */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white">
            Zone-Wise Electricity Generation
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Current solar power output across distribution zones (kW)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={zoneStats}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                <XAxis dataKey="zoneId" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar
                  dataKey="generationKw"
                  name="Generation (kW)"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white">
            Zone-Wise Electricity Demand
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Current consumption load per city zone (kW)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={zoneStats}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                <XAxis dataKey="zoneId" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar
                  dataKey="demandKw"
                  name="Demand (kW)"
                  fill="#f97316"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
