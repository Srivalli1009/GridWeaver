import { Activity, Cpu, Database, Gauge, HardDrive, Network, Server, Zap } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import KpiCard from '../components/KpiCard';

export default function PerformancePage({ performance, metricsHistory }) {
  if (!performance) {
    return (
      <div className="p-8 text-center text-slate-400 bg-[#0d1424] border border-[#1e2b45] rounded-xl">
        Waiting for backend JVM & Virtual Thread metrics...
      </div>
    );
  }

  const topicEntries = Object.entries(performance.kafkaTopicCounts || {});
  const heapPct =
    performance.heapMaxMb > 0
      ? Math.min(100, (performance.heapUsedMb / performance.heapMaxMb) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Virtual Threads, Throughput & Memory Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Active Virtual Threads"
          value={performance.activeVirtualThreads.toLocaleString()}
          subtitle={`JVM carrier threads: ${performance.jvmPlatformThreads}`}
          icon={Cpu}
          accent="cyan"
        />
        <KpiCard
          title="Active Device Connections"
          value={performance.activeDeviceConnections.toLocaleString()}
          subtitle={`CPU cores: ${performance.availableProcessors}`}
          icon={Network}
          accent="emerald"
        />
        <KpiCard
          title="Telemetry Received / Processed"
          value={`${performance.totalEventsProcessed.toLocaleString()}`}
          subtitle={`Received: ${performance.totalEventsReceived.toLocaleString()} · Errors: ${performance.totalErrors}`}
          icon={Activity}
          accent="blue"
        />
        <KpiCard
          title="Event Throughput"
          value={performance.throughputEventsPerSec.toFixed(1)}
          unit="ev/s"
          subtitle={`Avg latency: ${performance.avgProcessingLatencyMs.toFixed(2)} ms`}
          icon={Zap}
          accent="orange"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Avg Processing Latency"
          value={performance.avgProcessingLatencyMs.toFixed(2)}
          unit="ms"
          subtitle={`Peak latency: ${performance.maxProcessingLatencyMs.toFixed(2)} ms`}
          icon={Gauge}
          accent="cyan"
        />
        <KpiCard
          title="Kafka Messages Published"
          value={performance.kafkaPublishedCount.toLocaleString()}
          subtitle={`Mode: ${performance.kafkaMode}`}
          icon={Database}
          accent="emerald"
        />
        <KpiCard
          title="Kafka Messages Consumed"
          value={performance.kafkaConsumedCount.toLocaleString()}
          subtitle={`Kafka errors: ${performance.kafkaErrorCount}`}
          icon={Server}
          accent="blue"
        />
        <KpiCard
          title="JVM Heap Memory Usage"
          value={`${performance.heapUsedMb.toFixed(0)}`}
          unit={`/ ${performance.heapMaxMb.toFixed(0)} MB`}
          subtitle={`Non-heap: ${performance.nonHeapUsedMb.toFixed(0)} MB · Uptime ${performance.uptimeSeconds}s`}
          icon={HardDrive}
          accent={heapPct > 85 ? 'red' : 'slate'}
        />
      </div>

      {/* Live Throughput & Memory Charts + Kafka Topic Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white">
            Live Ingestion Throughput & Latency
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Measured on actual backend Virtual Threads & Kafka consumer pipeline
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={metricsHistory || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2b45" />
                <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={11} />
                <YAxis yAxisId="left" stroke="#06b6d4" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" stroke="#f97316" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#1e2b45',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="throughput"
                  name="Throughput (events/sec)"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="latency"
                  name="Avg Latency (ms)"
                  stroke="#f97316"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Kafka Topic Counters</h3>
            <p className="text-xs text-slate-400">
              Published and consumed messages per topic
            </p>
          </div>

          <div className="space-y-2.5">
            {topicEntries.map(([topic, count]) => (
              <div
                key={topic}
                className="flex items-center justify-between bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 text-xs"
              >
                <span className="font-mono text-slate-300 truncate">{topic}</span>
                <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                  {Number(count).toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[#1e2b45] space-y-2 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Heap Utilization</span>
              <span className="font-mono text-slate-200">{heapPct.toFixed(1)}%</span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-cyan-500 transition-all duration-300"
                style={{ width: `${heapPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
