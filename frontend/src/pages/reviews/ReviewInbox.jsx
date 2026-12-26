import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { toast } from "react-hot-toast";

import { getExtensionInbox, getReviewInbox } from "../../services/reviewService";
import { decideExtension } from "../../services/taskService";
import { getErrorMessage } from "../../lib/config";
import useTaskEvents from "../../hooks/useTaskEvents";
import { PageSkeleton } from "../../components/common/Skeleton";
import ExtensionRequests from "../../components/reviews/ExtensionRequests";
import ReviewTable from "../../components/reviews/ReviewTable";
import ReviewWorkspace from "../../components/reviews/ReviewWorkspace";

const EMPTY = { items: [], total: 0, projects: [], members: [] };

/**
 * /reviews                      -> list
 * /reviews/:projectId/:taskId   -> ek submission ka review
 * Filters URL me rehte hain (?project=&member=), isliye review kholne aur
 * wapas aane par bhi lage rehte hain, aur "Next" bhi usi filter me chalta hai.
 */
export default function ReviewInbox() {
  const navigate = useNavigate();
  const { projectId, taskId } = useParams();
  const [params, setParams] = useSearchParams();
  const project = params.get("project") || "all";
  const member = params.get("member") || "all";
  const tab = params.get("tab") === "extensions" ? "extensions" : "reviews";

  const [inbox, setInbox] = useState(EMPTY);
  const [extensions, setExtensions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filter jaldi badle to purani request ka jawab ignore karo
  const requestId = useRef(0);
  const load = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const [reviews, requests] = await Promise.all([
        getReviewInbox({ project, member }),
        getExtensionInbox(),
      ]);
      if (id !== requestId.current) return;
      setInbox(reviews.data.data);
      setExtensions(requests.data.data);
      setError("");
    } catch (err) {
      if (id === requestId.current) setError(getErrorMessage(err, "Reviews load nahi hue"));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [project, member]);

  useEffect(() => {
    load();
  }, [load]);
  useTaskEvents(load);

  const setParam = (key, value) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value && value !== "all") next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const search = params.toString() ? `?${params}` : "";
  const listUrl = `/reviews${search}`;
  const linkTo = (item) => (item ? `/reviews/${item.project?._id}/${item._id}${search}` : null);

  if (loading) return <PageSkeleton />;

  // ---------- Ek review khula hai ----------
  if (taskId) {
    const { items, total } = inbox;
    const index = items.findIndex((i) => i._id === taskId);
    // List ke end par ho to shuru me jo chhode the un par wapas
    const next = items[index + 1] || items.find((i) => i._id !== taskId);

    const handleReviewed = (status) => {
      toast.success(status === "approved" ? "Approved" : "Changes requested");
      setInbox((prev) => {
        const left = prev.items.filter((i) => i._id !== taskId);
        return { ...prev, items: left, total: prev.total - (prev.items.length - left.length) };
      });
      // replace: "Back" dabane par review ho chuka task dobara na khule
      navigate(linkTo(next) || listUrl, { replace: true });
      window.scrollTo({ top: 0 });
    };

    return (
      <ReviewWorkspace
        key={taskId}
        projectId={projectId}
        taskId={taskId}
        position={index + 1}
        total={total}
        backTo={listUrl}
        previousTo={index > 0 ? linkTo(items[index - 1]) : null}
        nextTo={linkTo(next)}
        onReviewed={handleReviewed}
      />
    );
  }

  // ---------- List ----------
  const tabs = [
    { id: "reviews", label: "Submissions", count: inbox.projects.reduce((n, p) => n + p.count, 0) },
    { id: "extensions", label: "Deadline requests", count: extensions.length },
  ];
  const filtered = project !== "all" || member !== "all";

  const handleDecide = async (item, status, note) => {
    await decideExtension(item.project._id, item._id, item.request._id, { status, note });
    toast.success(status === "approved" ? "Deadline extended" : "Extension rejected");
    setExtensions((prev) => prev.filter((e) => e.request._id !== item.request._id));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Review Inbox</h1>
        <p className="mt-1 text-slate-500 dark:text-slate-400">
          Tumhare saare projects ka kaam jo tumhare faisle ka intezaar kar raha hai. Sabse purana
          pehle.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}{" "}
          <button type="button" onClick={load} className="font-semibold underline">
            Dobara try karo
          </button>
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setParam("tab", t.id === "extensions" ? t.id : "")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === t.id
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {tab === "reviews" && (
          <div className="flex flex-wrap gap-2">
            <Filter
              label="Project"
              all="All projects"
              value={project}
              options={inbox.projects}
              onChange={(v) => setParam("project", v)}
            />
            <Filter
              label="Member"
              all="All members"
              value={member}
              options={inbox.members}
              onChange={(v) => setParam("member", v)}
            />
          </div>
        )}
      </div>

      {tab === "reviews" &&
        (inbox.items.length ? (
          <>
            <ReviewTable items={inbox.items} linkTo={linkTo} />
            {inbox.total > inbox.items.length && (
              <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                Sabse purane {inbox.items.length} dikh rahe hain (kul {inbox.total}). Ye nipatne par
                agle aa jaayenge.
              </p>
            )}
          </>
        ) : (
          <Empty
            text={
              filtered ? "Is filter me koi pending review nahi hai." : "Koi review baaki nahi hai."
            }
          />
        ))}

      {tab === "extensions" &&
        (extensions.length ? (
          <ExtensionRequests items={extensions} onDecide={handleDecide} />
        ) : (
          <Empty text="Koi deadline request baaki nahi hai." />
        ))}
    </div>
  );
}

function Filter({ label, all, value, options, onChange }) {
  // Chuna hua project / member khaali ho gaya to bhi dropdown sahi dikhe
  const missing = value !== "all" && !options.some((o) => o._id === value);
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="max-w-56 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      <option value="all">{all}</option>
      {missing && <option value={value}>{label} (0)</option>}
      {options.map((o) => (
        <option key={o._id} value={o._id}>
          {o.name} ({o.count})
        </option>
      ))}
    </select>
  );
}

function Empty({ text }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 p-12 text-center dark:border-slate-700">
      <CheckCircle2 size={32} className="text-green-500" />
      <p className="font-medium text-slate-600 dark:text-slate-300">{text}</p>
    </div>
  );
}
