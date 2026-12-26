import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Calendar,
  Loader2,
  Flag,
  FolderOpen,
} from "lucide-react";

import { getMyTasks, getMyTasksSummary } from "../../services/taskService";
import { getErrorMessage } from "../../lib/config";
import socket from "../../socket/socket";
import TaskToolbar from "../../components/tasks/TaskToolbar";
import BlockedBadge from "../../components/tasks/BlockedBadge";
import DueBadge from "../../components/tasks/DueBadge";
import { PageSkeleton } from "../../components/common/Skeleton";
import CountUp from "../../components/common/CountUp";
import {
  DEFAULT_TASK_FILTERS,
  hasActiveFilters,
  isOverdue,
  loadSavedSort,
} from "../../lib/taskUtils";

const STATUS_STYLES = {
  todo: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300",
  in_progress: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400",
  in_review: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400",
  completed: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
};

const STATUS_LABELS = {
  todo: "Todo",
  in_progress: "In Progress",
  in_review: "In Review",
  completed: "Completed",
};

const PRIORITY_STYLES = {
  high: "text-red-600 dark:text-red-400",
  medium: "text-yellow-600 dark:text-yellow-400",
  low: "text-green-600 dark:text-green-400",
};

// Upar ke stat cards - click karne par quick filter lagta hai.
// Kaunsa task kis card me aata hai, ye backend decide karta hai (myTasks.service.js)
const QUICK_VIEWS = {
  active: {
    label: "Active",
    icon: ClipboardList,
    color: "text-blue-600 dark:text-blue-400",
    ring: "ring-blue-500",
  },
  overdue: {
    label: "Overdue",
    icon: AlertTriangle,
    color: "text-red-600 dark:text-red-400",
    ring: "ring-red-500",
  },
  week: {
    label: "Due this week",
    icon: CalendarClock,
    color: "text-amber-600 dark:text-amber-400",
    ring: "ring-amber-500",
  },
  completed: {
    label: "Completed",
    icon: CheckCircle2,
    color: "text-green-600 dark:text-green-400",
    ring: "ring-green-500",
  },
};

// Inke cards yahan nahi hain, sirf dashboard se khulte hain (/my-tasks?view=today)
const LINKED_VIEWS = {
  today: { label: "Due today" },
  changes: { label: "Changes requested" },
};
const VIEWS = { ...QUICK_VIEWS, ...LINKED_VIEWS };

const PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100; // backend ki limit

// "all" / khaali wale filters bhejne ki zaroorat nahi
const toParams = (scope, view, filters, search) =>
  Object.fromEntries(
    Object.entries({
      scope,
      view,
      search: search.trim(),
      status: filters.status,
      priority: filters.priority,
      project: filters.project,
      assignee: filters.assignee,
      sortBy: filters.sortBy,
    }).filter(([, value]) => value && value !== "all"),
  );

const EMPTY_PAGE = { tasks: [], nextCursor: null, total: 0 };
const EMPTY_SUMMARY = { counts: {}, projects: [], assignees: [] };

