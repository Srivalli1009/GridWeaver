import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Bell,
  CheckCheck,
  Clock,
  Cpu,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Radio,
  RefreshCw,
  Router,
  Settings,
  Sliders,
  TrendingUp,
  User,
  X,
  Zap,
} from 'lucide-react';
import StatusBadge from './StatusBadge';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'map', label: 'Live GIS Map', icon: MapIcon },
  { id: 'devices', label: 'Device Management', icon: Router },
  { id: 'batteries', label: 'Battery Management', icon: BatteryCharging },
  { id: 'energy', label: 'Energy Monitoring', icon: TrendingUp },
  { id: 'events', label: 'System Events', icon: Activity },
  { id: 'simulation', label: 'Simulation Centre', icon: Sliders },
  { id: 'performance', label: 'System Performance', icon: Cpu },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function LiveClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0d1424] border border-[#1e2b45] text-xs font-mono text-slate-300 tabular-nums">
      <Clock className="w-3.5 h-3.5 text-cyan-400" />
      <span>{now.toLocaleTimeString()}</span>
    </div>
  );
}

export default function Layout({
  activeTab,
  onSelectTab,
  overview,
  wsConnected,
  notifications = [],
  unreadCount = 0,
  toastAlert,
  onDismissToast,
  onMarkAllNotificationsRead,
  onMarkNotificationRead,
  onInspectDevice,
  onRefresh,
  refreshing,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const stormAlert = overview?.activeAlerts?.find((a) =>
    String(a.title || '').includes('STORM DETECTED')
  );

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 flex">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Global Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 bg-[#0a101d] border-r border-[#1e2b45] flex flex-col transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 border-b border-[#1e2b45] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-400 to-emerald-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Zap className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">
                GridWeaver
              </h1>
              <p className="text-[10px] text-cyan-400 font-mono uppercase tracking-wider">
                Control Centre v2
              </p>
            </div>
          </div>
          <button
            className="lg:hidden text-slate-400 hover:text-white"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[13px] font-medium transition-all ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/35 shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-400' : ''}`} />
                <span className="truncate">{item.label}</span>
                {item.id === 'simulation' && overview?.stormActive && (
                  <span className="ml-auto w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                )}
                {item.id === 'events' && unreadCount > 0 && (
                  <span className="ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-red-500/20 text-red-300 border border-red-500/40">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#1e2b45] space-y-3 text-xs">
          <div className="bg-[#0d1424] border border-[#1e2b45] rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Stability</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {overview?.overallGridStabilityPct != null
                  ? `${overview.overallGridStabilityPct.toFixed(1)}%`
                  : '--'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Scenario</span>
              <StatusBadge value={overview?.scenario || 'NORMAL'} />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Java 21 Virtual Threads · Spring State Machine · Apache Kafka
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-40 bg-[#070b14]/92 backdrop-blur-md border-b border-[#1e2b45] px-4 lg:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="lg:hidden p-2 rounded-lg bg-[#0d1424] border border-[#1e2b45] text-slate-300"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="w-7 h-7 rounded-md bg-gradient-to-br from-cyan-400 to-emerald-500 flex items-center justify-center">
                <Zap className="w-4 h-4 text-slate-950" />
              </div>
            </div>
            <div className="min-w-0">
              <h2 className="text-base lg:text-lg font-semibold text-white truncate">
                {activeNav.label}
              </h2>
              <p className="hidden sm:block text-xs text-slate-400 truncate">
                Smart-City Microgrid Operations & Virtual Thread Telemetry Engine
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Current Grid Status */}
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0d1424] border border-[#1e2b45]">
              <span className="text-[11px] text-slate-400">Grid:</span>
              <StatusBadge value={overview?.gridHealthStatus || 'OPTIMAL'} />
            </div>

            {/* Live Clock */}
            <LiveClock />

            {/* WebSocket Connection Indicator */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-mono ${
                wsConnected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
              title={wsConnected ? 'WebSocket connected' : 'Reconnecting WebSocket'}
            >
              <Radio className={`w-3.5 h-3.5 ${wsConnected ? 'animate-pulse' : ''}`} />
              <span className="hidden sm:inline">{wsConnected ? 'WS LIVE' : 'RETRY'}</span>
            </div>

            {/* Notification Bell + Dropdown */}
            <div className="relative">
              <button
                onClick={() => setBellOpen((o) => !o)}
                className="relative p-2 rounded-lg bg-[#0d1424] hover:bg-[#131d33] border border-[#1e2b45] text-slate-200 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold font-mono flex items-center justify-center">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#0d1424] border border-[#283959] rounded-xl shadow-2xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#1e2b45] flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-white">
                        Live Notification Centre
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {unreadCount} unread critical/warning alerts
                      </p>
                    </div>
                    {unreadCount > 0 && (
                      <button
                        onClick={onMarkAllNotificationsRead}
                        className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-[#1e2b45]/70">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">
                        No live notifications yet. Critical and warning events appear here automatically.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3.5 text-xs space-y-1.5 ${
                            n.read ? 'opacity-65' : 'bg-cyan-950/15'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white truncate">
                              {n.title || n.eventType}
                            </span>
                            <StatusBadge value={n.severity} />
                          </div>
                          <p className="text-slate-300 leading-snug">{n.description}</p>
                          <div className="flex items-center justify-between pt-1">
                            <span className="font-mono text-[11px] text-cyan-300">
                              {n.deviceId} · {new Date(n.timestamp).toLocaleTimeString()}
                            </span>
                            <div className="flex items-center gap-2">
                              {n.deviceId &&
                                !['ALL', 'GRID-CORE', 'STORM-FRONT', 'DEMAND-SPIKE', 'SIMULATOR'].includes(
                                  n.deviceId
                                ) && (
                                  <button
                                    onClick={() => {
                                      onMarkNotificationRead?.(n.id);
                                      onInspectDevice?.(n.deviceId, 'map');
                                      setBellOpen(false);
                                    }}
                                    className="text-[11px] text-cyan-400 hover:text-cyan-300 font-medium"
                                  >
                                    Inspect Device
                                  </button>
                                )}
                              <button
                                onClick={() => {
                                  onMarkNotificationRead?.(n.id);
                                  onSelectTab('events');
                                  setBellOpen(false);
                                }}
                                className="text-[11px] text-slate-300 hover:text-white"
                              >
                                Event →
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Sync Button */}
            <button
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0d1424] hover:bg-[#131d33] border border-[#1e2b45] text-xs font-medium text-slate-200 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden xl:inline">Sync</span>
            </button>

            {/* User Profile */}
            <div className="hidden xl:flex items-center gap-2 pl-2 border-l border-[#1e2b45]">
              <div className="w-7 h-7 rounded-full bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
                <User className="w-3.5 h-3.5" />
              </div>
              <div className="leading-tight">
                <p className="text-xs font-medium text-white">Grid Operator</p>
                <p className="text-[10px] text-slate-400 font-mono">Shift A · Simulated</p>
              </div>
            </div>
          </div>
        </header>

        {/* Storm Emergency Alert Banner */}
        {overview?.stormActive && (
          <div className="bg-red-950/75 border-b border-red-500/50 px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-1.5 rounded-lg bg-red-500/20 text-red-400 shrink-0 animate-pulse">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-red-200 tracking-wide">
                  {overview.stormBanner || 'STORM DETECTED – SOLAR GENERATION DROPPED'}
                </p>
                <p className="text-xs text-red-300/90">
                  {stormAlert?.message ||
                    `Autonomous battery discharging active (${overview.dischargingBatteries} batteries supporting grid stability).`}
                </p>
              </div>
            </div>
            <button
              onClick={() => onSelectTab('simulation')}
              className="px-3 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-xs font-medium text-red-200 transition-colors"
            >
              Manage Storm Response
            </button>
          </div>
        )}

        {/* Critical Real-Time Toast Notification */}
        {toastAlert && (
          <div className="fixed bottom-5 right-5 z-[1100] w-80 sm:w-96 bg-[#0d1424] border border-red-500/60 rounded-xl shadow-2xl p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-red-400">
                <AlertTriangle className="w-4 h-4 shrink-0 animate-pulse" />
                <span className="text-xs font-bold uppercase tracking-wide">
                  {toastAlert.title || 'CRITICAL GRID ALERT'}
                </span>
              </div>
              <button
                onClick={onDismissToast}
                className="text-slate-400 hover:text-white"
                aria-label="Dismiss alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-200">{toastAlert.description}</p>
            <div className="flex items-center justify-between pt-1 text-[11px]">
              <span className="font-mono text-cyan-300">{toastAlert.deviceId}</span>
              <div className="flex items-center gap-3">
                {toastAlert.deviceId &&
                  !['ALL', 'GRID-CORE', 'STORM-FRONT', 'DEMAND-SPIKE', 'SIMULATOR'].includes(
                    toastAlert.deviceId
                  ) && (
                    <button
                      onClick={() => {
                        onInspectDevice?.(toastAlert.deviceId, 'map');
                        onDismissToast?.();
                      }}
                      className="text-cyan-400 hover:text-cyan-300 font-medium"
                    >
                      Highlight Device
                    </button>
                  )}
                <button
                  onClick={() => {
                    onSelectTab('events');
                    onDismissToast?.();
                  }}
                  className="text-white hover:text-cyan-300 font-medium"
                >
                  Open Event →
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1640px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
