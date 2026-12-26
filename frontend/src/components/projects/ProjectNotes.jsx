import { useState } from "react";
import { createNote, deleteNote, updateNote } from "../../services/noteService";

// Project ke notes: list, naya note, edit aur delete
export default function ProjectNotes({ projectId, notes, isAdmin, onReload }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null); // jo note edit ho raha hai

  const remove = async (noteId) => {
    try {
      await deleteNote(projectId, noteId);
      await onReload();
    } catch (error) {
      console.log(error.response?.data || error);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold text-xl text-slate-900 dark:text-slate-100">Notes</h2>

        <button
          onClick={() => setAdding(true)}
          className="bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded-lg text-sm transition"
        >
          Add Note
        </button>
      </div>

      <div className="space-y-4 mt-5">
        {notes.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">No notes yet.</p>
        ) : (
          notes.map((note) => (
            <div
              key={note._id}
              className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 bg-white dark:bg-slate-800"
            >
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">{note.title}</h3>

              <p className="text-slate-600 dark:text-slate-300 mt-2">{note.content}</p>

              <p className="text-xs text-slate-400 dark:text-slate-500 mt-3">
                By {note.createdBy?.username}
              </p>

              {isAdmin && (
                <div className="flex gap-3 mt-3">
                  <button
                    onClick={() => setEditing(note)}
                    className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 text-sm cursor-pointer"
                  >
                    Edit
                  </button>

                  <button
                    onClick={() => remove(note._id)}
                    className="text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 text-sm cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
      {adding && (
        <AddNoteDialog projectId={projectId} onClose={() => setAdding(false)} onSaved={onReload} />
      )}

      {editing && (
        <EditNoteDialog
          projectId={projectId}
          note={editing}
          onClose={() => setEditing(null)}
          onSaved={onReload}
        />
      )}
    </div>
  );
}

function AddNoteDialog({ projectId, onClose, onSaved }) {
  const [form, setForm] = useState({ title: "", content: "" });

  const save = async () => {
    try {
      await createNote(projectId, form);
      await onSaved();
      onClose();
    } catch (error) {
      console.log(error.response?.data || error);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 dark:bg-black/60 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-slate-900 border border-transparent dark:border-slate-700 p-6 rounded-xl w-100 shadow-xl">
        <h2 className="text-xl font-bold mb-4 text-slate-900 dark:text-slate-100">Create Note</h2>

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
          placeholder="Content"
          className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 w-full p-3 rounded-lg mb-4 outline-none focus:ring-2 focus:ring-blue-500"
          rows="5"
          value={form.content}
          onChange={(e) =>
            setForm({
              ...form,
              content: e.target.value,
            })
          }
        />

        <div className="flex gap-3">
          <button
            onClick={save}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition"
          >
            Create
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
  );
}

function EditNoteDialog({ projectId, note, onClose, onSaved }) {
  const [form, setForm] = useState({ title: note.title, content: note.content });

  const save = async () => {
    try {
      await updateNote(projectId, note._id, form);
      await onSaved();
      onClose();
    } catch (error) {
      console.log(error.response?.data || error);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-xl w-100">
        <h2 className="text-xl font-bold mb-4">Edit Note</h2>

        <input
          className="border w-full p-3 rounded-lg mb-3"
          value={form.title}
          onChange={(e) =>
            setForm({
              ...form,
              title: e.target.value,
            })
          }
        />

        <textarea
          className="border w-full p-3 rounded-lg mb-4"
          rows="5"
          value={form.content}
          onChange={(e) =>
            setForm({
              ...form,
              content: e.target.value,
            })
          }
        />

        <div className="flex gap-3">
          <button onClick={save} className="bg-blue-600 text-white px-4 py-2 rounded-lg">
            Save
          </button>

          <button onClick={onClose} className="bg-gray-300 px-4 py-2 rounded-lg">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
