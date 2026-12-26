import { useId } from "react";
import { X } from "lucide-react";

const fieldClass =
  "w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100";

const isWorkable = (task) => ["todo", "in_progress"].includes(task.status);

/**
 * Create Task aur Edit Task dono me: Depends on, Blocking tasks, Mark as blocked.
 *
 * value = { dependencies: [id], blocking: [id], isBlocked: bool, blockerReason: string }
 */
export default function DependencyFields({ tasks, taskId = null, value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const others = tasks.filter((t) => t._id !== taskId);
  const checkboxId = useId();

  return (
    <fieldset className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <legend className="px-1 text-sm font-semibold text-slate-700 dark:text-slate-300">
        Dependencies and blockers
      </legend>

      <TaskPicker
        label="Depends on"
        hint="Ye tasks complete honge tabhi ye task shuru hoga"
        all={others}
        selected={value.dependencies}
        // Complete ho chuke task ka intezaar karne ka matlab nahi. Jo "Blocking" me hai
        // use yahan bhi chuna to seedha chakkar ban jaata.
        options={others.filter((t) => t.status !== "completed" && !value.blocking.includes(t._id))}
        onChange={(dependencies) => set({ dependencies })}
      />

      <TaskPicker
        label="Blocking tasks"
        hint="Ye tasks is task ke complete hone ka intezaar karenge"
        all={others}
        selected={value.blocking}
        options={others.filter((t) => isWorkable(t) && !value.dependencies.includes(t._id))}
        onChange={(blocking) => set({ blocking })}
      />

      <div>
        <label
          htmlFor={checkboxId}
          className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300"
        >
          <input
            id={checkboxId}
            type="checkbox"
            checked={value.isBlocked}
            onChange={(e) => set({ isBlocked: e.target.checked })}
            className="h-4 w-4"
          />
          Mark as blocked
        </label>
        {value.isBlocked && (
          <input
            type="text"
            value={value.blockerReason}
            maxLength={500}
            onChange={(e) => set({ blockerReason: e.target.value })}
            placeholder="Blocker reason, jaise: client se API key nahi mili"
            aria-label="Blocker reason"
            className={`${fieldClass} mt-2`}
          />
        )}
      </div>
    </fieldset>
  );
}

// Dropdown se task chuno, chuna hua chip ban jaata hai
function TaskPicker({ label, hint, all, options, selected, onChange }) {
  const available = options.filter((t) => !selected.includes(t._id));
  const titleOf = (id) => all.find((t) => t._id === id)?.title || "Task";

  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}
        <select
          value=""
          disabled={!available.length}
          onChange={(e) => e.target.value && onChange([...selected, e.target.value])}
          className={`${fieldClass} mt-1.5 disabled:opacity-60`}
        >
          <option value="">{available.length ? "Task chuno" : "Koi aur task nahi hai"}</option>
          {available.map((t) => (
            <option key={t._id} value={t._id}>
              {t.title}
              {t.assignedTo ? ` (${t.assignedTo.username})` : ""}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>

      {selected.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {selected.map((id) => (
            <li
              key={id}
              className="flex max-w-full items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1.5 text-sm text-slate-800 dark:bg-slate-800 dark:text-slate-200"
            >
              <span className="truncate">{titleOf(id)}</span>
              <button
                type="button"
                onClick={() => onChange(selected.filter((x) => x !== id))}
                aria-label={`Remove ${titleOf(id)}`}
                className="shrink-0 rounded-full p-1 text-slate-500 hover:bg-slate-200 hover:text-red-600 dark:hover:bg-slate-700"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
