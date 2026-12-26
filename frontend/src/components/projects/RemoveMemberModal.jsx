import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { getMemberRemovalPreview, removeProjectMember } from "../../services/projectService";
import { getErrorMessage } from "../../lib/config";

const selectClass =
  "w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white";

const nameOf = (user) => user?.fullName || user?.username || "Member";
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Member hatane ka popup:
 *  - active tasks kisko dene hain
 *  - review me atke submissions ka kya karna hai
 *  - completed tasks ki history rakhni hai ya nahi
 */
export default function RemoveMemberModal({
  projectId,
  projectName,
  member,
  members,
  onClose,
  onRemoved,
}) {
  const [preview, setPreview] = useState(null);
  const [reassignTo, setReassignTo] = useState("");
  const [pendingAction, setPendingAction] = useState("review");
  const [preserveCompleted, setPreserveCompleted] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const userId = member.user._id;
  const name = nameOf(member.user);
  const candidates = members.filter((m) => m.user?._id && m.user._id !== userId);

  useEffect(() => {
    let cancelled = false;
    getMemberRemovalPreview(projectId, userId)
      .then((res) => !cancelled && setPreview(res.data.data))
      .catch((err) => !cancelled && setError(getErrorMessage(err, "Tasks load nahi hue")));
    return () => {
      cancelled = true;
    };
  }, [projectId, userId]);

  const pending = preview?.pendingSubmissions || [];
  const hasActive = preview?.activeTasks > 0;

  const handleRemove = async () => {
    setSaving(true);
    setError("");
    try {
      await removeProjectMember(projectId, userId, {
        reassignTo: reassignTo || null,
        pendingAction,
        preserveCompleted,
      });
      toast.success(`${name} removed`);
      await onRemoved?.();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Member remove nahi hua"));
      setSaving(false);
    }
  };

  // Portal: popup seedha <body> me, taaki parent ki spacing / card use na bigaade
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="remove-member-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 dark:bg-black/60"
      onKeyDown={(e) => e.key === "Escape" && !saving && onClose()}
    >
      <div className="max-h-[90vh] w-[32rem] space-y-5 overflow-y-auto rounded-2xl border border-transparent bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div>
          <h2 id="remove-member-title" className="text-xl font-bold text-slate-900 dark:text-white">
            Remove {name} from {projectName || "this project"}?
          </h2>
          {preview ? (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {name} currently has <b>{plural(preview.activeTasks, "active task")}</b> and{" "}
              <b>{plural(preview.completedTasks, "completed task")}</b>.
            </p>
          ) : (
            !error && (
              <p className="mt-2 flex items-center gap-2 text-sm text-slate-500">
                <Loader2 size={14} className="animate-spin" /> Tasks check ho rahe hain...
              </p>
            )
          )}
        </div>

        {hasActive && (
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Reassign active tasks to
            <select
              value={reassignTo}
              onChange={(e) => setReassignTo(e.target.value)}
              className={`${selectClass} mt-1.5`}
            >
              <option value="">Kisi ko nahi (unassigned chhod do)</option>
              {candidates.map((m) => (
                <option key={m.user._id} value={m.user._id}>
                  {nameOf(m.user)} ({m.role})
                </option>
              ))}
            </select>
          </label>
        )}

        {pending.length > 0 && (
          <fieldset className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900 dark:bg-amber-950/30">
            <legend className="px-1 font-semibold text-amber-800 dark:text-amber-300">
              {plural(pending.length, "submission")} waiting for review
            </legend>
            <ul className="list-disc space-y-0.5 pl-5 text-slate-700 dark:text-slate-300">
              {pending.slice(0, 5).map((p) => (
                <li key={p.taskId}>{p.title}</li>
              ))}
              {pending.length > 5 && <li>aur {pending.length - 5}</li>}
            </ul>

            <label className="flex cursor-pointer items-start gap-2 text-slate-800 dark:text-slate-200">
              <input
                type="radio"
                name="pending-action"
                checked={pendingAction === "review"}
                onChange={() => setPendingAction("review")}
                className="mt-1"
              />
              <span>
                <b>Review ke liye rakho.</b> Approve kiya to credit {name} ko. Changes maange to task
                upar chune gaye member ko jaayega.
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-slate-800 dark:text-slate-200">
              <input
                type="radio"
                name="pending-action"
                checked={pendingAction === "reassign"}
                onChange={() => setPendingAction("reassign")}
                className="mt-1"
              />
              <span>
                <b>Submission band karke abhi reassign karo.</b> Naya member kaam dobara submit karega.
              </span>
            </label>
          </fieldset>
        )}

        {preview?.completedTasks > 0 && (
          <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={preserveCompleted}
              onChange={(e) => setPreserveCompleted(e.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            <span>
              <b>Preserve completed task history</b>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Completed tasks {name} ke naam par hi rahenge aur analytics me dikhenge.
              </span>
            </span>
          </label>
        )}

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
            onClick={handleRemove}
            disabled={saving || !preview}
            className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            {saving && <Loader2 size={16} className="animate-spin" />}
            {hasActive && reassignTo ? "Remove & Reassign" : "Remove"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
