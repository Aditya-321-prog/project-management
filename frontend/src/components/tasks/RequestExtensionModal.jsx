import { useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, Loader2 } from "lucide-react";
import { getErrorMessage } from "../../lib/config";
import { earliestExtension, formatDueDate } from "../../lib/taskUtils";

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100";
const labelClass = "block text-sm font-medium text-slate-700 dark:text-slate-300";

/**
 * Member: "mujhe thoda aur time chahiye".
 * onSubmit({ requestedDueDate, reason }) => Promise
 */
export default function RequestExtensionModal({ task, onClose, onSubmit }) {
  const [requestedDueDate, setRequestedDueDate] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const min = earliestExtension(task.dueDate);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!requestedDueDate || requestedDueDate < min) {
      setError(`Nayi date ${formatDueDate(min)} ya uske baad ki chuno.`);
      return;
    }
    if (!reason.trim()) {
      setError("Reason likhna zaroori hai, taaki admin faisla le sake.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSubmit({ requestedDueDate, reason: reason.trim() });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Request nahi gayi"));
      setSaving(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="extension-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 dark:bg-black/60"
      onKeyDown={(e) => e.key === "Escape" && !saving && onClose()}
    >
      <form
        noValidate
        onSubmit={handleSubmit}
        className="w-[28rem] space-y-4 rounded-2xl border border-transparent bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900"
      >
        <h2 id="extension-title" className="text-xl font-bold text-slate-900 dark:text-white">
          Request deadline extension
        </h2>

        <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400">Current deadline: </span>
          <b className="text-slate-900 dark:text-slate-100">{formatDueDate(task.dueDate)}</b>
        </div>

        <label className={labelClass}>
          Requested deadline
          <input
            autoFocus
            type="date"
            min={min}
            value={requestedDueDate}
            onChange={(e) => setRequestedDueDate(e.target.value)}
            className={`${inputClass} mt-1.5`}
          />
        </label>

        <label className={labelClass}>
          Reason
          <textarea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Jaise: Waiting for backend API integration"
            className={`${inputClass} mt-1.5 resize-y`}
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg bg-slate-200 px-4 py-2 text-slate-800 transition hover:bg-slate-300 disabled:opacity-60 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <CalendarClock size={16} />}
            Send request
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
