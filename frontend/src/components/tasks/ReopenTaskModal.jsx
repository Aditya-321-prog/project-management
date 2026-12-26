import { useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "react-hot-toast";
import { reopenTask } from "../../services/taskService";
import { getErrorMessage } from "../../lib/config";

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100";

/**
 * Completed task ko dobara kholna (sirf admin). Reason likhna zaroori hai.
 * onReopened(task): parent apni list / page refresh karta hai
 */
export default function ReopenTaskModal({ projectId, task, onClose, onReopened }) {
  const [reason, setReason] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleReopen = async () => {
    if (!reason.trim()) {
      setError("Reason likhna zaroori hai, taaki member ko pata chale kya karna hai.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await reopenTask(projectId, task._id, {
        reason: reason.trim(),
        ...(dueDate && { dueDate }),
      });
      toast.success(res.data.message || "Task reopened");
      await onReopened?.(res.data.data);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Task reopen nahi hua"));
      setSaving(false);
    }
  };

  // Portal: popup seedha <body> me, taaki parent ki spacing / card use na bigaade
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reopen-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 dark:bg-black/60"
      onKeyDown={(e) => e.key === "Escape" && !saving && onClose()}
    >
      <div className="w-[28rem] space-y-4 rounded-2xl border border-transparent bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div>
          <h2 id="reopen-title" className="text-xl font-bold text-slate-900 dark:text-white">
            Reopen task
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            &quot;{task.title}&quot; dobara khulega aur member naya submission bhej paayega. Purani
            submissions history me rahengi.
          </p>
        </div>

        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Reason (zaroori)
          <textarea
            autoFocus
            rows={3}
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Jaise: production me login fail ho raha hai"
            className={`${inputClass} mt-1.5 resize-y`}
          />
        </label>

        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Nayi deadline (optional)
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={`${inputClass} mt-1.5`}
          />
          <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">
            Khaali chhoda to purani deadline hi rahegi.
          </span>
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
            type="button"
            onClick={handleReopen}
            disabled={saving}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <RotateCcw size={16} />}
            Reopen
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
