import { format, formatDistanceToNow } from "date-fns";
import { Ban, CheckCircle2, Clock, XCircle } from "lucide-react";

// Submission status ka look - SubmissionsPanel aur SubmissionCompare dono use karte hain
export const STATUS_UI = {
  pending: {
    label: "Waiting for review",
    short: "Pending",
    Icon: Clock,
    badge: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
    ring: "border-amber-300 dark:border-amber-800",
    dot: "bg-amber-500",
  },
  approved: {
    label: "Approved",
    short: "Approved",
    Icon: CheckCircle2,
    badge: "bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400",
    ring: "border-green-300 dark:border-green-900",
    dot: "bg-green-500",
  },
  rejected: {
    label: "Changes requested",
    short: "Changes requested",
    Icon: XCircle,
    badge: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400",
    ring: "border-red-300 dark:border-red-900",
    dot: "bg-red-500",
  },
  // Bina review ke band: member hataya gaya ya task reopen hua
  cancelled: {
    label: "Closed without review",
    short: "Closed",
    Icon: Ban,
    badge: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    ring: "border-slate-300 dark:border-slate-700",
    dot: "bg-slate-400",
  },
};

export const when = (date) =>
  date ? `${formatDistanceToNow(new Date(date), { addSuffix: true })}` : "";

export const exact = (date) => (date ? format(new Date(date), "d MMM yyyy, h:mm a") : "");

// Purane -> naye order (attempt #1 pehla). Array index + 1 = attempt number.
export const chronological = (submissions = []) =>
  [...submissions].sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt));
