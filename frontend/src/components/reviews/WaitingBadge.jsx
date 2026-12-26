import { exact } from "../task-details/submissionUtils";
import { waitingInfo } from "../../lib/taskUtils";

const DOT = { fresh: "bg-green-500", slow: "bg-orange-500", late: "bg-red-500" };

// Kitni der se intezaar: 1 din se kam green, 3 din se kam orange, warna red
export default function WaitingBadge({ since }) {
  const { label, level } = waitingInfo(since);
  return (
    <span
      title={exact(since)}
      className="inline-flex items-center gap-2 whitespace-nowrap font-medium text-slate-700 dark:text-slate-200"
    >
      <span className={`h-2.5 w-2.5 rounded-full ${DOT[level]}`} />
      {label}
    </span>
  );
}
