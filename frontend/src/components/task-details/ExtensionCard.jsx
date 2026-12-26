import { useState } from "react";
import { ArrowRight, CalendarClock } from "lucide-react";
import ExtensionDecision from "../tasks/ExtensionDecision";
import RequestExtensionModal from "../tasks/RequestExtensionModal";
import { getErrorMessage } from "../../lib/config";
import { formatDueDate } from "../../lib/taskUtils";
import { exact, when } from "./submissionUtils";

const STATUS = {
  pending: {
    label: "Waiting",
    cls: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
  },
  approved: {
    label: "Approved",
    cls: "bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400",
  },
  rejected: {
    label: "Rejected",
    cls: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400",
  },
  cancelled: {
    label: "Closed",
    cls: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  },
};

const nameOf = (user) => user?.fullName || user?.username || "Member";

/**
 * Task page: deadline badhane ki request, admin ka faisla, aur poori history.
 */
export default function ExtensionCard({
  task,
  currentUserId,
  isAssignee,
  isProjectAdmin,
  onRequest, // ({ requestedDueDate, reason }) => Promise
  onDecide, // (requestId, status, note) => Promise
  onWithdraw, // (requestId) => Promise
}) {
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);

  const requests = [...(task.extensionRequests || [])].reverse(); // nayi pehle
  const pending = requests.find((r) => r.status === "pending");
  const timesExtended = requests.filter((r) => r.status === "approved").length;
  const canRequest =
    isAssignee &&
    Boolean(task.dueDate) &&
    !pending &&
    ["todo", "in_progress"].includes(task.status);

  if (!canRequest && !requests.length) return null;

  const withdraw = async () => {
    setWithdrawing(true);
    setError("");
    try {
      await onWithdraw(pending._id);
    } catch (err) {
      setError(getErrorMessage(err, "Request wapas nahi hui"));
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <section
      id="extension"
      className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <h3 className="mb-3 flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
        <CalendarClock size={17} className="text-blue-600" />
        Deadline extension
      </h3>

      {task.originalDueDate && (
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
          Original deadline: <b>{formatDueDate(task.originalDueDate)}</b>
          {timesExtended > 0 && <> ({timesExtended} baar badhi)</>}
        </p>
      )}

      {canRequest && (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="w-full rounded-xl border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950/40"
        >
          Request deadline extension
        </button>
      )}

      {requests.length > 0 && (
        <ul className={`space-y-3 ${canRequest ? "mt-4" : ""}`}>
          {requests.map((r) => (
            <li
              key={r._id}
              className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  {formatDueDate(r.currentDueDate)}
                  <ArrowRight size={14} className="text-slate-400" />
                  {formatDueDate(r.requestedDueDate)}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[r.status]?.cls}`}
                >
                  {STATUS[r.status]?.label}
                </span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-slate-700 dark:text-slate-300">
                {r.reason}
              </p>
              <p
                className="mt-1 text-xs text-slate-500 dark:text-slate-400"
                title={exact(r.createdAt)}
              >
                {nameOf(r.requestedBy)}, {when(r.createdAt)}
              </p>
              {r.decidedBy && (
                <p className="mt-2 break-words border-t border-slate-100 pt-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                  <b>{nameOf(r.decidedBy)}</b> ne {STATUS[r.status].label.toLowerCase()} kiya
                  {r.note && <>: {r.note}</>}
                </p>
              )}

              {r === pending && isProjectAdmin && (
                <ExtensionDecision onDecide={(status, note) => onDecide(r._id, status, note)} />
              )}
              {r === pending && r.requestedBy?._id === currentUserId && (
                <button
                  type="button"
                  onClick={withdraw}
                  disabled={withdrawing}
                  className="mt-2 text-xs font-semibold text-slate-500 underline hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  Request wapas lo
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-500">
          {error}
        </p>
      )}

      {showForm && (
        <RequestExtensionModal
          task={task}
          onClose={() => setShowForm(false)}
          onSubmit={onRequest}
        />
      )}
    </section>
  );
}
