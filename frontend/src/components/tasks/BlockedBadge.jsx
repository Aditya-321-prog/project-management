import { Lock } from "lucide-react";
import { blockedText } from "../../lib/taskUtils";

// "Blocked by Login Integration" wala badge (card, list aur task page par)
export default function BlockedBadge({ task, className = "" }) {
  if (!task?.isBlocked) return null;
  const text = blockedText(task);

  return (
    <span
      title={text}
      className={`inline-flex max-w-full items-start gap-1 rounded-xl bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-800 ring-1 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-900 ${className}`}
    >
      <Lock size={12} className="mt-0.5 shrink-0" />
      {/* Naam poora dikhe: kai dependencies ho to 3 lines tak */}
      <span className="line-clamp-3 break-words">{text}</span>
    </span>
  );
}
