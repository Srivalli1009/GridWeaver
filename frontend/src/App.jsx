import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { extractErrorMessage, gridApi } from './api/gridApi';
import Layout from './components/Layout';
import { LoadingSkeleton } from './components/UiPrimitives';
import { useGridWebSocket } from './hooks/useGridWebSocket';

const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const LiveMapPage = lazy(() => import('./pages/LiveMapPage'));
const DevicesPage = lazy(() => import('./pages/DevicesPage'));
const BatteriesPage = lazy(() => import('./pages/BatteriesPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const EventsPage = lazy(() => import('./pages/EventsPage'));
const SimulationPage = lazy(() => import('./pages/SimulationPage'));
const PerformancePage = lazy(() => import('./pages/PerformancePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [devices, setDevices] = useState([]);
  const [batteries, setBatteries] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [events, setEvents] = useState([]);
  const [eventSummary, setEventSummary] = useState(null);
  const [performance, setPerformance] = useState(null);
  const [simulationStatus, setSimulationStatus] = useState(null);
  const [metricsHistory, setMetricsHistory] = useState([]);

  const [focusedDeviceId, setFocusedDeviceId] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [toastAlert, setToastAlert] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadAll = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);

    try {
      const [ov, dev, bat, ana, evt, evtSum, perf, sim] = await Promise.all([
        gridApi.getOverview(),
        gridApi.getDevices(),
        gridApi.getBatteries(),
        gridApi.getAnalytics('1h'),
        gridApi.getEvents(200),
        gridApi.getEventSummary(),
        gridApi.getPerformanceMetrics(),
        gridApi.getSimulationStatus(),
      ]);

      setOverview(ov);
      setDevices(dev);
      setBatteries(bat);
      setAnalytics(ana);
      setEvents(evt);
      setEventSummary(evtSum);
      setPerformance(perf);
      setSimulationStatus(sim);
      setError(null);

      if (isInitial) {
        const seededNotifications = (evt || [])
          .filter((e) => e.severity === 'CRITICAL' || e.severity === 'WARNING')
          .slice(0, 12)
          .map((e) => ({ ...e, read: true }));
        setNotifications(seededNotifications);
      }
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

  useEffect(() => {
    if (!toastAlert) return;
    const timer = setTimeout(() => setToastAlert(null), 7000);
    return () => clearTimeout(timer);
  }, [toastAlert]);

  const handleWsMessage = useCallback((envelope) => {
    const { type, payload } = envelope || {};
    if (!type) return;

    if (type === 'DASHBOARD_UPDATE' && payload) {
      setOverview(payload);
      Promise.all([
        gridApi.getDevices(),
        gridApi.getBatteries(),
        gridApi.getAnalytics('1h'),
        gridApi.getSimulationStatus(),
        gridApi.getEventSummary(),
      ])
        .then(([dev, bat, ana, sim, evtSum]) => {
          setDevices(dev);
          setBatteries(bat);
          setAnalytics(ana);
          setSimulationStatus(sim);
          setEventSummary(evtSum);
        })
        .catch(() => {});
    } else if (type === 'DEVICE_UPDATE' && payload) {
      // Selective device update without full-dashboard refetch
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
      setEvents((prev) => [payload, ...prev].slice(0, 250));
      gridApi.getEventSummary().then(setEventSummary).catch(() => {});
      if (payload.severity === 'CRITICAL' || payload.severity === 'WARNING') {
        setNotifications((prev) => [{ ...payload, read: false }, ...prev].slice(0, 25));
      }
      if (payload.severity === 'CRITICAL') {
        setToastAlert(payload);
      }
    } else if (type === 'EVENT_UPDATED' && payload) {
      setEvents((prev) =>
        prev.map((e) => (e.id === payload.id ? payload : e))
      );
      gridApi.getEventSummary().then(setEventSummary).catch(() => {});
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

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleInspectDevice = useCallback((deviceId, targetTab = 'map') => {
    setFocusedDeviceId(deviceId);
    setActiveTab(targetTab);
  }, []);

  const handleMarkAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const handleMarkOneRead = useCallback((id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const handleEventMutated = useCallback(async (updatedEvent) => {
    if (updatedEvent) {
      setEvents((prev) =>
        prev.map((e) => (e.id === updatedEvent.id ? updatedEvent : e))
      );
    }
    const sum = await gridApi.getEventSummary().catch(() => null);
    if (sum) setEventSummary(sum);
  }, []);

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      overview={overview}
      wsConnected={wsConnected}
      notifications={notifications}
      unreadCount={unreadCount}
      toastAlert={toastAlert}
      onDismissToast={() => setToastAlert(null)}
      onMarkAllNotificationsRead={handleMarkAllRead}
      onMarkNotificationRead={handleMarkOneRead}
      onInspectDevice={handleInspectDevice}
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
        <LoadingSkeleton rows={5} />
      ) : (
        <Suspense fallback={<LoadingSkeleton rows={4} />}>
          {activeTab === 'overview' && (
            <OverviewPage
              overview={overview}
              analytics={analytics}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'map' && (
            <LiveMapPage
              devices={devices}
              overview={overview}
              focusedDeviceId={focusedDeviceId}
              onClearFocusedDevice={() => setFocusedDeviceId(null)}
              onNavigateToDevicePage={(dev) => {
                setActiveTab(dev.type === 'HOME_BATTERY' ? 'batteries' : 'devices');
              }}
            />
          )}
          {activeTab === 'devices' && (
            <DevicesPage
              devices={devices}
              onDataChanged={() => loadAll(false)}
              onViewOnMap={handleInspectDevice}
            />
          )}
          {activeTab === 'batteries' && (
            <BatteriesPage
              batteries={batteries}
              onDataChanged={() => loadAll(false)}
            />
          )}
          {activeTab === 'energy' && (
            <AnalyticsPage analytics={analytics} overview={overview} />
          )}
          {activeTab === 'events' && (
            <EventsPage
              events={events}
              eventSummary={eventSummary}
              onEventMutated={handleEventMutated}
              onViewDevice={handleInspectDevice}
            />
          )}
          {activeTab === 'simulation' && (
            <SimulationPage
              simulationStatus={simulationStatus}
              overview={overview}
              performance={performance}
              events={events}
              onActionComplete={() => loadAll(false)}
            />
          )}
          {activeTab === 'performance' && (
            <PerformancePage
              performance={performance}
              metricsHistory={metricsHistory}
              wsConnected={wsConnected}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsPage
              wsConnected={wsConnected}
              onThresholdsSaved={() => loadAll(false)}
            />
          )}
        </Suspense>
      )}
    </Layout>
  );
}
