import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Clock, GitBranch, Loader2, Lock, LockOpen } from "lucide-react";
import { getErrorMessage } from "../../lib/config";

/**
 * Task page ka card: ye kis par ruka hai, kaun ispar ruka hai, aur
 * "Mark as blocked" (admin ya assigned member).
 * onSaveBlocker(reason): khaali reason = blocker hatao
 */
export default function DependenciesCard({ projectId, task, canManage, onSaveBlocker }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const { dependencies = [], blocking = [], blockerReason = "" } = task;
  const canBlock = canManage && ["todo", "in_progress"].includes(task.status);

  const save = async (value) => {
    setSaving(true);
    setError("");
    try {
      await onSaveBlocker(value);
      setOpen(false);
      setReason("");
    } catch (err) {
      setError(getErrorMessage(err, "Save nahi hua"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h3 className="mb-3 flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
        <GitBranch size={17} className="text-blue-600" />
        Dependencies
      </h3>

      <TaskLinks
        title="Depends on"
        empty="Kisi task par depend nahi karta"
        tasks={dependencies}
        projectId={projectId}
      />
      <TaskLinks
        title="Blocking"
        empty="Koi task iska intezaar nahi kar raha"
        tasks={blocking}
        projectId={projectId}
      />

      {blockerReason && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
          <p className="flex items-center gap-1.5 font-semibold">
            <Lock size={14} /> Blocker
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words">{blockerReason}</p>
        </div>
      )}

      {canBlock && blockerReason && (
        <button
          type="button"
          onClick={() => save("")}
          disabled={saving}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {saving ? <Loader2 size={15} className="animate-spin" /> : <LockOpen size={15} />}
          Remove blocker
        </button>
      )}

      {canBlock && !blockerReason && !open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Lock size={15} />
          Mark as blocked
        </button>
      )}

      {canBlock && !blockerReason && open && (
        <div className="mt-4 space-y-2">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Blocker reason
            <textarea
              autoFocus
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Kis wajah se kaam ruka hai?"
              className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => save(reason.trim())}
              disabled={saving || !reason.trim()}
              className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              Block task
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm text-red-500">
          {error}
        </p>
      )}
    </section>
  );
}

function TaskLinks({ title, empty, tasks, projectId }) {
  return (
    <div className="mt-3 first:mt-0">
      <h4 className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {title}
      </h4>
      {tasks.length ? (
        <ul className="mt-1.5 space-y-1">
          {tasks.map((t) => {
            const done = t.status === "completed";
            return (
              <li key={t._id}>
                <Link
                  to={`/projects/${projectId}/tasks/${t._id}`}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {done ? (
                    <CheckCircle2 size={15} className="shrink-0 text-green-600" aria-label="Complete" />
                  ) : (
                    <Clock size={15} className="shrink-0 text-amber-600" aria-label="Baaki hai" />
                  )}
                  <span className={`truncate ${done ? "text-slate-500 line-through" : ""}`}>{t.title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-slate-400">{empty}</p>
      )}
    </div>
  );
}
