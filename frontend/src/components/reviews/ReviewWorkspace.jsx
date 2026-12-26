import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, GitCompareArrows } from "lucide-react";

import { compareSubmissions, getTaskById, reviewTask } from "../../services/taskService";
import { getErrorMessage } from "../../lib/config";
import { formatDueDate } from "../../lib/taskUtils";
import useTaskEvents from "../../hooks/useTaskEvents";
import { CardSkeleton } from "../common/Skeleton";
import FilePreview from "../task-details/FilePreview";
import { FileList } from "../task-details/fileUtils";
import SubmissionCompare from "../task-details/SubmissionCompare";
import SubmissionItem from "../task-details/SubmissionItem";
import { chronological } from "../task-details/submissionUtils";

const card =
  "rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6";
const navButton =
  "flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800";

/**
 * Ek submission ka review: files, pichhle attempt se compare, faisla.
 * Task page wale hi components use hote hain, isliye dono jagah same dikhta hai.
 */
export default function ReviewWorkspace({
  projectId,
  taskId,
  position, // "2 of 25" ke liye; list me na ho to 0
  total,
  backTo,
  previousTo, // null = pehla hai
  nextTo, // null = aur nahi hai
  onReviewed, // (status) => void
}) {
  const [task, setTask] = useState(null);
  const [error, setError] = useState("");
  const [comparing, setComparing] = useState(false);

  const load = useCallback(
    async (isStale = () => false) => {
      try {
        const res = await getTaskById(projectId, taskId);
        if (isStale()) return;
        setTask(res.data.data);
        setError("");
      } catch (err) {
        if (!isStale()) setError(getErrorMessage(err, "Task load nahi hua"));
      }
    },
    [projectId, taskId],
  );

  // Jaldi se "Next" dabao to purane task ka late jawab naye par na aaye
  useEffect(() => {
    let stale = false;
    load(() => stale);
    return () => {
      stale = true;
    };
  }, [load]);
  // Isi beech doosra admin review kar de to yahan bhi pata chale
  useTaskEvents(load);

  const handleCompare = useCallback(
    (fromId, toId) =>
      compareSubmissions(projectId, taskId, fromId, toId).then((res) => res.data.data),
    [projectId, taskId],
  );

  const handleReview = async (submissionId, status, feedback) => {
    await reviewTask(projectId, taskId, { submissionId, status, feedback });
    onReviewed(status);
  };

  const ordered = chronological(task?.submissions);
  const pending = ordered.find((s) => s.status === "pending");
  const shown = pending || ordered.at(-1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={backTo}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-blue-600 dark:text-slate-400"
        >
          <ArrowLeft size={16} />
          Review Inbox
        </Link>
        <div className="flex items-center gap-2">
          {position > 0 && (
            <span className="mr-1 text-sm text-slate-500 dark:text-slate-400">
              {position} of {total}
            </span>
          )}
          {previousTo && (
            <Link to={previousTo} className={navButton}>
              <ChevronLeft size={16} />
              Previous
            </Link>
          )}
          {nextTo && (
            <Link to={nextTo} className={navButton}>
              Next
              <ChevronRight size={16} />
            </Link>
          )}
        </div>
      </div>

      {error && !task && <p className={`${card} text-sm text-red-500`}>{error}</p>}
      {!task && !error && <CardSkeleton lines={6} />}

      {task && (
        <>
          <section className={card}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 className="min-w-0 break-words text-2xl font-bold text-slate-900 dark:text-white">
                {task.title}
              </h1>
              <Link
                to={`/projects/${projectId}/tasks/${taskId}`}
                className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                <ExternalLink size={14} />
                Full task page
              </Link>
            </div>
            <p className="mt-1 text-sm capitalize text-slate-500 dark:text-slate-400">
              {task.priority} priority
              {task.dueDate && <>, due {formatDueDate(task.dueDate)}</>}
            </p>
            {task.description && (
              <p className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {task.description}
              </p>
            )}
            {task.attachments?.length > 0 && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">
                  Task ki files ({task.attachments.length})
                </summary>
                <div className="mt-2">
                  <FileList files={task.attachments} compact />
                </div>
              </details>
            )}
          </section>

          {!pending && (
            <p className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-800 dark:border-green-900 dark:bg-green-950/30 dark:text-green-300">
              Is task me ab koi review baaki nahi hai.
              {nextTo ? " Next dabakar agla review kholo." : ""}
            </p>
          )}

          {shown && (
            <div className="grid items-start gap-5 xl:grid-cols-2">
              <FilePreview key={shown._id} files={shown.files} />
              <section className={`${card} ${shown.files?.length ? "" : "xl:col-span-2"}`}>
                <ol className="relative border-l-2 border-slate-100 pl-6 dark:border-slate-800">
                  <SubmissionItem
                    key={shown._id}
                    submission={shown}
                    attempt={ordered.indexOf(shown) + 1}
                    isLatest
                    canReview={Boolean(pending)}
                    onReview={handleReview}
                  />
                </ol>
              </section>
            </div>
          )}

          {ordered.length >= 2 && (
            <section className={card}>
              <button
                type="button"
                aria-expanded={comparing}
                onClick={() => setComparing((v) => !v)}
                className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100"
              >
                <GitCompareArrows size={17} className="text-blue-600" />
                {comparing ? "Hide comparison" : "Compare previous submission"}
              </button>
              {comparing && <SubmissionCompare submissions={ordered} onCompare={handleCompare} />}
            </section>
          )}
        </>
      )}
    </div>
  );
}
