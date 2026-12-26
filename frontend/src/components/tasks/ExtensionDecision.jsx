import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { getErrorMessage } from "../../lib/config";

/**
 * Admin: deadline extension approve / reject karo (task page + Review Inbox).
 * onDecide(status, note) => Promise
 */
export default function ExtensionDecision({ onDecide }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");

  const decide = async (status) => {
    setSaving(status);
    setError("");
    try {
      await onDecide(status, note.trim());
    } catch (err) {
      setError(getErrorMessage(err, "Faisla save nahi hua"));
    } finally {
      setSaving("");
    }
  };

  const icon = (status, Icon) =>
    saving === status ? <Loader2 size={15} className="animate-spin" /> : <Icon size={15} />;

  return (
    <div className="mt-3 space-y-2">
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        aria-label="Note for the member"
        placeholder="Member ke liye note (optional)"
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
      />
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => decide("rejected")}
          disabled={Boolean(saving)}
          className="flex items-center gap-1.5 rounded-xl border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
        >
          {icon("rejected", X)}
          Reject
        </button>
        <button
          type="button"
          onClick={() => decide("approved")}
          disabled={Boolean(saving)}
          className="flex items-center gap-1.5 rounded-xl bg-green-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
        >
          {icon("approved", Check)}
          Approve
        </button>
      </div>
    </div>
  );
}
