import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BatteryCharging,
  Cpu,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Radio,
  RefreshCw,
  Sliders,
  X,
  Zap,
} from 'lucide-react';
import StatusBadge from './StatusBadge';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'map', label: 'Live GIS Map', icon: MapIcon },
  { id: 'batteries', label: 'Battery Management', icon: BatteryCharging },
  { id: 'analytics', label: 'Energy Analytics', icon: BarChart3 },
  { id: 'events', label: 'Event Monitoring', icon: Activity },
  { id: 'simulation', label: 'Simulation Control', icon: Sliders },
  { id: 'performance', label: 'Performance & Loom', icon: Cpu },
];

export default function Layout({
  activeTab,
  onSelectTab,
  overview,
  wsConnected,
  onRefresh,
  refreshing,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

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

      {/* Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 bg-[#0a101d] border-r border-[#1e2b45] flex flex-col transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-[#1e2b45] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Zap className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">
                GridWeaver
              </h1>
              <p className="text-[11px] text-cyan-400 font-mono">
                VIRTUAL THREAD ENGINE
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
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-400' : ''}`} />
                <span className="truncate">{item.label}</span>
                {item.id === 'simulation' && overview?.stormActive && (
                  <span className="ml-auto w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#1e2b45] space-y-3 text-xs">
          <div className="bg-[#0d1424] border border-[#1e2b45] rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">WebSocket</span>
              <span
                className={`inline-flex items-center gap-1.5 font-mono font-medium ${
                  wsConnected ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${wsConnected ? 'animate-pulse' : ''}`} />
                {wsConnected ? 'LIVE' : 'RETRYING'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Grid Health</span>
              <StatusBadge value={overview?.gridHealthStatus || 'OPTIMAL'} />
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
        <header className="sticky top-0 z-30 bg-[#070b14]/90 backdrop-blur-md border-b border-[#1e2b45] px-4 lg:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="lg:hidden p-2 rounded-lg bg-[#0d1424] border border-[#1e2b45] text-slate-300"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-white truncate">
                {activeNav.label}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Decentralized Microgrid Real-Time Telemetry & Autonomous Balancing
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-mono bg-slate-800/80 border border-slate-700 text-slate-300">
              SIMULATED IoT STREAM
            </span>
            <button
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d1424] hover:bg-[#131d33] border border-[#1e2b45] text-xs font-medium text-slate-200 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>
          </div>
        </header>

        {/* Storm Emergency Alert Banner */}
        {overview?.stormActive && (
          <div className="bg-red-950/70 border-b border-red-500/50 px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-red-500/20 text-red-400 shrink-0 animate-pulse">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-red-200 tracking-wide">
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
              className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-xs font-medium text-red-200 transition-colors"
            >
              Manage Storm Response
            </button>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
