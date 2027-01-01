import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CloudLightning,
  Cpu,
  Flame,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
  Zap,
} from 'lucide-react';
import { extractErrorMessage, gridApi } from '../api/gridApi';
import StatusBadge from '../components/StatusBadge';

export default function SimulationPage({
  simulationStatus,
  overview,
  performance,
  events = [],
  onActionComplete,
}) {
  const [busyAction, setBusyAction] = useState(null);
  const [message, setMessage] = useState(null);
  const [stressCount, setStressCount] = useState(10000);
  const [stressMsgs, setStressMsgs] = useState(1);

  async function invoke(name, fn) {
    setBusyAction(name);
    setMessage(null);
    try {
      const res = await fn();
      setMessage({
        ok: true,
        text: res?.statusMessage || `Executed ${name} successfully.`,
      });
      await onActionComplete?.();
    } catch (err) {
      setMessage({ ok: false, text: extractErrorMessage(err) });
    } finally {
      setBusyAction(null);
    }
  }

  const affectedSolar = simulationStatus?.affectedSolarNodes || [];
  const activatedBatteries = simulationStatus?.activatedBatteryNodes || [];
  const recentSimEvents = (events || []).slice(0, 12);

  return (
    <div className="space-y-6">
      {/* Simulation Header & Real-Time Counters */}
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-semibold text-white">
              Advanced Simulation Control Centre
            </h3>
            <StatusBadge
              value={simulationStatus?.running ? 'NORMAL' : 'IDLE'}
              className="uppercase"
            />
            <StatusBadge value={simulationStatus?.scenario || 'NORMAL'} />
            <span className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-[10px] font-mono text-amber-300">
              SIMULATED TELEMETRY STREAM
            </span>
          </div>
          <p className="text-xs text-slate-300">
            {simulationStatus?.statusMessage ||
              'Simulated IoT nodes publish telemetry through Java 21 Virtual Threads and Apache Kafka.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-right">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">
              Affected Devices
            </p>
            <p className="text-xl font-bold font-mono text-yellow-300 tabular-nums">
              {affectedSolar.length + (overview?.faultyDevices ?? 0)}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">
              Batteries Activated
            </p>
            <p className="text-xl font-bold font-mono text-orange-400 tabular-nums">
              {activatedBatteries.length || overview?.dischargingBatteries || 0}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">
              Events Processed
            </p>
            <p className="text-xl font-bold font-mono text-cyan-400 tabular-nums">
              {(simulationStatus?.processedEvents ?? performance?.totalEventsProcessed ?? 0).toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      {message && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs ${
            message.ok
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : 'bg-red-950/40 border-red-500/40 text-red-300'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* 6 Required Simulation Control Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <button
          disabled={!!busyAction}
          onClick={() => invoke('Start Simulation', gridApi.startSimulation)}
          className="flex items-center gap-3 p-4 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-left transition-all disabled:opacity-50"
        >
          <div className="p-2.5 rounded-lg bg-emerald-500/20 text-emerald-400">
            <Play className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Start Simulation</p>
            <p className="text-xs text-slate-400">
              Resume continuous virtual-thread telemetry generation
            </p>
          </div>
        </button>

        <button
          disabled={!!busyAction}
          onClick={() => invoke('Stop Simulation', gridApi.stopSimulation)}
          className="flex items-center gap-3 p-4 rounded-xl bg-slate-800/40 hover:bg-slate-800/70 border border-slate-600/40 text-left transition-all disabled:opacity-50"
        >
          <div className="p-2.5 rounded-lg bg-slate-700/60 text-slate-300">
            <Square className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Stop Simulation</p>
            <p className="text-xs text-slate-400">
              Pause background telemetry ticks
            </p>
          </div>
        </button>

        <button
          disabled={!!busyAction}
          onClick={() => invoke('Trigger Storm', gridApi.triggerStorm)}
          className="flex items-center gap-3 p-4 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-left transition-all disabled:opacity-50"
        >
          <div className="p-2.5 rounded-lg bg-red-500/25 text-red-400">
            <CloudLightning className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Trigger Storm</p>
            <p className="text-xs text-red-200/80">
              Drop solar generation, stream Kafka events & activate BESS discharge
            </p>
          </div>
        </button>

        <button
          disabled={!!busyAction}
          onClick={() => invoke('Increase Power Demand', gridApi.increaseDemand)}
          className="flex items-center gap-3 p-4 rounded-xl bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/35 text-left transition-all disabled:opacity-50"
        >
          <div className="p-2.5 rounded-lg bg-orange-500/20 text-orange-400">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Increase Power Demand</p>
            <p className="text-xs text-slate-400">
              Push zone consumption above 80% threshold to force discharge
            </p>
          </div>
        </button>

        <button
          disabled={!!busyAction}
          onClick={() => invoke('Restore Normal Conditions', gridApi.restoreNormal)}
          className="flex items-center gap-3 p-4 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/35 text-left transition-all disabled:opacity-50"
        >
          <div className="p-2.5 rounded-lg bg-cyan-500/20 text-cyan-400">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Restore Normal Conditions</p>
            <p className="text-xs text-slate-400">
              Recover solar irradiance, balance demand & reset faulted nodes
            </p>
          </div>
        </button>

        <button
          disabled={!!busyAction}
          onClick={() => invoke('Simulate Device Failure', () => gridApi.simulateFailure())}
          className="flex items-center gap-3 p-4 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 text-left transition-all disabled:opacity-50"
        >
          <div className="p-2.5 rounded-lg bg-amber-500/20 text-amber-400">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Simulate Device Failure</p>
            <p className="text-xs text-slate-400">
              Inject hardware FAULT event via Spring State Machine
            </p>
          </div>
        </button>
      </div>

      {/* Storm Impact Details Panel */}
      {(simulationStatus?.stormActive || affectedSolar.length > 0) && (
        <div className="bg-red-950/35 border border-red-500/40 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2.5 text-red-300">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h4 className="text-sm font-bold tracking-wide">
              STORM DETECTED – SOLAR GENERATION DROPPED
            </h4>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3.5">
              <p className="font-semibold text-yellow-300 mb-2">
                Affected Solar Nodes ({affectedSolar.length})
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {affectedSolar.slice(0, 30).map((id) => (
                  <span
                    key={id}
                    className="px-2 py-0.5 rounded bg-yellow-500/15 border border-yellow-500/30 text-yellow-300 font-mono"
                  >
                    {id}
                  </span>
                ))}
                {affectedSolar.length > 30 && (
                  <span className="text-slate-400 font-mono px-1">
                    +{affectedSolar.length - 30} more
                  </span>
                )}
              </div>
            </div>

            <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3.5">
              <p className="font-semibold text-orange-300 mb-2">
                Batteries Activated to Stabilize Grid ({activatedBatteries.length})
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {activatedBatteries.slice(0, 30).map((id) => (
                  <span
                    key={id}
                    className="px-2 py-0.5 rounded bg-orange-500/15 border border-orange-500/30 text-orange-300 font-mono"
                  >
                    {id}
                  </span>
                ))}
                {activatedBatteries.length > 30 && (
                  <span className="text-slate-400 font-mono px-1">
                    +{activatedBatteries.length - 30} more
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Real-Time Simulation Activity Panel + Virtual Thread Load Tester */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Real-Time Simulation Activity Feed */}
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <h4 className="text-sm font-semibold text-white">
                Real-Time Simulation Activity
              </h4>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Kafka + State Machine Stream
            </span>
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {recentSimEvents.map((evt) => (
              <div
                key={evt.id}
                className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2.5 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-cyan-300 font-semibold">
                    {new Date(evt.timestamp).toLocaleTimeString()} · {evt.title}
                  </span>
                  <StatusBadge value={evt.severity} />
                </div>
                <p className="text-slate-300">{evt.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* High-Concurrency Virtual Thread Load Tester */}
        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-purple-400" />
            <h4 className="text-sm font-semibold text-white">
              Java 21 Virtual Thread Concurrency Stress Test
            </h4>
          </div>
          <p className="text-xs text-slate-400">
            Launch 10,000 to 50,000+ concurrent Project Loom virtual-thread device
            connections publishing telemetry into Apache Kafka with bounded local
            backpressure.
          </p>

          <div className="flex flex-wrap gap-2">
            {[10000, 25000, 50000].map((preset) => (
              <button
                key={preset}
                onClick={() => setStressCount(preset)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono border ${
                  stressCount === preset
                    ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                    : 'bg-[#0a101d] border-[#1e2b45] text-slate-300'
                }`}
              >
                {preset.toLocaleString()} devices
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400 block">Concurrent Virtual Devices</span>
              <input
                type="number"
                min={100}
                max={60000}
                value={stressCount}
                onChange={(e) => setStressCount(Number(e.target.value))}
                className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 block">Messages / Device</span>
              <input
                type="number"
                min={1}
                max={10}
                value={stressMsgs}
                onChange={(e) => setStressMsgs(Number(e.target.value))}
                className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              disabled={!!busyAction || performance?.stressTestRunning}
              onClick={() =>
                invoke('Virtual Thread Stress Test', () =>
                  gridApi.runStressTest(stressCount, stressMsgs)
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs font-semibold text-white transition-colors disabled:opacity-50"
            >
              <Zap className="w-4 h-4" />
              {performance?.stressTestRunning
                ? `Running (${(performance.stressTestCompletedMessages || 0).toLocaleString()} msgs)...`
                : `Launch ${stressCount.toLocaleString()} Virtual Threads`}
            </button>
            {performance && (
              <span className="text-xs font-mono text-slate-400">
                Active VTs: {performance.activeVirtualThreads}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
