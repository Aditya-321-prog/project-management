import { CalendarClock } from "lucide-react";

// Card par: member ne deadline badhane ko kaha hai, admin ka jawab baaki hai
export default function ExtensionBadge({ task, className = "" }) {
  if (!task?.hasPendingExtension) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:ring-violet-900 ${className}`}
    >
      <CalendarClock size={12} />
      Extension requested
    </span>
  );
}
