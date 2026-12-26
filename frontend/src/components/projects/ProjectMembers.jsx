import { useState } from "react";
import { toast } from "react-hot-toast";
import { addProjectMember, updateMemberRole } from "../../services/projectService";
import RemoveMemberModal from "./RemoveMemberModal";

/**
 * Members ki list, role badalna, naya member jodna, member hatana.
 * onReload(): members dobara laao. onRemoved(): members aur tasks dono (tasks reassign hue)
 */
export default function ProjectMembers({
  projectId,
  projectName,
  members,
  isAdmin,
  currentUser,
  onReload,
  onRemoved,
}) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);

  const changeRole = async (userId, newRole) => {
    try {
      await updateMemberRole(projectId, userId, { newRole });
      await onReload();
    } catch (error) {
      console.log(error.response?.data || error);
    }
  };

  return (
    <>
      <div className="grid md:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold text-slate-900 dark:text-white">Members</h2>

            {isAdmin && (
              <button
                onClick={() => setAdding(true)}
                className="text-sm bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded-lg transition"
              >
                Add Member
              </button>
            )}
          </div>

          <div className="space-y-3 mt-4">
            {members.map((member) => (
              <div
                key={member.user._id}
                className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between bg-white dark:bg-slate-800"
              >
                {/* Member Info */}

                <div className="min-w-0">
                  <p className="font-medium truncate text-slate-900 dark:text-white">
                    {member.user.username}
                  </p>

                  <p className="text-sm text-gray-500 dark:text-slate-400 truncate">
                    {member.user.email}
                  </p>
                </div>

                {/* Actions */}

                <div className="flex items-center gap-2 flex-wrap">
                  {isAdmin ? (
                    <select
                      value={member.role}
                      onChange={(e) => changeRole(member.user._id, e.target.value)}
                      className="border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                    </select>
                  ) : (
                    <span className="px-3 py-1 rounded-full text-sm bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                      {member.role}
                    </span>
                  )}

                  {isAdmin && member.user._id !== currentUser?._id && (
                    <button
                      onClick={() => setRemoving(member)}
                      className="text-sm bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-lg transition whitespace-nowrap"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <AddMemberDialog
        open={adding}
        projectId={projectId}
        onClose={() => setAdding(false)}
        onAdded={onReload}
      />

      {removing && (
        <RemoveMemberModal
          projectId={projectId}
          projectName={projectName}
          member={removing}
          members={members}
          onClose={() => setRemoving(null)}
          onRemoved={onRemoved}
        />
      )}
    </>
  );
}

// open=false par bhi mounted rehta hai, isliye Cancel ke baad likha hua email bacha rehta hai
function AddMemberDialog({ open, projectId, onClose, onAdded }) {
  const [form, setForm] = useState({ email: "", role: "member" });

  const add = async () => {
    try {
      await addProjectMember(projectId, form);
      // Sirf success par band hota hai (galat email par khula rehta hai)
      onClose();
      toast.success("Member added");
      setForm({ email: "", role: "member" });
      await onAdded();
    } catch (error) {
      console.log(error);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/40 dark:bg-black/60 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-slate-900 border border-transparent dark:border-slate-700 p-6 rounded-2xl w-96">
        <h2 className="text-xl font-bold mb-4 text-slate-900 dark:text-white">Add Member</h2>

        <input
          type="email"
          placeholder="User email"
          className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 w-full p-3 rounded-lg mb-3 outline-none focus:ring-2 focus:ring-blue-500"
          value={form.email}
          onChange={(e) =>
            setForm({
              ...form,
              email: e.target.value,
            })
          }
        />

        <select
          className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white w-full p-3 rounded-lg mb-4 outline-none focus:ring-2 focus:ring-blue-500"
          value={form.role}
          onChange={(e) =>
            setForm({
              ...form,
              role: e.target.value,
            })
          }
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </select>

        <div className="flex gap-3">
          <button
            onClick={add}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
          >
            Add
          </button>

          <button
            onClick={onClose}
            className="bg-gray-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200 px-4 py-2 rounded-lg hover:bg-gray-400 dark:hover:bg-slate-600 transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
