import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import ExtensionDecision from "../tasks/ExtensionDecision";
import { formatDueDate } from "../../lib/taskUtils";
import WaitingBadge from "./WaitingBadge";

// Saare projects ki deadline extension requests. onDecide(item, status, note) => Promise
export default function ExtensionRequests({ items, onDecide }) {
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {items.map((item) => {
        const { request } = item;
        return (
          <li
            key={request._id}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  to={`/projects/${item.project?._id}/tasks/${item._id}`}
                  className="block truncate font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400"
                >
                  {item.title}
                </Link>
                <p className="truncate text-sm text-slate-500 dark:text-slate-400">
                  {item.project?.name},{" "}
                  {request.requestedBy?.fullName || request.requestedBy?.username}
                </p>
              </div>
              <span className="text-sm">
                <WaitingBadge since={request.createdAt} />
              </span>
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {formatDueDate(request.currentDueDate)}
              <ArrowRight size={15} className="text-slate-400" />
              {formatDueDate(request.requestedDueDate)}
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600 dark:text-slate-300">
              {request.reason}
            </p>
            <ExtensionDecision onDecide={(status, note) => onDecide(item, status, note)} />
          </li>
        );
      })}
    </ul>
  );
}
