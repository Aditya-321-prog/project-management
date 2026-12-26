import { Link } from "react-router-dom";
import { formatDueDate } from "../../lib/taskUtils";

const PRIORITY = {
  high: { label: "High", dot: "bg-red-500" },
  medium: { label: "Medium", dot: "bg-yellow-500" },
  low: { label: "Low", dot: "bg-green-500" },
};

const ACTION = {
  start: { label: "Start", cls: "bg-blue-600 text-white" },
  continue: { label: "Continue", cls: "bg-blue-600 text-white" },
  resubmit: { label: "Resubmit", cls: "bg-violet-600 text-white" },
};

const deadlineOf = ({ daysLeft, dueDate }) => {
  if (daysLeft === null) return { text: "No deadline", cls: "text-slate-400" };
  if (daysLeft < 0) {
    const n = Math.abs(daysLeft);
    return {
      text: `Overdue by ${n} day${n > 1 ? "s" : ""}`,
      cls: "font-semibold text-red-600 dark:text-red-400",
    };
  }
  if (daysLeft === 0)
    return { text: "Today", cls: "font-semibold text-orange-600 dark:text-orange-400" };
  if (daysLeft === 1) return { text: "Tomorrow", cls: "text-slate-700 dark:text-slate-200" };
  return { text: formatDueDate(dueDate), cls: "text-slate-700 dark:text-slate-200" };
};

const columns = "sm:grid sm:grid-cols-[6rem_minmax(0,1fr)_9rem_6rem] sm:items-center sm:gap-4";

// Aaj ka kaam, order me (order backend banata hai: dashboard.service.js)
export default function PriorityList({ tasks }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          Your priorities today
        </h2>
        <Link
          to="/my-tasks"
          className="shrink-0 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
        >
          All my tasks
        </Link>
      </div>

      {tasks.length === 0 ? (
        <p className="py-6 text-slate-500 dark:text-slate-400">
          Abhi tumhare paas karne layak koi kaam nahi hai.
        </p>
      ) : (
        <>
          <div
            className={`hidden px-3 pb-2 text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 ${columns}`}
          >
            <span>Priority</span>
            <span>Task</span>
            <span>Deadline</span>
            <span className="text-right">Action</span>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {tasks.map((task) => {
              const priority = PRIORITY[task.priority] || PRIORITY.medium;
              const action = ACTION[task.action];
              const deadline = deadlineOf(task);
              return (
                <li key={task._id}>
                  <Link
                    to={`/projects/${task.project?._id}/tasks/${task._id}`}
                    className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg px-3 py-3 text-sm transition hover:bg-slate-50 dark:hover:bg-slate-800/60 ${columns}`}
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                      <span className={`h-2.5 w-2.5 rounded-full ${priority.dot}`} />
                      {priority.label}
                    </span>
                    <span className="order-first w-full min-w-0 sm:order-none sm:w-auto">
                      <span className="block truncate font-semibold text-slate-900 dark:text-slate-100">
                        {task.title}
                      </span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {task.project?.name}
                      </span>
                    </span>
                    <span className={deadline.cls}>{deadline.text}</span>
                    <span className="ml-auto text-right">
                      <span
                        className={`inline-block rounded-lg px-3 py-1 text-xs font-semibold ${action.cls}`}
                      >
                        {action.label}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
