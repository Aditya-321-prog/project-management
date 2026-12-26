import { useState } from "react";
import { Link2, X } from "lucide-react";
import DependencyFields from "../tasks/DependencyFields";
import { createTask } from "../../services/taskService";
import { EMPTY_DEPENDENCIES, blockerFormError } from "../../lib/taskUtils";

const EMPTY_FORM = { title: "", description: "", assignedTo: "", priority: "medium", dueDate: "" };
const EMPTY_LINK = { title: "", url: "" };

// open=false par bhi mounted rehta hai, isliye Cancel ke baad adhoora form bacha rehta hai
export default function CreateTaskDialog({ open, projectId, tasks, members, onClose, onCreated }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [files, setFiles] = useState([]);
  const [links, setLinks] = useState([]);
  const [linkInput, setLinkInput] = useState(EMPTY_LINK);
  const [deps, setDeps] = useState(EMPTY_DEPENDENCIES);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const addLink = () => {
    const url = linkInput.url.trim();
    if (!url) return;
    setLinks((prev) => [...prev, { title: linkInput.title.trim(), url }]);
    setLinkInput(EMPTY_LINK);
  };

  const removeLink = (index) => setLinks((prev) => prev.filter((_, i) => i !== index));

  const reset = () => {
    setForm(EMPTY_FORM);
    setFiles([]);
    setLinks([]);
    setLinkInput(EMPTY_LINK);
    setDeps(EMPTY_DEPENDENCIES);
  };

  const buildFormData = () => {
    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(key, value));
    files.forEach((file) => data.append("attachments", file));

    // Box me type kiya link "Add" dabaye bina bhi chala jaye
    const allLinks = [...links];
    if (linkInput.url.trim()) {
      allLinks.push({ title: linkInput.title.trim(), url: linkInput.url.trim() });
    }
    data.append("links", JSON.stringify(allLinks));

    data.append("dependencies", JSON.stringify(deps.dependencies));
    data.append("blocking", JSON.stringify(deps.blocking));
    data.append("blockerReason", deps.isBlocked ? deps.blockerReason.trim() : "");
    return data;
  };

  const create = async () => {
    const problem = form.title.trim() ? blockerFormError(deps) : "Title is required";
    setError(problem);
    if (problem) return;

    setSaving(true);
    try {
      await createTask(projectId, buildFormData());
      reset();
      onClose();
      await onCreated();
    } catch (err) {
      // Jaise circular dependency: form khula rahe aur wajah dikhe
      setError(err.response?.data?.message || "Task create nahi hua");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/40 dark:bg-black/60 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-slate-900 border border-transparent dark:border-slate-700 rounded-2xl p-6 w-100 max-h-[90vh] overflow-y-auto space-y-4 shadow-xl">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Create Task</h2>

        <input
          type="text"
          placeholder="Task title"
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 w-full p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
          value={form.title}
          onChange={(e) =>
            setForm({
              ...form,
              title: e.target.value,
            })
          }
        />

        <textarea
          placeholder="Description"
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 w-full p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
          value={form.description}
          onChange={(e) =>
            setForm({
              ...form,
              description: e.target.value,
            })
          }
        />

        <select
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-full p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
          value={form.assignedTo}
          onChange={(e) =>
            setForm({
              ...form,
              assignedTo: e.target.value,
            })
          }
        >
          <option value="">Assign member</option>

          {members.map((member) => (
            <option key={member.user._id} value={member.user._id}>
              {member.user.username}
            </option>
          ))}
        </select>

        <select
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-full p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
          value={form.priority}
          onChange={(e) =>
            setForm({
              ...form,
              priority: e.target.value,
            })
          }
        >
          <option value="low">Low Priority</option>

          <option value="medium">Medium Priority</option>

          <option value="high">High Priority</option>
        </select>

        <input
          type="date"
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-full p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
          value={form.dueDate}
          onChange={(e) =>
            setForm({
              ...form,
              dueDate: e.target.value,
            })
          }
        />

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">
              Attach Files
            </label>

            <label
              htmlFor="taskFiles"
              className="flex items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-lg p-5 cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800 transition"
            >
              <div className="text-center">
                <p className="font-medium text-slate-700 dark:text-slate-200">
                  Click to choose files
                </p>

                <p className="text-sm text-slate-500 dark:text-slate-400">
                  PDF, ZIP, Images, Docs...
                </p>
              </div>
            </label>

            <input
              id="taskFiles"
              type="file"
              multiple
              className="hidden"
              onChange={(e) => setFiles(Array.from(e.target.files))}
            />

            {files.length > 0 && (
              <div className="mt-4 space-y-2">
                {files.map((file, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between bg-gray-100 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg px-3 py-2"
                  >
                    <span className="text-sm truncate text-slate-700 dark:text-slate-200">
                      📄 {file.name}
                    </span>

                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {(file.size / 1024).toFixed(1)} KB
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ===== Attach Links ===== */}
          <div>
            <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">
              Attach Links
            </label>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Title (optional)"
                value={linkInput.title}
                onChange={(e) => setLinkInput({ ...linkInput, title: e.target.value })}
                className="sm:w-1/3 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg px-3 py-2"
              />

              <input
                type="url"
                placeholder="https://..."
                value={linkInput.url}
                onChange={(e) => setLinkInput({ ...linkInput, url: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLink();
                  }
                }}
                className="flex-1 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg px-3 py-2"
              />

              <button
                type="button"
                onClick={addLink}
                className="bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white px-4 py-2 rounded-lg transition"
              >
                Add
              </button>
            </div>

            {links.length > 0 && (
              <div className="mt-3 space-y-2">
                {links.map((link, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between bg-gray-100 dark:bg-slate-800 rounded-lg px-3 py-2"
                  >
                    <span className="flex items-center gap-2 text-sm truncate text-slate-700 dark:text-slate-200">
                      <Link2 size={14} />
                      {link.title || link.url}
                    </span>

                    <button
                      type="button"
                      onClick={() => removeLink(index)}
                      className="text-slate-500 hover:text-red-500"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DependencyFields tasks={tasks} value={deps} onChange={setDeps} />

          {error && (
            <p role="alert" className="text-sm text-red-500">
              {error}
            </p>
          )}

          <div className="flex gap-3">
            <button
              onClick={create}
              disabled={saving}
              className="disabled:opacity-60 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition"
            >
              {saving ? "Creating..." : "Create"}
            </button>

            <button
              onClick={onClose}
              className="bg-gray-200 hover:bg-gray-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 px-4 py-2 rounded-lg transition"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
