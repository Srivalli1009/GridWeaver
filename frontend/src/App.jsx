import { useCallback, useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { extractErrorMessage, gridApi } from './api/gridApi';
import Layout from './components/Layout';
import { useGridWebSocket } from './hooks/useGridWebSocket';
import AnalyticsPage from './pages/AnalyticsPage';
import BatteriesPage from './pages/BatteriesPage';
import EventsPage from './pages/EventsPage';
import LiveMapPage from './pages/LiveMapPage';
import OverviewPage from './pages/OverviewPage';
import PerformancePage from './pages/PerformancePage';
import SimulationPage from './pages/SimulationPage';

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [devices, setDevices] = useState([]);
  const [batteries, setBatteries] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [events, setEvents] = useState([]);
  const [performance, setPerformance] = useState(null);
  const [simulationStatus, setSimulationStatus] = useState(null);
  const [metricsHistory, setMetricsHistory] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadAll = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);

    try {
      const [ov, dev, bat, ana, evt, perf, sim] = await Promise.all([
        gridApi.getOverview(),
        gridApi.getDevices(),
        gridApi.getBatteries(),
        gridApi.getAnalytics(),
        gridApi.getEvents(150),
        gridApi.getPerformanceMetrics(),
        gridApi.getSimulationStatus(),
      ]);

      setOverview(ov);
      setDevices(dev);
      setBatteries(bat);
      setAnalytics(ana);
      setEvents(evt);
      setPerformance(perf);
      setSimulationStatus(sim);
      setError(null);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll(true);
  }, [loadAll]);

  useEffect(() => {
    if (!performance?.stressTestRunning) return;
    const id = setInterval(() => {
      gridApi
        .getPerformanceMetrics()
        .then((perf) => {
          setPerformance(perf);
          setMetricsHistory((prev) =>
            [
              ...prev,
              {
                timeLabel: new Date().toLocaleTimeString(),
                throughput: perf.throughputEventsPerSec,
                latency: perf.avgProcessingLatencyMs,
              },
            ].slice(-40)
          );
        })
        .catch(() => {});
    }, 800);
    return () => clearInterval(id);
  }, [performance?.stressTestRunning]);

  const handleWsMessage = useCallback((envelope) => {
    const { type, payload } = envelope || {};
    if (!type) return;

    if (type === 'DASHBOARD_UPDATE' && payload) {
      setOverview(payload);
      // Keep devices & analytics & simulation status fresh alongside snapshot updates
      Promise.all([
        gridApi.getDevices(),
        gridApi.getBatteries(),
        gridApi.getAnalytics(),
        gridApi.getSimulationStatus(),
      ])
        .then(([dev, bat, ana, sim]) => {
          setDevices(dev);
          setBatteries(bat);
          setAnalytics(ana);
          setSimulationStatus(sim);
        })
        .catch(() => {});
    } else if (type === 'DEVICE_UPDATE' && payload) {
      setDevices((prev) => {
        const idx = prev.findIndex((d) => d.deviceId === payload.deviceId);
        if (idx === -1) return [...prev, payload];
        const next = [...prev];
        next[idx] = payload;
        return next;
      });
      if (payload.type === 'HOME_BATTERY') {
        setBatteries((prev) => {
          const idx = prev.findIndex((b) => b.deviceId === payload.deviceId);
          if (idx === -1) return [...prev, payload];
          const next = [...prev];
          next[idx] = payload;
          return next;
        });
      }
    } else if (type === 'EVENT' && payload) {
      setEvents((prev) => [payload, ...prev].slice(0, 200));
    } else if (type === 'ALERT' && payload) {
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              activeAlerts: [payload, ...(prev.activeAlerts || [])].slice(0, 10),
            }
          : prev
      );
    } else if (type === 'METRICS_UPDATE' && payload) {
      setPerformance(payload);
      setMetricsHistory((prev) =>
        [
          ...prev,
          {
            timeLabel: new Date().toLocaleTimeString(),
            throughput: payload.throughputEventsPerSec,
            latency: payload.avgProcessingLatencyMs,
          },
        ].slice(-40)
      );
    }
  }, []);

  const { connected: wsConnected } = useGridWebSocket(handleWsMessage);

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      overview={overview}
      wsConnected={wsConnected}
      onRefresh={() => loadAll(false)}
      refreshing={refreshing}
    >
      {error && (
        <div className="mb-5 flex items-center justify-between gap-3 bg-red-950/50 border border-red-500/40 text-red-200 px-4 py-3 rounded-xl text-xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>Backend connection error: {error}</span>
          </div>
          <button
            onClick={() => loadAll(false)}
            className="px-3 py-1 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 font-medium"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !overview ? (
        <div className="p-12 text-center bg-[#0d1424] border border-[#1e2b45] rounded-xl text-sm text-slate-400">
          Connecting to GridWeaver Virtual Thread State Engine...
        </div>
      ) : (
        <>
          {activeTab === 'overview' && (
            <OverviewPage
              overview={overview}
              analytics={analytics}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'map' && (
            <LiveMapPage devices={devices} overview={overview} />
          )}
          {activeTab === 'batteries' && (
            <BatteriesPage batteries={batteries} onDataChanged={() => loadAll(false)} />
          )}
          {activeTab === 'analytics' && <AnalyticsPage analytics={analytics} />}
          {activeTab === 'events' && <EventsPage events={events} />}
          {activeTab === 'simulation' && (
            <SimulationPage
              simulationStatus={simulationStatus}
              overview={overview}
              performance={performance}
              onActionComplete={() => loadAll(false)}
            />
          )}
          {activeTab === 'performance' && (
            <PerformancePage
              performance={performance}
              metricsHistory={metricsHistory}
            />
          )}
        </>
      )}
    </Layout>
  );
}
