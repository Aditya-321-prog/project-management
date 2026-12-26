import { useState } from "react";
import { LayoutGrid, List as ListIcon } from "lucide-react";
import KanbanBoard from "../tasks/KanbanBoard";
import ReopenTaskModal from "../tasks/ReopenTaskModal";
import TaskToolbar from "../tasks/TaskToolbar";
import CreateTaskDialog from "./CreateTaskDialog";
import EditTaskDialog from "./EditTaskDialog";
import ProjectTaskCard, { OtherTaskCard } from "./ProjectTaskCard";
import {
  DEFAULT_TASK_FILTERS,
  applyTaskFilters,
  hasActiveFilters,
  isOverdue,
  loadSavedSort,
} from "../../lib/taskUtils";

const VIEW_KEY = "task-view";

// List ya Kanban board (choice yaad rehti hai)
const loadSavedView = () => {
  try {
    return localStorage.getItem(VIEW_KEY) === "board" ? "board" : "list";
  } catch {
    return "list";
  }
};

/**
 * Project ke tasks: search / filter / sort, List aur Board view, aur
 * Create / Edit / Reopen ke popups.
 *
 * Tasks khud nahi laata. Data aur kaam useProjectTasks se props me aate hain.
 */
export default function ProjectTaskList({
  projectId,
  tasks,
  members,
  isAdmin,
  currentUser,
  onReload,
  onMove,
  onRemove,
  onPatch,
}) {
  const [view, setView] = useState(loadSavedView);
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_TASK_FILTERS,
    sortBy: loadSavedSort(),
  }));

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null); // jo task edit ho raha hai
  const [reopening, setReopening] = useState(null);

  const changeView = (next) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // private mode me storage band ho sakta hai
    }
  };

  const isMine = (task) => task.assignedTo?._id === currentUser?._id;
  const otherTasks = tasks.filter((task) => !isMine(task));
  const tasksToRender = isAdmin ? tasks : tasks.filter(isMine);

  // Search + filters + sort lagne ke baad jo dikhana hai
  const visibleTasks = applyTaskFilters(tasksToRender, filters);
  const visibleOtherTasks = applyTaskFilters(otherTasks, filters);
  const totalTaskCount = tasksToRender.length + (isAdmin ? 0 : otherTasks.length);
  const visibleTaskCount = visibleTasks.length + (isAdmin ? 0 : visibleOtherTasks.length);
  const filtersActive = hasActiveFilters(filters);
  const overdueCount = tasks.filter(isOverdue).length;

  // Board par sab tasks dikhte hain (status column se decide hota hai,
  // isliye status filter board par nahi lagta)
  const boardTasks = applyTaskFilters(tasks, { ...filters, status: "all" });

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">Tasks</h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {tasks.length}
          </span>
          {overdueCount > 0 && (
            <button
              type="button"
              onClick={() => setFilters((prev) => ({ ...prev, sortBy: "smart" }))}
              title="Smart sort overdue tasks ko upar rakhta hai"
              className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-400"
            >
              {overdueCount} overdue
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {tasks.length > 0 && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              {[
                { key: "list", label: "List", Icon: ListIcon },
                { key: "board", label: "Board", Icon: LayoutGrid },
              ].map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => changeView(key)}
                  aria-pressed={view === key}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
                    view === key
                      ? "bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-400"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <Icon size={15} />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>
          )}

          {isAdmin && (
            <button
              onClick={() => setCreating(true)}
              className="bg-green-600 text-white px-3 py-2 rounded-lg hover:bg-green-700 transition"
            >
              Add Task
            </button>
          )}
        </div>
      </div>

      {tasks.length > 0 && (
        <TaskToolbar
          filters={filters}
          onChange={setFilters}
          members={members}
          showStatus={view === "list"}
          totalCount={view === "board" ? tasks.length : totalTaskCount}
          visibleCount={view === "board" ? boardTasks.length : visibleTaskCount}
        />
      )}

      {view === "board" && tasks.length > 0 ? (
        <KanbanBoard
          tasks={boardTasks}
          sortBy={filters.sortBy}
          isAdmin={isAdmin}
          userId={currentUser?._id}
          onMove={onMove}
          onReopen={setReopening}
          projectId={projectId}
        />
      ) : (
        <div className="mt-5 space-y-3">
          {!isAdmin && (
            <div className="mb-5">
              <h3 className="text-lg font-bold text-blue-700 dark:text-blue-400">My Tasks</h3>
            </div>
          )}

          {tasks.length === 0 ? (
            <p className="text-slate-500 dark:text-slate-400 mt-2">No tasks yet</p>
          ) : visibleTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700 animate-fade-in">
              <p className="text-slate-500 dark:text-slate-400">
                {filtersActive ? "No tasks match your filters" : "No tasks assigned to you yet"}
              </p>
              {filtersActive && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({
                      ...DEFAULT_TASK_FILTERS,
                      sortBy: prev.sortBy,
                    }))
                  }
                  className="mt-3 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            visibleTasks.map((task) => (
              <ProjectTaskCard
                key={task._id}
                task={task}
                projectId={projectId}
                isAdmin={isAdmin}
                onEdit={setEditing}
                onReopen={setReopening}
                onDelete={onRemove}
              />
            ))
          )}

          {!isAdmin && visibleOtherTasks.length > 0 && (
            <>
              <div className="my-8 border-t border-slate-200 dark:border-slate-700 pt-6">
                <h3 className="text-lg font-bold text-slate-700 dark:text-slate-200">
                  Other Members' Tasks
                </h3>

                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  You can only view these tasks.
                </p>
              </div>

              <div className="space-y-3">
                {visibleOtherTasks.map((task) => (
                  <OtherTaskCard key={task._id} task={task} projectId={projectId} />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <CreateTaskDialog
        open={creating}
        projectId={projectId}
        tasks={tasks}
        members={members}
        onClose={() => setCreating(false)}
        onCreated={onReload}
      />

      {editing && (
        <EditTaskDialog
          projectId={projectId}
          task={editing}
          tasks={tasks}
          members={members}
          currentUser={currentUser}
          onClose={() => setEditing(null)}
          onSaved={onReload}
        />
      )}

      {reopening && (
        <ReopenTaskModal
          projectId={projectId}
          task={reopening}
          onClose={() => setReopening(null)}
          onReopened={(updated) => onPatch(updated._id, updated)}
        />
      )}
    </div>
  );
}
