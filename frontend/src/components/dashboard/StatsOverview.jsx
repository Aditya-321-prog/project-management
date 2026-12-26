import { Link } from "react-router-dom";
import { ArcElement, Chart as ChartJS, Legend, Tooltip } from "chart.js";
import { Doughnut } from "react-chartjs-2";
import CountUp from "../common/CountUp";
import { useThemeStore } from "../../store/themeStore";

ChartJS.register(ArcElement, Tooltip, Legend);

const card =
  "rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900";
const heading = "text-xl font-semibold text-slate-900 dark:text-white";

const STATUS_STYLES = {
  completed: "bg-green-100 text-green-700",
  in_progress: "bg-yellow-100 text-yellow-700",
};

const statusLabel = (status) =>
  status.replace("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

// Purane dashboard ke numbers, recent lists aur chart
export default function StatsOverview({ stats }) {
  const dark = useThemeStore((state) => state.dark);

  const numbers = [
    { label: "Projects", value: stats.projects, color: "text-slate-900 dark:text-white" },
    { label: "Tasks", value: stats.tasks, color: "text-slate-900 dark:text-white" },
    { label: "Completed", value: stats.completedTasks, color: "text-green-600" },
    { label: "Pending", value: stats.pendingTasks, color: "text-yellow-500" },
    { label: "Teammates", value: stats.members, color: "text-blue-600" },
  ];

  const noTasks = stats.completedTasks + stats.pendingTasks === 0;
  const chartData = {
    labels: ["Completed", "Pending"],
    datasets: [
      {
        data: noTasks ? [1, 1] : [stats.completedTasks, stats.pendingTasks],
        backgroundColor: ["#22c55e", "#f59e0b"],
        borderWidth: 0,
      },
    ],
  };
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "bottom", labels: { color: dark ? "#cbd5e1" : "#475569" } },
    },
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Overview</h2>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {numbers.map(({ label, value, color }) => (
          <div key={label} className={card}>
            <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
            <p className={`mt-3 text-3xl font-extrabold ${color}`}>
              <CountUp value={value} />
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className={card}>
          <h3 className={`mb-4 ${heading}`}>Recent Projects</h3>
          {stats.recentProjects.length === 0 && (
            <p className="text-slate-500 dark:text-slate-400">No projects yet.</p>
          )}
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {stats.recentProjects.map((project) => (
              <Link
                key={project._id}
                to={`/projects/${project._id}`}
                className="flex items-center justify-between gap-4 rounded-lg px-2 py-4 transition hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                  {project.name}
                </span>
                <span className="w-1/2 shrink-0 truncate text-right text-sm text-slate-500 dark:text-slate-400">
                  {project.description || "No description"}
                </span>
              </Link>
            ))}
          </div>
        </div>

        <div className={card}>
          <div className="mb-4 flex items-center justify-between">
            <h3 className={heading}>Recent Tasks</h3>
            <Link
              to="/my-tasks"
              className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              View all
            </Link>
          </div>
          {stats.recentTasks.length === 0 && (
            <p className="text-slate-500 dark:text-slate-400">No tasks yet.</p>
          )}
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {stats.recentTasks.map((task) => (
              <Link
                key={task._id}
                to={`/projects/${task.project?._id}/tasks/${task._id}`}
                className="flex items-center justify-between gap-4 rounded-lg px-2 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-900 dark:text-slate-100">
                    {task.title}
                  </span>
                  <span className="block truncate text-sm text-slate-500 dark:text-slate-400">
                    {task.project?.name || "Unknown Project"}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                    STATUS_STYLES[task.status] || "bg-gray-100 text-gray-700"
                  }`}
                >
                  {statusLabel(task.status)}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className={card}>
        <h3 className={`mb-6 ${heading}`}>Task Progress</h3>
        <div className="h-72">
          <Doughnut data={chartData} options={chartOptions} />
        </div>
      </div>
    </div>
  );
}
