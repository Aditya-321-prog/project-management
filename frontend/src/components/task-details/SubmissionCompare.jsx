import { useEffect, useMemo, useRef, useState } from "react";
import { formatDistanceStrict } from "date-fns";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  MessageSquareQuote,
  StickyNote,
} from "lucide-react";

import Avatar from "./Avatar";
import { fileVisual, formatBytes } from "./fileUtils";
import { STATUS_UI, chronological, exact, when } from "./submissionUtils";

// Diff status ka look
const DIFF_UI = {
  added: { label: "Added", cls: "bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400" },
  removed: { label: "Removed", cls: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400" },
  modified: { label: "Modified", cls: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400" },
  renamed: { label: "Renamed", cls: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400" },
  edited: { label: "Title changed", cls: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400" },
  unchanged: { label: "Same", cls: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" },
};

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Admin: kisi bhi do attempts ko compare karo.
 * Diff backend banata hai (GET .../submissions/compare) - yahan sirf dikhana hai.
 */
export default function SubmissionCompare({ submissions, onCompare }) {
  const ordered = useMemo(() => chronological(submissions), [submissions]);
  const attemptOf = (id) => ordered.findIndex((s) => s._id === id) + 1; // 0 = nahi mila

  // Default: latest vs usse pichla
  const [pair, setPair] = useState(() => ({
    from: ordered.at(-2)?._id,
    to: ordered.at(-1)?._id,
  }));
  const fromId = attemptOf(pair.from) ? pair.from : ordered.at(-2)?._id;
  const toId = attemptOf(pair.to) ? pair.to : ordered.at(-1)?._id;

  const [result, setResult] = useState({ loading: true, data: null, error: "" });
  const [onlyChanges, setOnlyChanges] = useState(false);

  // Review / naya submit hone par status badalta hai -> dobara laao
  const version = ordered.map((s) => `${s._id}:${s.status}`).join(",");

  // Jaldi-jaldi dropdown badlo to purani request ka jawab baad me aa sakta hai.
  // Har request ko number do - sirf sabse nayi wali ka result dikhao.
  const latestRequest = useRef(0);

  useEffect(() => {
    if (!fromId || !toId || fromId === toId) return;
    const requestId = ++latestRequest.current;
    setResult((prev) => ({ ...prev, loading: true, error: "" }));

    onCompare(fromId, toId)
      .then((data) => {
        if (requestId === latestRequest.current) setResult({ loading: false, data, error: "" });
      })
      .catch((err) => {
        if (requestId !== latestRequest.current) return;
        setResult({
          loading: false,
          data: null,
          error: err?.response?.data?.message || "Compare nahi ho paaya - dobara try karo",
        });
      });
  }, [fromId, toId, onCompare, version]);

  // Hamesha purana -> naya (ulta choose kiya to swap)
  const choose = (which, id) => {
    const next = { from: fromId, to: toId, [which]: id };
    if (attemptOf(next.from) > attemptOf(next.to)) {
      [next.from, next.to] = [next.to, next.from];
    }
    setPair(next);
  };

  const presets = [
    { label: "Latest vs previous", from: ordered.at(-2)?._id, to: ordered.at(-1)?._id },
    ...(ordered.length > 2
      ? [{ label: "First vs latest", from: ordered[0]._id, to: ordered.at(-1)._id }]
      : []),
  ];

  const { data, loading, error } = result;

  return (
    <div className="mt-5 space-y-5 animate-fade-in">
      {/* ---------- Kaunse do attempts ---------- */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
          <AttemptSelect
            label="Older attempt"
            value={fromId}
            disabledId={toId}
            ordered={ordered}
            onChange={(id) => choose("from", id)}
          />
          <ArrowRight size={18} className="mx-auto hidden text-slate-400 sm:mb-2.5 sm:block" />
          <AttemptSelect
            label="Newer attempt"
            value={toId}
            disabledId={fromId}
            ordered={ordered}
            onChange={(id) => choose("to", id)}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {presets.map((p) => {
            const active = p.from === fromId && p.to === toId;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => setPair({ from: p.from, to: p.to })}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                    : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {p.label}
              </button>
            );
          })}

          <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={onlyChanges}
              onChange={(e) => setOnlyChanges(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-blue-600"
            />
            Sirf changes dikhao
          </label>
        </div>
      </div>

      {error && (
        <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}

      {loading && !data && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 p-8 text-sm text-slate-500 dark:border-slate-700">
          <Loader2 size={16} className="animate-spin" /> Comparing…
        </div>
      )}

      {/* Purana result dikhte rahe jab naya aa raha ho (flicker nahi) */}
      {data && (
        <div className={`space-y-5 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          <CompareResult data={data} onlyChanges={onlyChanges} />
        </div>
      )}
    </div>
  );
}

function AttemptSelect({ label, value, disabledId, ordered, onChange }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <select
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        {ordered.map((s, i) => (
          <option key={s._id} value={s._id} disabled={s._id === disabledId}>
            #{i + 1} · {(STATUS_UI[s.status] || STATUS_UI.pending).short} · {exact(s.submittedAt)}
          </option>
        ))}
      </select>
    </label>
  );
}

// ==========================================================
// Result: summary + files + links + note
// ==========================================================
function CompareResult({ data, onlyChanges }) {
  const { from, to, diff } = data;
  const { files, links, note, meta } = diff;

  const chips = [
    files.summary.added && { tone: "added", text: `+${plural(files.summary.added, "file")}` },
    files.summary.removed && { tone: "removed", text: `−${plural(files.summary.removed, "file")}` },
    files.summary.modified && { tone: "modified", text: `${files.summary.modified} modified` },
    files.summary.renamed && { tone: "renamed", text: `${files.summary.renamed} renamed` },
    links.summary.added && { tone: "added", text: `+${plural(links.summary.added, "link")}` },
    links.summary.removed && { tone: "removed", text: `−${plural(links.summary.removed, "link")}` },
    links.summary.edited && { tone: "edited", text: `${links.summary.edited} link renamed` },
    note.changed && { tone: "modified", text: "Note changed" },
  ].filter(Boolean);

  const askedFor = from.status === "rejected" && from.feedback;

  return (
    <>
      {/* Do attempts aamne-saamne */}
      <div className="grid gap-3 sm:grid-cols-2">
        <AttemptCard submission={from} side="Older" />
        <AttemptCard submission={to} side="Newer" />
      </div>

      {/* Pichli baar kya maanga tha -> is baar kya badla */}
      {askedFor && (
        <div className="rounded-xl border-l-4 border-red-500 bg-red-50 p-3 dark:bg-red-950/30">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-300">
            <MessageSquareQuote size={14} />
            Attempt #{from.attempt} par ye changes maange gaye the
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-100">{from.feedback}</p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Neeche dekho attempt #{to.attempt} me kya badla.
          </p>
        </div>
      )}

      {/* Summary */}
      <div className="flex flex-wrap items-center gap-2">
        {chips.length ? (
          chips.map((c) => (
            <span key={c.text} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${DIFF_UI[c.tone].cls}`}>
              {c.text}
            </span>
          ))
        ) : (
          <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <CheckCircle2 size={13} /> Koi change nahi - files, links aur note sab same
          </span>
        )}
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {formatDistanceStrict(0, meta.timeBetweenMs)} baad dobara submit ·{" "}
          {formatBytes(meta.totalSize.from) || "0 B"} → {formatBytes(meta.totalSize.to) || "0 B"}
        </span>
      </div>

      <DiffSection
        title="Files"
        Icon={FileText}
        items={files.items}
        summary={files.summary}
        onlyChanges={onlyChanges}
        empty="Dono attempts me koi file nahi"
        renderItem={(item) => <FileRow item={item} />}
      />

      <DiffSection
        title="Links"
        Icon={Link2}
        items={links.items}
        summary={links.summary}
        onlyChanges={onlyChanges}
        empty="Dono attempts me koi link nahi"
        renderItem={(item) => <LinkRow item={item} />}
      />

      <NoteDiff from={from} to={to} note={note} onlyChanges={onlyChanges} />
    </>
  );
}

function AttemptCard({ submission, side }) {
  const ui = STATUS_UI[submission.status] || STATUS_UI.pending;
  const StatusIcon = ui.Icon;
  const size = submission.files.reduce((sum, f) => sum + (f.size || 0), 0);

  return (
    <div className={`rounded-xl border bg-white p-3 dark:bg-slate-900 ${ui.ring}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          {side} · Attempt #{submission.attempt}
        </p>
        <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${ui.badge}`}>
          <StatusIcon size={12} />
          {ui.short}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <Avatar user={submission.submittedBy} size={26} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
            {submission.submittedBy?.fullName || submission.submittedBy?.username || "Member"}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400" title={exact(submission.submittedAt)}>
            {when(submission.submittedAt)}
          </p>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {plural(submission.files.length, "file")} ({formatBytes(size) || "0 B"}) · {plural(submission.links.length, "link")}
      </p>
    </div>
  );
}

function DiffSection({ title, Icon, items, summary, onlyChanges, empty, renderItem }) {
  if (!items.length) {
    return onlyChanges ? null : (
      <section>
        <SectionTitle title={title} Icon={Icon} />
        <p className="text-sm text-slate-400">{empty}</p>
      </section>
    );
  }

  const visible = onlyChanges ? items.filter((i) => i.status !== "unchanged") : items;
  if (onlyChanges && !visible.length) return null;

  return (
    <section>
      <SectionTitle
        title={title}
        Icon={Icon}
        hint={summary.changed ? `${summary.changed} changed` : "no changes"}
      />
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
        {visible.map((item, i) => (
          <li
            key={`${item.status}-${item.from?._id || ""}-${item.to?._id || ""}-${i}`}
            className={`p-2.5 ${item.status === "unchanged" ? "bg-slate-50/60 dark:bg-slate-900/40" : "bg-white dark:bg-slate-900"}`}
          >
            {renderItem(item)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectionTitle({ title, Icon, hint }) {
  return (
    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
      <Icon size={15} className="text-blue-600" />
      {title}
      {hint && <span className="text-xs font-normal text-slate-400">· {hint}</span>}
    </h3>
  );
}

function StatusPill({ status }) {
  const ui = DIFF_UI[status];
  return (
    <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${ui.cls}`}>{ui.label}</span>
  );
}

function OpenLink({ href, children }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
    >
      {children}
      <ExternalLink size={11} />
    </a>
  );
}

function FileRow({ item }) {
  const file = item.to || item.from;
  const { Icon, color } = fileVisual(file);
  const showBoth = item.from && item.to;
  const sizeText = showBoth
    ? item.from.size === item.to.size
      ? formatBytes(item.to.size)
      : `${formatBytes(item.from.size)} → ${formatBytes(item.to.size)}`
    : formatBytes(file.size);

  return (
    <div className="flex items-center gap-3">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${color}`}>
        <Icon size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <StatusPill status={item.status} />
          <p
            className={`min-w-0 text-sm font-medium ${
              item.status === "renamed" ? "break-words" : "truncate"
            } ${
              item.status === "removed"
                ? "text-slate-400 line-through"
                : "text-slate-800 dark:text-slate-100"
            }`}
          >
            {item.status === "renamed" ? (
              <>
                <span className="text-slate-400 line-through">{item.from.filename}</span> → {item.to.filename}
              </>
            ) : (
              file.filename
            )}
          </p>
        </div>
        <p className="mt-0.5 text-xs text-slate-400">
          {sizeText}
          {item.status === "unchanged" && item.verifiedBy === "size" && (
            <span title="Purani file ka fingerprint (checksum) save nahi tha, isliye naam + size se match kiya">
              {" "}· naam + size se match
            </span>
          )}
          {item.verifiedBy === "checksum" && item.status !== "modified" && " · content same (checksum)"}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-center">
        {item.from && item.status !== "unchanged" && <OpenLink href={item.from.url}>Old</OpenLink>}
        {item.to && <OpenLink href={item.to.url}>{item.status === "unchanged" ? "Open" : "New"}</OpenLink>}
      </div>
    </div>
  );
}

function LinkRow({ item }) {
  const link = item.to || item.from;
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
        <Link2 size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <StatusPill status={item.status} />
          <p
            className={`min-w-0 text-sm font-medium ${
              item.status === "edited" ? "break-words" : "truncate"
            } ${
              item.status === "removed" ? "text-slate-400 line-through" : "text-slate-800 dark:text-slate-100"
            }`}
          >
            {item.status === "edited" ? (
              <>
                <span className="text-slate-400 line-through">{item.from.title || item.from.url}</span> →{" "}
                {item.to.title || item.to.url}
              </>
            ) : (
              link.title || link.url
            )}
          </p>
        </div>
        <p className="mt-0.5 truncate text-xs text-slate-400">{link.url}</p>
      </div>
      <OpenLink href={link.url}>Open</OpenLink>
    </div>
  );
}

function NoteDiff({ from, to, note, onlyChanges }) {
  if (!from.note && !to.note) return null;
  if (!note.changed && onlyChanges) return null;

  return (
    <section>
      <SectionTitle title="Member's note" Icon={StickyNote} hint={note.changed ? "changed" : "same"} />
      <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
        {note.changed ? (
          <p className="whitespace-pre-wrap">
            {note.segments.map((s, i) =>
              s.type === "same" ? (
                <span key={i}>{s.text}</span>
              ) : s.type === "added" ? (
                <ins
                  key={i}
                  className="rounded bg-green-100 px-0.5 text-green-800 no-underline dark:bg-green-950/60 dark:text-green-300"
                >
                  {s.text}
                </ins>
              ) : (
                <del
                  key={i}
                  className="rounded bg-red-100 px-0.5 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                >
                  {s.text}
                </del>
              ),
            )}
          </p>
        ) : (
          <p className="whitespace-pre-wrap italic text-slate-500">“{to.note}”</p>
        )}
      </div>
      {note.changed && (
        <p className="mt-1.5 text-xs text-slate-400">
          <del className="rounded bg-red-100 px-0.5 text-red-700 dark:bg-red-950/60 dark:text-red-300">laal</del>{" "}
          = hataya,{" "}
          <ins className="rounded bg-green-100 px-0.5 text-green-800 no-underline dark:bg-green-950/60 dark:text-green-300">
            hara
          </ins>{" "}
          = joda
        </p>
      )}
    </section>
  );
}