export default function MyTasks() {
  const [scope, setScope] = useState("assigned");
  // View URL me rehta hai: dashboard ka card seedha sahi list kholta hai,
  // aur task dekh kar wapas aane par wahi list milti hai
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedView = searchParams.get("view");
  const quickView = requestedView === "all" || VIEWS[requestedView] ? requestedView : "active";
  const setQuickView = (view) =>
    setSearchParams(view === "active" ? {} : { view }, { replace: true });
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_TASK_FILTERS,
    sortBy: loadSavedSort(),
  }));
  // Har letter par API na chale: type karna rukne ke 300ms baad search
  const [search, setSearch] = useState("");

  const [page, setPage] = useState(EMPTY_PAGE);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true); // pehli baar
  const [refreshing, setRefreshing] = useState(false); // filter / sort badla
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setSearch(filters.search), 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const params = useMemo(
    () => toParams(scope, quickView, filters, search),
    // filters.search jaan-boojh kar nahi hai (debounced "search" use hota hai)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope, quickView, filters.status, filters.priority, filters.project, filters.assignee, filters.sortBy, search],
  );

  // Filter jaldi-jaldi badle to purani request ka late jawab nayi list ko na badle
  const requestId = useRef(0);
  const loadedCount = useRef(0);
  useEffect(() => {
    loadedCount.current = page.tasks.length;
  }, [page.tasks.length]);

  // Shuru se load. count = kitne tasks chahiye (live refresh par utne hi
  // wapas laate hain jitne user "Load more" karke dekh chuka tha)
  const loadFromStart = useCallback(
    async (count = PAGE_SIZE) => {
      const id = ++requestId.current;
      setLoadingMore(false);
      setRefreshing(true);
      try {
        let tasks = [];
        let cursor;
        let total = 0;
        do {
          const limit = Math.min(count - tasks.length, MAX_PAGE_SIZE);
          const res = await getMyTasks({ ...params, limit, ...(cursor && { cursor }) });
          if (id !== requestId.current) return;
          const data = res.data.data;
          if (!cursor) total = data.total;
          tasks = [...tasks, ...data.tasks];
          cursor = data.nextCursor;
        } while (cursor && tasks.length < count);

        setPage({ tasks, nextCursor: cursor, total });
        setError("");
      } catch (err) {
        if (id === requestId.current) setError(getErrorMessage(err, "Tasks load nahi hue"));
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [params],
  );

  const loadMore = async () => {
    if (!page.nextCursor || loadingMore) return;
    const id = requestId.current;
    setLoadingMore(true);
    try {
      const res = await getMyTasks({ ...params, limit: PAGE_SIZE, cursor: page.nextCursor });
      if (id !== requestId.current) return;
      const { tasks, nextCursor } = res.data.data;
      setPage((prev) => {
        const seen = new Set(prev.tasks.map((t) => t._id));
        return {
          ...prev,
          tasks: [...prev.tasks, ...tasks.filter((t) => !seen.has(t._id))],
          nextCursor,
        };
      });
      setError("");
    } catch (err) {
      if (id === requestId.current) setError(getErrorMessage(err, "Aur tasks load nahi hue"));
    } finally {
      if (id === requestId.current) setLoadingMore(false);
    }
  };

  const summaryRequestId = useRef(0);
  const loadSummary = useCallback(async () => {
    const id = ++summaryRequestId.current;
    try {
      const res = await getMyTasksSummary(scope);
      if (id === summaryRequestId.current) setSummary(res.data.data);
    } catch {
      // Counts na aayen to bhi list chalti rahe
    }
  }, [scope]);

  useEffect(() => {
    loadFromStart();
  }, [loadFromStart]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // Real-time: kisi bhi task me badlav ho to list refresh
  // (thoda ruk kar, taaki ek saath 5 events aayen to 5 baar API na chale)
  const refreshTimer = useRef(null);
  useEffect(() => {
    const scheduleRefresh = () => {
      clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => {
        loadFromStart(Math.max(loadedCount.current, PAGE_SIZE));
        loadSummary();
      }, 400);
    };

    const events = [
      "task-created",
      "task-updated",
      "task-deleted",
      "task-submitted",
      "task-reviewed",
      "tasks-reassigned",
    ];

    events.forEach((event) => socket.on(event, scheduleRefresh));

    return () => {
      clearTimeout(refreshTimer.current);
      events.forEach((event) => socket.off(event, scheduleRefresh));
    };
  }, [loadFromStart, loadSummary]);

  const { tasks, nextCursor, total } = page;
  const { counts, projects } = summary;
  const assignees = summary.assignees.map((user) => ({ user }));
  const hasAnyTask = (counts.all ?? total) > 0;

  const switchScope = (next) => {
    if (next === scope) return;
    setScope(next);
    setSummary(EMPTY_SUMMARY);
    setFilters((prev) => ({ ...DEFAULT_TASK_FILTERS, sortBy: prev.sortBy }));
    setSearch("");
  };

  const resetAll = () => {
    setQuickView("all");
    setFilters((prev) => ({ ...DEFAULT_TASK_FILTERS, sortBy: prev.sortBy }));
    setSearch("");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white md:text-4xl">
            My Tasks
          </h1>
          <p className="mt-2 text-slate-500 dark:text-slate-400">
            Saare projects ke tasks ek jagah
          </p>
        </div>

        {/* Tabs */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {[
            { key: "assigned", label: "Assigned to me" },
            { key: "created", label: "Created by me" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => switchScope(tab.key)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                scope === tab.key
                  ? "bg-blue-600 text-white shadow"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <PageSkeleton />
      ) : (
        <>
          {/* Stat cards = quick filters */}
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4 stagger">
            {Object.entries(QUICK_VIEWS).map(([key, view]) => {
              const Icon = view.icon;
              const selected = quickView === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setQuickView(selected ? "all" : key)}
                  className={`rounded-2xl border border-slate-200 bg-white p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900 ${
                    selected ? `ring-2 ${view.ring}` : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      {view.label}
                    </span>
                    <Icon size={18} className={view.color} />
                  </div>
                  <p className={`mt-3 text-3xl font-extrabold ${view.color}`}>
                    <CountUp value={counts[key] ?? 0} />
                  </p>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-slate-900 dark:text-slate-100">
                {quickView === "all" ? "All tasks" : VIEWS[quickView].label}
              </h2>
              {quickView !== "all" && (
                <button
                  onClick={() => setQuickView("all")}
                  className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Show all tasks
                </button>
              )}
            </div>

            {hasAnyTask && (
              <TaskToolbar
                filters={filters}
                onChange={setFilters}
                projects={projects}
                members={assignees}
                showAssignee={scope === "created"}
                totalCount={total}
                visibleCount={tasks.length}
              />
            )}

            {error && (
              <p role="alert" className="mt-4 text-sm text-red-500">
                {error}{" "}
                <button
                  type="button"
                  onClick={() => (tasks.length && nextCursor ? loadMore() : loadFromStart())}
                  className="font-medium underline"
                >
                  Dobara try karo
                </button>
              </p>
            )}

            <div
              aria-busy={refreshing}
              className={`mt-5 space-y-3 transition-opacity ${refreshing ? "opacity-60" : ""}`}
            >
              {!hasAnyTask && !error ? (
                <EmptyState
                  text={
                    scope === "assigned"
                      ? "Abhi tumhe koi task assign nahi hua hai"
                      : "Tumne abhi tak kisi ko task assign nahi kiya"
                  }
                />
              ) : tasks.length === 0 ? (
                <EmptyState
                  text="Is filter me koi task nahi hai"
                  action={
                    (quickView !== "all" || hasActiveFilters(filters)) && (
                      <button
                        onClick={resetAll}
                        className="mt-3 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Clear all filters
                      </button>
                    )
                  }
                />
              ) : (
                tasks.map((task) => (
                  <TaskRow key={task._id} task={task} scope={scope} />
                ))
              )}
            </div>

            {nextCursor && tasks.length > 0 && (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore || refreshing}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {loadingMore && <Loader2 size={16} className="animate-spin" />}
                  {loadingMore ? "Loading..." : `Load more (${Math.max(total - tasks.length, 0)} baaki)`}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function EmptyState({ text, action }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700 animate-fade-in">
      <p className="text-slate-500 dark:text-slate-400">{text}</p>
      {action}
    </div>
  );
}

function TaskRow({ task, scope }) {
  const overdue = isOverdue(task);
  const person = scope === "created" ? task.assignedTo : task.assignedBy;
  const personLabel = scope === "created" ? "Assigned to" : "Assigned by";

  return (
    <Link
      to={`/projects/${task.project?._id}/tasks/${task._id}`}
      className={`block rounded-2xl border border-slate-200 bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-700 dark:bg-slate-800 animate-fade-in-up sm:p-5 ${
        overdue ? "border-l-4 border-l-red-500" : ""
      } ${task.status === "completed" ? "opacity-75" : ""}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
            <FolderOpen size={12} />
            {task.project?.name || "Project"}
          </span>

          <h3
            className={`mt-2 truncate text-lg font-semibold text-slate-900 dark:text-slate-100 ${
              task.status === "completed" ? "line-through decoration-slate-400" : ""
            }`}
          >
            {task.title}
          </h3>

          {task.description && (
            <p className="mt-1 line-clamp-1 text-sm text-slate-500 dark:text-slate-400">
              {task.description}
            </p>
          )}
        </div>

        <span
          className={`shrink-0 self-start rounded-full px-3 py-1 text-xs font-semibold ${
            STATUS_STYLES[task.status] || STATUS_STYLES.todo
          }`}
        >
          {STATUS_LABELS[task.status] || task.status}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span
          className={`flex items-center gap-1.5 font-medium capitalize ${
            PRIORITY_STYLES[task.priority] || ""
          }`}
        >
          <Flag size={14} />
          {task.priority}
        </span>

        <span
          className={`flex items-center gap-1.5 ${
            overdue
              ? "font-semibold text-red-600 dark:text-red-400"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          <Calendar size={14} />
          {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No due date"}
        </span>

        <DueBadge task={task} />
        <BlockedBadge task={task} />

        {person && (
          <span className="ml-auto flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {personLabel}
            <img
              src={person.avatar?.url || "https://placehold.co/40x40"}
              alt=""
              className="h-6 w-6 rounded-full object-cover"
            />
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {person.fullName || person.username}
            </span>
          </span>
        )}
      </div>
    </Link>
  );
}
