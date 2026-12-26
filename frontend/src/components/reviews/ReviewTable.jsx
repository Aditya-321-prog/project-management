import { Link } from "react-router-dom";
import { Paperclip } from "lucide-react";
import Avatar from "../task-details/Avatar";
import WaitingBadge from "./WaitingBadge";

const nameOf = (user) => user?.fullName || user?.username || "Unknown";

// Pending reviews ki list. linkTo(item) = us review ka URL
export default function ReviewTable({ items, linkTo }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <th className="px-5 py-3 font-medium">Task</th>
            <th className="px-3 py-3 font-medium">Project</th>
            <th className="px-3 py-3 font-medium">Submitted by</th>
            <th className="px-3 py-3 font-medium">Waiting</th>
            <th className="px-5 py-3 text-right font-medium">Action</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const { submission } = item;
            const attachments = submission.fileCount + submission.linkCount;
            return (
              <tr
                key={item._id}
                className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/40"
              >
                <td className="max-w-72 px-5 py-3">
                  <Link
                    to={linkTo(item)}
                    className="block truncate font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400"
                  >
                    {item.title}
                  </Link>
                  <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    Attempt {item.attempts}
                    <span className="flex items-center gap-1">
                      <Paperclip size={11} />
                      {attachments}
                    </span>
                    {item.assignedBy && (
                      <span className="truncate">Assigned by {nameOf(item.assignedBy)}</span>
                    )}
                  </span>
                </td>
                <td className="max-w-44 truncate px-3 py-3 text-slate-700 dark:text-slate-300">
                  {item.project?.name}
                </td>
                <td className="px-3 py-3 text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-2">
                    <Avatar user={submission.submittedBy} size={24} />
                    <span className="max-w-36 truncate">{nameOf(submission.submittedBy)}</span>
                  </span>
                </td>
                <td className="px-3 py-3">
                  <WaitingBadge since={submission.submittedAt} />
                </td>
                <td className="px-5 py-3 text-right">
                  <Link
                    to={linkTo(item)}
                    className="inline-block rounded-lg bg-blue-600 px-3.5 py-1.5 font-semibold text-white transition hover:bg-blue-700"
                  >
                    Review
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
