import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { deleteProject, updateProject } from "../../services/projectService";

// Admin ke liye: project Edit aur Delete
export default function ProjectSettings({ projectId, project, onUpdated }) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", description: "" });

  const openEdit = () => {
    setForm({ name: project.name, description: project.description });
    setEditing(true);
  };

  const save = async () => {
    try {
      const res = await updateProject(projectId, form);
      onUpdated(res.data.data);
      setEditing(false);
    } catch (error) {
      console.log(error.response?.data || error);
    }
  };

  const remove = async () => {
    if (!window.confirm("Are you sure you want to delete this project?")) return;
    try {
      await deleteProject(projectId);
      navigate("/projects");
    } catch (error) {
      console.log(error.response?.data || error);
    }
  };

  return (
    <>
      <button
        onClick={openEdit}
        className="px-4 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition"
      >
        Edit
      </button>

      <button
        onClick={remove}
        className="px-4 py-2 rounded-xl bg-red-600 text-white hover:bg-red-700 transition"
      >
        Delete
      </button>

      {editing && (
        <div className="fixed inset-0 bg-black/40 dark:bg-black/60 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 w-100 space-y-4 border border-transparent dark:border-slate-700">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Edit Project</h2>

            <input
              type="text"
              placeholder="Project name"
              value={form.name}
              onChange={(e) =>
                setForm({
                  ...form,
                  name: e.target.value,
                })
              }
              className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 w-full p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
            />

            <textarea
              placeholder="Project description"
              value={form.description}
              onChange={(e) =>
                setForm({
                  ...form,
                  description: e.target.value,
                })
              }
              className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 w-full p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
            />

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setEditing(false)}
                className="bg-gray-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200 px-4 py-2 rounded-lg hover:bg-gray-400 dark:hover:bg-slate-600 transition"
              >
                Cancel
              </button>

              <button
                onClick={save}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
