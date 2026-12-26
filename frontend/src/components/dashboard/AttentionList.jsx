import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Inbox,
  Lock,
  UserX,
} from "lucide-react";

const taskUrl = (t) => `/projects/${t.project?._id}/tasks/${t._id}`;
const s = (n) => (n === 1 ? "" : "s");

// to: is sab ke liye ek page hai to seedha wahin. Warna click par tasks ki list khulti hai.
const TYPES = {
  reviews: {
    Icon: Inbox,
    text: (n) => `${n} submission${s(n)} waiting for your review`,
    to: "/reviews",
    link: (t) => `/reviews/${t.project?._id}/${t._id}`,
  },
  extensions: {
    Icon: CalendarClock,
    text: (n) => `${n} deadline request${s(n)} waiting for your decision`,
    to: "/reviews?tab=extensions",
  },
  blocked: {
    Icon: Lock,
    text: (n) => `${n} task${s(n)} ${n === 1 ? "is" : "are"} blocked`,
    link: taskUrl,
  },
  unassigned: {
    Icon: UserX,
    text: (n) => `${n} task${s(n)} ${n === 1 ? "has" : "have"} no assignee`,
    link: taskUrl,
  },
  projectsAtRisk: {
    Icon: AlertTriangle,
    text: (n) => `${n} project${s(n)} ${n === 1 ? "has" : "have"} overdue high-priority tasks`,
    link: (p) => `/projects/${p._id}`,
  },
};

const rowClass =
  "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium text-slate-800 transition hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800/60";

export default function AttentionList({ items }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <h2 className="mb-3 text-xl font-semibold text-slate-900 dark:text-white">
        Needs your attention
      </h2>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 py-6 text-slate-500 dark:text-slate-400">
          <CheckCircle2 size={18} className="text-green-500" />
          Sab theek hai, kuch atka hua nahi hai.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((item) => (
            <AttentionItem key={item.type} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}

function AttentionItem({ item }) {
  const [open, setOpen] = useState(false);
  const { Icon, text, to, link } = TYPES[item.type] || {};
  if (!Icon) return null;

  const targets = item.tasks || item.projects || [];
  // Ek hi cheez hai to list kholne ki zaroorat nahi, seedha wahin jao
  const direct = item.count === 1 && link && targets[0] ? link(targets[0]) : to;
  const content = (
    <>
      <Icon size={18} className="shrink-0 text-slate-500 dark:text-slate-400" />
      <span className="min-w-0 flex-1">{text(item.count)}</span>
    </>
  );

  if (direct) {
    return (
      <li>
        <Link to={direct} className={rowClass}>
          {content}
          <ChevronRight size={16} className="shrink-0 text-slate-400" />
        </Link>
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={rowClass}
      >
        {content}
        <ChevronDown
          size={16}
          className={`shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <ul className="mb-2 ml-10 space-y-0.5 text-sm">
          {targets.map((t) => (
            <li key={t._id}>
              <Link
                to={link(t)}
                className="block truncate rounded-md px-2 py-1.5 text-slate-700 hover:bg-slate-100 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-400"
              >
                {t.title || t.name}
                <span className="ml-2 text-xs text-slate-400">
                  {t.project?.name || `${t.count} task${s(t.count)}`}
                </span>
              </Link>
            </li>
          ))}
          {item.count > targets.length && (
            <li className="px-2 py-1.5 text-xs text-slate-400">
              aur {item.count - targets.length}
            </li>
          )}
        </ul>
      )}
    </li>
  );
}
