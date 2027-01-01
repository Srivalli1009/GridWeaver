import { useEffect, useState } from 'react';
import { CheckCircle2, Save, Server, Sliders } from 'lucide-react';
import { extractErrorMessage, gridApi } from '../api/gridApi';
import StatusBadge from '../components/StatusBadge';

export default function SettingsPage({ wsConnected, onThresholdsSaved }) {
  const [thresholds, setThresholds] = useState(null);
  const [docs, setDocs] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    gridApi
      .getThresholds()
      .then(setThresholds)
      .catch(() => {});
    fetch('/api/docs')
      .then((r) => r.json())
      .then(setDocs)
      .catch(() => {});
  }, []);

  async function saveThresholds(e) {
    e.preventDefault();
    if (!thresholds) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await gridApi.updateThresholds(thresholds);
      setThresholds(updated);
      setFeedback({ ok: true, text: 'Microgrid & State Machine thresholds saved.' });
      await onThresholdsSaved?.();
    } catch (err) {
      setFeedback({ ok: false, text: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-xs ${
            feedback.ok
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : 'bg-red-950/40 border-red-500/40 text-red-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={saveThresholds}
          className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">
              Autonomous Grid & State Machine Thresholds
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Configure the automated Spring State Machine evaluation rules applied during
            telemetry processing across all zones.
          </p>

          {thresholds ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400 block">
                    Demand Discharge Threshold (%)
                  </span>
                  <input
                    type="number"
                    step="1"
                    min="10"
                    max="100"
                    value={thresholds.demandDischargeThresholdPct}
                    onChange={(e) =>
                      setThresholds({
                        ...thresholds,
                        demandDischargeThresholdPct: Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400 block">
                    Solar Surplus Charge Ratio (%)
                  </span>
                  <input
                    type="number"
                    step="1"
                    min="100"
                    max="200"
                    value={thresholds.solarSurplusThresholdPct}
                    onChange={(e) =>
                      setThresholds({
                        ...thresholds,
                        solarSurplusThresholdPct: Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400 block">
                    Battery Max Charge Cutoff (%)
                  </span>
                  <input
                    type="number"
                    step="1"
                    min="50"
                    max="100"
                    value={thresholds.batteryMaxChargePct}
                    onChange={(e) =>
                      setThresholds({
                        ...thresholds,
                        batteryMaxChargePct: Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400 block">
                    Battery Min Reserve Floor (%)
                  </span>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    max="50"
                    value={thresholds.batteryMinReservePct}
                    onChange={(e) =>
                      setThresholds({
                        ...thresholds,
                        batteryMinReservePct: Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-400 block">
                    Low Solar Warning Threshold (% of Rated Capacity)
                  </span>
                  <input
                    type="number"
                    step="1"
                    min="5"
                    max="80"
                    value={thresholds.lowSolarThresholdPct}
                    onChange={(e) =>
                      setThresholds({
                        ...thresholds,
                        lowSolarThresholdPct: Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 font-mono text-white"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Thresholds'}
              </button>
            </>
          ) : (
            <p className="text-xs text-slate-400">Loading thresholds...</p>
          )}
        </form>

        <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white">
                Platform Runtime & Endpoints
              </h3>
            </div>
            <StatusBadge value={wsConnected ? 'UP' : 'DEGRADED'} />
          </div>

          <div className="bg-[#0a101d] border border-[#1e2b45] rounded-lg p-3.5 text-xs space-y-2 font-mono">
            <div className="flex justify-between">
              <span className="text-slate-400">Service</span>
              <span className="text-white">{docs?.service || 'GridWeaver'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Version</span>
              <span className="text-cyan-300">{docs?.version || '2.0.0'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">WebSocket</span>
              <span className="text-emerald-400">{docs?.websocketEndpoint || '/ws/grid'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Kafka Topics</span>
              <span className="text-slate-200 text-right">
                {(docs?.kafkaTopics || []).join(', ')}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 text-xs">
            {(docs?.endpoints || []).map((ep, idx) => (
              <div
                key={idx}
                className="bg-[#0a101d] border border-[#1e2b45] rounded-lg px-3 py-2 flex items-start justify-between gap-3"
              >
                <span className="font-mono text-cyan-300 shrink-0">
                  {ep.method} {ep.path}
                </span>
                <span className="text-slate-400 text-right">{ep.description}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
