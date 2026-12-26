import {
  Calendar,
  Download,
  ExternalLink,
  Flag,
  Link2,
  Paperclip,
  RotateCcw,
  SquarePen,
  Trash2,
} from "lucide-react";
import { Link } from "react-router-dom";
import BlockedBadge from "../tasks/BlockedBadge";
import DueBadge from "../tasks/DueBadge";
import ExtensionBadge from "../tasks/ExtensionBadge";
import { STATUS_OPTIONS, isOverdue } from "../../lib/taskUtils";

const STATUS_STYLES = {
  todo: "bg-gray-100 text-gray-700 dark:bg-slate-700 dark:text-slate-300",
  in_progress: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400",
  in_review: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400",
  completed: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
};

const PRIORITY_STYLES = {
  high: "text-red-600 dark:text-red-400",
  medium: "text-yellow-600 dark:text-yellow-400",
  low: "text-green-600 dark:text-green-400",
};

function StatusBadge({ status }) {
  return (
    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${STATUS_STYLES[status]}`}>
      {STATUS_OPTIONS.find((s) => s.value === status)?.label}
    </span>
  );
}

// List view ka poora card: files, links aur admin ke buttons ke saath
export default function ProjectTaskCard({ task, projectId, isAdmin, onEdit, onReopen, onDelete }) {
  const overdue = isOverdue(task);

  return (
    <Link
      to={`/projects/${projectId}/tasks/${task._id}`}
      className={`block border border-slate-200 dark:border-slate-700 rounded-2xl p-5 mb-5 bg-white dark:bg-slate-800 shadow-sm hover:shadow-lg dark:hover:shadow-slate-950/30 transition-all duration-300 hover:-translate-y-1 animate-fade-in-up ${
        overdue ? "border-l-4 border-l-red-500" : ""
      }`}
    >
      <div className="flex justify-between items-start">
        <div>
          <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{task.title}</h3>

          <p className="text-slate-500 dark:text-slate-400 mt-2">{task.description}</p>
        </div>

        <StatusBadge status={task.status} />
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-5">
        <div
          className={`flex items-center gap-2 text-sm font-medium ${
            PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.low
          }`}
        >
          <Flag size={16} />

          {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
        </div>

        <div
          className={`flex items-center gap-2 text-sm ${
            overdue
              ? "font-semibold text-red-600 dark:text-red-400"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          <Calendar size={16} />

          {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No Due Date"}
        </div>

        <DueBadge task={task} />

        <BlockedBadge task={task} />
        <ExtensionBadge task={task} />
      </div>

      {task.attachments?.length > 0 && (
        <div className="mt-5">
          <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300 mb-3">
            <Paperclip size={16} />
            Attachments ({task.attachments.length})
          </div>

          <div className="space-y-2">
            {task.attachments.map((file) => (
              <a
                key={file._id}
                href={file.url}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-between border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                <div>
                  <p className="font-medium text-sm text-slate-800 dark:text-slate-200">
                    📄 {file.filename}
                  </p>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </div>

                <Download size={18} className="text-slate-600 dark:text-slate-300" />
              </a>
            ))}
          </div>
        </div>
      )}

      {task.links?.length > 0 && (
        <div className="mt-5">
          <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300 mb-3">
            <Link2 size={16} />
            Links ({task.links.length})
          </div>

          <div className="space-y-2">
            {task.links.map((link) => (
              <a
                key={link._id}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-between border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                <p className="font-medium text-sm text-blue-600 dark:text-blue-400 truncate">
                  🔗 {link.title || link.url}
                </p>
                <ExternalLink size={16} className="text-slate-500 shrink-0 ml-2" />
              </a>
            ))}
          </div>
        </div>
      )}

      {isAdmin && (
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();

              onEdit(task);
            }}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition cursor-pointer"
          >
            <SquarePen size={18} />
            Edit
          </button>

          {task.status === "completed" && (
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onReopen(task);
              }}
              className="flex items-center gap-2 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 px-4 py-2 rounded-lg transition cursor-pointer"
            >
              <RotateCcw size={18} />
              Reopen
            </button>
          )}

          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();

              onDelete(task._id);
            }}
            className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg transition cursor-pointer"
          >
            <Trash2 size={18} />
            Delete
          </button>
        </div>
      )}
    </Link>
  );
}

// Doosre members ke tasks: chhota card, sirf dekhne ke liye
export function OtherTaskCard({ task, projectId }) {
  return (
    <Link
      to={`/projects/${projectId}/tasks/${task._id}`}
      className="block border border-slate-200 dark:border-slate-700 rounded-2xl p-5 bg-gray-50 dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 transition"
    >
      <div className="flex justify-between">
        <div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{task.title}</h3>

          <p className="text-slate-500 dark:text-slate-400 mt-2">{task.description}</p>

          <div className="mt-3 flex flex-wrap gap-2">
            <DueBadge task={task} />
            <BlockedBadge task={task} />
            <ExtensionBadge task={task} />
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-300 mt-3">
            Assigned to:
            <span className="font-semibold ml-1 text-slate-900 dark:text-slate-100">
              {task.assignedTo?.username || "Unassigned"}
            </span>
          </p>
        </div>

        <StatusBadge status={task.status} />
      </div>
    </Link>
  );
}
