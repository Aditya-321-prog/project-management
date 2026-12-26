import { Link } from "react-router-dom";
import CountUp from "../common/CountUp";

const CARDS = [
  {
    key: "overdue",
    view: "overdue",
    label: "Overdue",
    dot: "bg-red-500",
    text: "text-red-600 dark:text-red-400",
  },
  {
    key: "today",
    view: "today",
    label: "Due Today",
    dot: "bg-orange-500",
    text: "text-orange-600 dark:text-orange-400",
  },
  {
    key: "changes",
    view: "changes",
    label: "Changes Requested",
    dot: "bg-violet-500",
    text: "text-violet-600 dark:text-violet-400",
  },
  {
    key: "completed",
    view: "completed",
    label: "Completed",
    dot: "bg-green-500",
    text: "text-green-600 dark:text-green-400",
  },
];

const greeting = (hour = new Date().getHours()) => {
  if (hour >= 5 && hour < 12) return "Good Morning";
  if (hour >= 12 && hour < 17) return "Good Afternoon";
  return "Good Evening";
};

// "Good Morning, Aditya" + 4 numbers. Har card My Tasks ki wahi list kholta hai.
export default function TodaySummary({ user, counts }) {
  const name = (user?.fullName || user?.username || "").trim().split(/\s+/)[0];

  return (
    <div>
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
        {greeting()}
        {name && `, ${name}`} 👋
      </h1>
      <div className="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-4 stagger">
        {CARDS.map(({ key, view, label, dot, text }) => (
          <Link
            key={key}
            to={`/my-tasks?view=${view}`}
            className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900"
          >
            <span className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
              {label}
            </span>
            <p className={`mt-3 text-4xl font-extrabold ${text}`}>
              <CountUp value={counts[key] ?? 0} />
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
