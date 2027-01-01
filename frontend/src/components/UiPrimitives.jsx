import { AlertTriangle, Inbox, X } from 'lucide-react';

export function LoadingSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-24 bg-[#0d1424] border border-[#1e2b45] rounded-xl p-4"
          >
            <div className="h-3 w-24 bg-slate-800 rounded" />
            <div className="mt-4 h-6 w-16 bg-slate-800 rounded" />
          </div>
        ))}
      </div>
      <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-5 space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-8 bg-slate-800/60 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({ title = 'No data available', description, action }) {
  return (
    <div className="bg-[#0d1424] border border-[#1e2b45] rounded-xl p-10 text-center space-y-2.5">
      <div className="mx-auto w-10 h-10 rounded-full bg-slate-800/80 border border-[#1e2b45] flex items-center justify-center text-slate-400">
        <Inbox className="w-5 h-5" />
      </div>
      <h4 className="text-sm font-semibold text-white">{title}</h4>
      {description && (
        <p className="text-xs text-slate-400 max-w-md mx-auto">{description}</p>
      )}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-[#0d1424] border border-[#283959] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1e2b45] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`w-4 h-4 ${danger ? 'text-red-400' : 'text-amber-400'}`}
            />
            <h3 className="text-sm font-semibold text-white">{title}</h3>
          </div>
          <button
            onClick={onCancel}
            className="text-slate-400 hover:text-white"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-4 text-xs text-slate-300 leading-relaxed">
          {message}
        </div>
        <div className="px-5 py-3 bg-[#0a101d] border-t border-[#1e2b45] flex items-center justify-end gap-2.5">
          <button
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-lg bg-[#111a2e] hover:bg-slate-800 border border-[#1e2b45] text-xs font-medium text-slate-300"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white ${
              danger
                ? 'bg-red-600 hover:bg-red-500'
                : 'bg-cyan-600 hover:bg-cyan-500'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
