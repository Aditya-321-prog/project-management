import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  MessageSquareQuote,
  RotateCcw,
} from "lucide-react";

import Avatar from "./Avatar";
import { FileList } from "./fileUtils";
import { STATUS_UI, exact, when } from "./submissionUtils";

// ==========================================================
// Ek submission (timeline item) + admin ka review box.
// Task page aur Review Inbox dono yahi use karte hain.
// ==========================================================
export default function SubmissionItem({ submission, attempt, isLatest, canReview, onReview }) {
  const ui = STATUS_UI[submission.status] || STATUS_UI.pending;
  const StatusIcon = ui.Icon;
  const reviewer = submission.reviewedBy?._id ? submission.reviewedBy : null;

  return (
    <li className="relative animate-fade-in-up">
      {/* Timeline dot */}
      <span
        className={`absolute -left-[33px] top-4 h-4 w-4 rounded-full border-4 border-white dark:border-slate-900 ${ui.dot}`}
      />

      <div
        className={`rounded-2xl border bg-white p-4 dark:bg-slate-900 ${
          isLatest ? ui.ring : "border-slate-200 dark:border-slate-800"
        }`}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Avatar user={submission.submittedBy} size={34} />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {submission.submittedBy?.fullName || submission.submittedBy?.username || "Member"}
                <span className="ml-2 text-xs font-normal text-slate-400">
                  Attempt #{attempt}
                  {submission.cycle > 1 && `, round ${submission.cycle}`}
                </span>
              </p>
              <p
                className="text-xs text-slate-500 dark:text-slate-400"
                title={exact(submission.submittedAt)}
              >
                Submitted {when(submission.submittedAt)}
              </p>
            </div>
          </div>
          <span
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${ui.badge}`}
          >
            <StatusIcon size={13} />
            {ui.label}
          </span>
        </div>

        {/* Member ka note */}
        {submission.note && (
          <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 px-3 py-2 text-sm italic text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            “{submission.note}”
          </p>
        )}

        {/* Files */}
        {submission.files?.length > 0 && (
          <div className="mt-3">
            <FileList files={submission.files} compact />
          </div>
        )}

        {/* Links */}
        {submission.links?.length > 0 && (
          <div className="mt-2 space-y-1.5">
            {submission.links.map((link, index) => (
              <a
                key={link._id || index}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3 rounded-xl border border-slate-200 p-2.5 transition hover:border-blue-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-blue-800 dark:hover:bg-slate-800/60"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
                  <Link2 size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-800 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
                    {link.title || link.url}
                  </span>
                  <span className="block truncate text-xs text-slate-400">{link.url}</span>
                </span>
                <ExternalLink size={14} className="shrink-0 text-slate-400" />
              </a>
            ))}
          </div>
        )}

        {/* Reviewer ka feedback */}
        {submission.status !== "pending" && (
          <div
            className={`mt-4 rounded-xl border-l-4 p-3 ${
              submission.status === "approved"
                ? "border-green-500 bg-green-50 dark:bg-green-950/30"
                : submission.status === "cancelled"
                  ? "border-slate-400 bg-slate-50 dark:bg-slate-800/60"
                  : "border-red-500 bg-red-50 dark:bg-red-950/30"
            }`}
          >
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <MessageSquareQuote size={14} />
              {reviewer ? (
                <>
                  <Avatar user={reviewer} size={18} />
                  <span className="font-semibold">{reviewer.fullName || reviewer.username}</span>
                </>
              ) : (
                <span className="font-semibold">Reviewer</span>
              )}
              <span title={exact(submission.reviewedAt)}>· {when(submission.reviewedAt)}</span>
            </div>
            <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-100">
              {submission.feedback ||
                (submission.status === "approved"
                  ? "Approved without comments."
                  : "No feedback given.")}
            </p>
          </div>
        )}

        {canReview && <ReviewBox submissionId={submission._id} onReview={onReview} />}
      </div>
    </li>
  );
}

// ==========================================================
// Admin review (har submission ka apna feedback box)
// ==========================================================
const QUICK_FEEDBACK = [
  "Great work! 👏",
  "Looks good",
  "Please add more details",
  "Check the requirements again",
];

function ReviewBox({ submissionId, onReview }) {
  const [feedback, setFeedback] = useState("");
  const [loading, setLoading] = useState(null);
  const [error, setError] = useState("");

  const review = async (status) => {
    if (status === "rejected" && !feedback.trim()) {
      setError(
        "Changes maangne ke liye feedback likhna zaroori hai - member ko pata chale kya theek karna hai.",
      );
      return;
    }
    setError("");
    setLoading(status);
    try {
      await onReview(submissionId, status, feedback.trim());
    } catch (err) {
      setError(err?.response?.data?.message || "Review save nahi hua");
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700 animate-fade-in">
      <p className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
        Review this submission
      </p>

      <div className="mb-2 flex flex-wrap gap-1.5">
        {QUICK_FEEDBACK.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setFeedback((prev) => (prev ? `${prev} ${q}` : q))}
            className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300"
          >
            {q}
          </button>
        ))}
      </div>

      <textarea
        value={feedback}
        onChange={(e) => setFeedback(e.target.value)}
        maxLength={2000}
        rows={3}
        placeholder="Feedback likho - kya achha tha, kya badalna hai…"
        className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
      />

      {error && <p className="mt-1 text-sm text-red-500 animate-fade-in">{error}</p>}

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button
          onClick={() => review("rejected")}
          disabled={Boolean(loading)}
          className="flex items-center gap-1.5 rounded-xl border border-red-300 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
        >
          {loading === "rejected" ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <RotateCcw size={15} />
          )}
          Request changes
        </button>
        <button
          onClick={() => review("approved")}
          disabled={Boolean(loading)}
          className="flex items-center gap-1.5 rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
        >
          {loading === "approved" ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <CheckCircle2 size={15} />
          )}
          Approve
        </button>
      </div>
    </div>
  );
}
