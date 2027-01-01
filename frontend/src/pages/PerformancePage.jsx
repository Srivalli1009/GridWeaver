import { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Database,
  Gauge,
  HardDrive,
  Network,
  Radio,
  Server,
  Zap,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { gridApi } from '../api/gridApi';
import KpiCard from '../components/KpiCard';
import StatusBadge from '../components/StatusBadge';

export default function PerformancePage({ performance, metricsHistory, wsConnected }) {
  const [systemHealth, setSystemHealth] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      gridApi
        .getSystemHealth()
        .then((res) => {
          if (!cancelled) setSystemHealth(res);
        })
        .catch(() => {});
    load();
    const id = setInterval(load, 4000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const perf = systemHealth?.performance || performance;
  if (!perf) {
    return (
      <div className="p-8 text-center text-slate-400 bg-[#0d1424] border border-[#1e2b45] rounded-xl">
        Waiting for backend JVM, Micrometer & Virtual Thread metrics...
      </div>
    );
  }

  const topicEntries = Object.entries(perf.kafkaTopicCounts || {});
  const heapPct =
    perf.heapMaxMb > 0 ? Math.min(100, (perf.heapUsedMb / perf.heapMaxMb) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Component Status Row (Kafka Producer, Consumer, WebSocket, Actuator) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase text-slate-400">
              Kafka Producer
            </p>
            <p className="text-sm font-semibold text-white mt-1">
              {perf.kafkaPublishedCount.toLocaleString()} sent
            </p>
            <p className="text-[11px] text-slate-400 font-mono">Mode: {perf.kafkaMode}</p>
          </div>
          <StatusBadge value={systemHealth?.kafkaProducerStatus || 'UP'} />
        </div>

        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase text-slate-400">
              Kafka Consumer
            </p>
            <p className="text-sm font-semibold text-white mt-1">
              {perf.kafkaConsumedCount.toLocaleString()} consumed
            </p>
            <p className="text-[11px] text-slate-400 font-mono">
              Containers:{' '}
              {systemHealth?.micrometerMetrics?.listenerContainersRunning ?? '--'}/
              {systemHealth?.micrometerMetrics?.listenerContainersTotal ?? '--'}
            </p>
          </div>
          <StatusBadge value={systemHealth?.kafkaConsumerStatus || 'UP'} />
        </div>

        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase text-slate-400">
              WebSocket Gateway
            </p>
            <p className="text-sm font-semibold text-white mt-1">
              {systemHealth?.connectedWebsocketClients ?? (wsConnected ? 1 : 0)} client(s)
            </p>
            <p className="text-[11px] text-slate-400 font-mono">Endpoint: /ws/grid</p>
          </div>
          <StatusBadge
            value={wsConnected ? 'UP' : systemHealth?.websocketStatus || 'READY'}
          />
        </div>

        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase text-slate-400">
              Spring Boot Actuator
            </p>
            <p className="text-sm font-semibold text-white mt-1">
              Micrometer Registry
            </p>
            <p className="text-[11px] text-slate-400 font-mono">
              Uptime: {perf.uptimeSeconds}s
            </p>
          </div>
          <StatusBadge value={systemHealth?.actuatorHealthStatus || 'UP'} />
        </div>
      </div>

      {/* Virtual Threads, Connections & Telemetry Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Active Virtual Threads"
          value={perf.activeVirtualThreads.toLocaleString()}
          subtitle={`JVM carrier platform threads: ${perf.jvmPlatformThreads}`}
          icon={Cpu}
          accent="cyan"
        />
        <KpiCard
          title="Active IoT Connections"
          value={perf.activeDeviceConnections.toLocaleString()}
          subtitle={`Available CPU cores: ${perf.availableProcessors}`}
          icon={Network}
          accent="emerald"
        />
        <KpiCard
          title="Events Received / Processed"
          value={perf.totalEventsProcessed.toLocaleString()}
          subtitle={`Received: ${perf.totalEventsReceived.toLocaleString()} · Errors: ${perf.totalErrors}`}
          icon={Activity}
          accent="blue"
        />
        <KpiCard
          title="Processing Throughput"
          value={perf.throughputEventsPerSec.toFixed(1)}
          unit="ev/s"
          subtitle={`Avg latency: ${perf.avgProcessingLatencyMs.toFixed(2)} ms`}
          icon={Zap}
          accent="orange"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Avg Processing Latency"
          value={perf.avgProcessingLatencyMs.toFixed(2)}
          unit="ms"
          subtitle={`Peak observed: ${perf.maxProcessingLatencyMs.toFixed(2)} ms`}
          icon={Gauge}
          accent="cyan"
        />
        <KpiCard
          title="Kafka Published"
          value={perf.kafkaPublishedCount.toLocaleString()}
          subtitle="Across 4 Kafka topics"
          icon={Database}
          accent="emerald"
        />
        <KpiCard
          title="Kafka Consumed"
          value={perf.kafkaConsumedCount.toLocaleString()}
          subtitle={`Kafka error count: ${perf.kafkaErrorCount}`}
          icon={Server}
          accent="blue"
        />
        <KpiCard
          title="Application Memory Usage"
          value={perf.heapUsedMb.toFixed(0)}
          unit={`/ ${perf.heapMaxMb.toFixed(0)} MB`}
          subtitle={`Non-heap: ${perf.nonHeapUsedMb.toFixed(0)} MB (${heapPct.toFixed(1)}%)`}
          icon={HardDrive}
          accent={heapPct > 85 ? 'red' : 'slate'}
        />
      </div>

      {/* Live Throughput Chart + Kafka Topic & Micrometer Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Virtual Thread Throughput & Ingestion Latency
              </h3>
              <p className="text-xs text-slate-400">
                Measured directly on Java 21 Project Loom ingestion & Kafka consumers
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-cyan-400">
              <Radio className="w-3.5 h-3.5" /> Live Telemetry
            </span>
          </div>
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
            <h3 className="text-sm font-semibold text-white">
              Kafka Topics & JVM Memory
            </h3>
            <p className="text-xs text-slate-400">
              Real message counts per Kafka topic
            </p>
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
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
              <span>JVM Heap Utilization</span>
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
