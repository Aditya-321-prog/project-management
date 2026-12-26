import { BarChart3 } from "lucide-react";
import { Link } from "react-router-dom";

// Project ka naam, description aur Analytics. children = admin ke buttons (ProjectSettings)
export default function ProjectHeader({ project, projectId, children }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{project.name}</h1>

          <p className="text-gray-500 dark:text-slate-400 mt-3">{project.description}</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            to={`/projects/${projectId}/analytics`}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition"
          >
            <BarChart3 size={16} />
            Analytics
          </Link>

          {children}
        </div>
      </div>
    </div>
  );
}
