import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { fileVisual, formatBytes } from "./fileUtils";

const kindOf = (file) => {
  const type = file.mimetype || "";
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  if (type === "application/pdf") return "pdf";
  return "other";
};

// Submit ki hui files page ke andar hi dekho: image, video, PDF.
// Baaki files (zip, docx...) browser dikha nahi sakta, unke liye link.
export default function FilePreview({ files = [] }) {
  const [selected, setSelected] = useState(0);
  if (!files.length) return null;
  const file = files[selected] || files[0];

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <p className="min-w-0 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
          {file.filename}
          <span className="ml-2 font-normal text-slate-400">{formatBytes(file.size)}</span>
        </p>
        <a
          href={file.url}
          target="_blank"
          rel="noreferrer"
          className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
        >
          <ExternalLink size={14} />
          New tab
        </a>
      </div>

      <Preview key={file._id || file.url} file={file} />

      {files.length > 1 && (
        <div className="flex gap-2 overflow-x-auto border-t border-slate-200 p-3 dark:border-slate-800">
          {files.map((f, i) => {
            const { Icon, color } = fileVisual(f);
            return (
              <button
                key={f._id || f.url}
                type="button"
                aria-pressed={f === file}
                onClick={() => setSelected(i)}
                className={`flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 ${
                  f === file
                    ? "border-blue-500 bg-blue-50 dark:bg-blue-950/40"
                    : "border-slate-200 hover:border-slate-300 dark:border-slate-700"
                }`}
              >
                <span className={`rounded p-1 ${color}`}>
                  <Icon size={13} />
                </span>
                <span className="max-w-40 truncate">{f.filename}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Preview({ file }) {
  const [failed, setFailed] = useState(false);
  const kind = failed ? "other" : kindOf(file);
  const box = "flex items-center justify-center bg-slate-50 dark:bg-slate-950/40";

  if (kind === "image") {
    return (
      <div className={box}>
        <img
          src={file.url}
          alt={file.filename}
          onError={() => setFailed(true)}
          className="max-h-[28rem] w-auto object-contain"
        />
      </div>
    );
  }
  if (kind === "video") {
    return (
      <div className={box}>
        <video
          src={file.url}
          controls
          onError={() => setFailed(true)}
          className="max-h-[28rem] w-full"
        />
      </div>
    );
  }
  if (kind === "pdf") {
    return <iframe src={file.url} title={file.filename} className="h-[28rem] w-full bg-white" />;
  }

  const { Icon, color } = fileVisual(file);
  return (
    <div className={`${box} flex-col gap-3 p-8 text-center`}>
      <span className={`rounded-xl p-3 ${color}`}>
        <Icon size={26} />
      </span>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Is file ka preview yahan nahi dikh sakta. &quot;New tab&quot; se kholo.
      </p>
    </div>
  );
}
