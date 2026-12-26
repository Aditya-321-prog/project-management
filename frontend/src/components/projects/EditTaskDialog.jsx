import { useState } from "react";
import { Link2, Paperclip, X } from "lucide-react";
import DependencyFields from "../tasks/DependencyFields";
import { updateTask } from "../../services/taskService";
import {
  STATUS_OPTIONS,
  blockerFormError,
  dependencyFormOf,
  getAllowedStatuses,
} from "../../lib/taskUtils";

const EMPTY_LINK = { title: "", url: "" };

const sameList = (a, b) => a.length === b.length && a.every((id) => b.includes(id));

/**
 * Task edit karna (sirf admin). Parent ise tabhi mount karta hai jab task chuna ho,
 * isliye har baar form taaza khulta hai. task = kholte waqt wala task.
 */
export default function EditTaskDialog({
  projectId,
  task,
  tasks,
  members,
  currentUser,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState({
    title: task.title,
    description: task.description || "",
    assignedTo: task.assignedTo?._id || "",
    status: task.status,
    priority: task.priority,
    dueDate: task.dueDate ? task.dueDate.substring(0, 10) : "",
  });

  // Files: purani (server par), hatane wali, aur nayi
  const existingFiles = task.attachments || [];
  const [removedIds, setRemovedIds] = useState([]);
  const [newFiles, setNewFiles] = useState([]);

  const [links, setLinks] = useState(() =>
    (task.links || []).map((l) => ({ _id: l._id, title: l.title, url: l.url })),
  );
  const [linkInput, setLinkInput] = useState(EMPTY_LINK);

  // Kholte waqt ki dependencies yaad rakhte hain: sirf jo badla wahi bhejna hai
  const [initialDeps] = useState(() => dependencyFormOf(task, tasks));
  const [deps, setDeps] = useState(initialDeps);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Sirf wahi status jo allowed hain (Kanban wale hi rules)
  const allowed = getAllowedStatuses(task, { isAdmin: true, userId: currentUser?._id });
  const statusOptions = STATUS_OPTIONS.filter(
    (s) => s.value === task.status || allowed.includes(s.value),
  );

  const toggleRemoved = (id) =>
    setRemovedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const addLink = () => {
    const url = linkInput.url.trim();
    if (!url) return;
    setLinks((prev) => [...prev, { title: linkInput.title.trim(), url }]);
    setLinkInput(EMPTY_LINK);
  };

  const removeLink = (index) => setLinks((prev) => prev.filter((_, i) => i !== index));

  const buildFormData = () => {
    const data = new FormData();
    const { status, ...fields } = form;
    Object.entries(fields).forEach(([key, value]) => data.append(key, value));

    // Status tabhi bhejo jab badla ho (edit karte waqt member submit kar de
    // to purana status bhejne se error aata)
    if (status !== task.status) data.append("status", status);

    // Box me likha link "Add" dabaye bina bhi save ho jaye
    const allLinks = [...links];
    if (linkInput.url.trim()) {
      allLinks.push({ title: linkInput.title.trim(), url: linkInput.url.trim() });
    }
    data.append("links", JSON.stringify(allLinks));
    data.append("removedAttachments", JSON.stringify(removedIds));

    // Sirf badli hui cheez bhejo: beech me kisi aur ne kuch joda ho to wo na mite
    for (const key of ["dependencies", "blocking"]) {
      if (!sameList(deps[key], initialDeps[key])) data.append(key, JSON.stringify(deps[key]));
    }
    const reason = deps.isBlocked ? deps.blockerReason.trim() : "";
    if (reason !== initialDeps.blockerReason) data.append("blockerReason", reason);

    newFiles.forEach((file) => data.append("attachments", file));
    return data;
  };

  const save = async () => {
    const problem = form.title.trim() ? blockerFormError(deps) : "Title is required";
    setError(problem);
    if (problem) return;

    setSaving(true);
    try {
      await updateTask(projectId, task._id, buildFormData());
      await onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || "Task update failed");
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 dark:bg-black/60 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-slate-900 border border-transparent dark:border-slate-700 rounded-2xl p-6 w-125 max-h-[90vh] overflow-y-auto shadow-xl">
        <h2 className="text-2xl font-bold mb-5 text-slate-900 dark:text-slate-100">Edit Task</h2>

        <input
          type="text"
          placeholder="Title"
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 w-full p-3 rounded-lg mb-3 outline-none focus:ring-2 focus:ring-blue-500"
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
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 w-full p-3 rounded-lg mb-3 outline-none focus:ring-2 focus:ring-blue-500"
          rows={4}
          value={form.description}
          onChange={(e) =>
            setForm({
              ...form,
              description: e.target.value,
            })
          }
        />

        <select
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-full p-3 rounded-lg mb-3 outline-none focus:ring-2 focus:ring-blue-500"
          value={form.assignedTo}
          onChange={(e) =>
            setForm({
              ...form,
              assignedTo: e.target.value,
            })
          }
        >
          <option value="">Unassigned</option>

          {/* Project chhod chuka member: completed task uske naam par hi rehta hai */}
          {task.assignedTo?._id && !members.some((m) => m.user._id === task.assignedTo._id) && (
            <option value={task.assignedTo._id}>{task.assignedTo.username} (removed)</option>
          )}

          {members.map((member) => (
            <option key={member.user._id} value={member.user._id}>
              {member.user.username}
            </option>
          ))}
        </select>

        <select
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-full p-3 rounded-lg mb-3 outline-none focus:ring-2 focus:ring-blue-500"
          value={form.priority}
          onChange={(e) =>
            setForm({
              ...form,
              priority: e.target.value,
            })
          }
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>

        <select
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-full p-3 rounded-lg mb-1 outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
          disabled={statusOptions.length <= 1}
          value={form.status}
          onChange={(e) =>
            setForm({
              ...form,
              status: e.target.value,
            })
          }
        >
          {statusOptions.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          {task.status === "completed"
            ? "Completed task ko kholne ke liye Reopen use karo."
            : task.hasPendingSubmission
              ? "Submission review me hai. Pehle use approve karo ya changes maango."
              : task.isBlocked
                ? "Task blocked hai. Pehle rukawat hatao, phir status badlega."
                : "In Review apne aap hota hai jab member kaam submit karta hai."}
        </p>

        <input
          type="date"
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-full p-3 rounded-lg mb-5 outline-none focus:ring-2 focus:ring-blue-500"
          value={form.dueDate}
          onChange={(e) =>
            setForm({
              ...form,
              dueDate: e.target.value,
            })
          }
        />

        {/* ===== Edit: Attachments ===== */}
        <div className="mb-5">
          <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">
            Attachments
          </label>

          {existingFiles.length > 0 && (
            <div className="space-y-2 mb-3">
              {existingFiles.map((file) => {
                const removed = removedIds.includes(file._id);
                return (
                  <div
                    key={file._id}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 border ${
                      removed
                        ? "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40"
                        : "border-slate-200 bg-gray-100 dark:border-slate-700 dark:bg-slate-800"
                    }`}
                  >
                    <span
                      className={`text-sm truncate ${
                        removed ? "line-through text-red-500" : "text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      📄 {file.filename}
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleRemoved(file._id)}
                      className={`text-xs font-medium ml-2 shrink-0 ${
                        removed ? "text-blue-600 hover:underline" : "text-red-500 hover:underline"
                      }`}
                    >
                      {removed ? "Undo" : "Remove"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <label
            htmlFor="editTaskFiles"
            className="flex items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-lg p-4 cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800 transition text-sm text-slate-600 dark:text-slate-300"
          >
            <Paperclip size={16} className="mr-2" />
            Add more files
          </label>

          <input
            id="editTaskFiles"
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const picked = Array.from(e.target.files);
              setNewFiles((prev) => [...prev, ...picked]);
              e.target.value = "";
            }}
          />

          {newFiles.length > 0 && (
            <div className="mt-3 space-y-2">
              {newFiles.map((file, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-900 rounded-lg px-3 py-2"
                >
                  <span className="text-sm truncate text-slate-700 dark:text-slate-200">
                    ➕ {file.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setNewFiles((prev) => prev.filter((_, i) => i !== index))}
                    className="text-slate-500 hover:text-red-500 ml-2"
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ===== Edit: Links ===== */}
        <div className="mb-5">
          <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">
            Links
          </label>

          {links.length > 0 && (
            <div className="space-y-2 mb-3">
              {links.map((link, index) => (
                <div
                  key={link._id || `new-${index}`}
                  className="flex items-center justify-between bg-gray-100 dark:bg-slate-800 rounded-lg px-3 py-2"
                >
                  <a
                    href={link.url.startsWith("http") ? link.url : `https://${link.url}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-sm truncate text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <Link2 size={14} className="shrink-0" />
                    {link.title || link.url}
                  </a>
                  <button
                    type="button"
                    onClick={() => removeLink(index)}
                    className="text-slate-500 hover:text-red-500 ml-2"
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Title (optional)"
              value={linkInput.title}
              onChange={(e) => setLinkInput({ ...linkInput, title: e.target.value })}
              className="sm:w-1/3 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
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
              className="flex-1 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
            />
            <button
              type="button"
              onClick={addLink}
              className="bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white px-4 py-2 rounded-lg transition"
            >
              Add
            </button>
          </div>
        </div>

        <div className="mb-5">
          <DependencyFields tasks={tasks} taskId={task._id} value={deps} onChange={setDeps} />
        </div>

        {error && <p className="mb-4 text-sm text-red-500">{error}</p>}

        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            className="bg-gray-200 hover:bg-gray-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 px-4 py-2 rounded-lg transition"
          >
            Cancel
          </button>

          <button
            onClick={save}
            disabled={saving}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg transition"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
