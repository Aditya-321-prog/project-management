// ==========================================================
// Do submissions (attempts) ka diff
//
// Pure functions hain - na DB, na req/res. Isliye:
//  - controller chhota rehta hai (sirf data laana + permission)
//  - bina database ke test ho jaate hain
//
// "older" = purana attempt, "newer" = naya attempt.
// Har cheez ka status older -> newer ke hisaab se:
//   added | removed | modified | renamed | edited | unchanged
// ==========================================================

const nameKey = (name = "") => name.trim().toLowerCase();

// Sirf wahi fields jo browser ko chahiye - localPath / publicId (server ki
// andar ki details) response me nahi jaati
export const publicFile = (file) =>
  file
    ? {
        _id: file._id,
        filename: file.filename,
        url: file.url,
        mimetype: file.mimetype,
        size: file.size ?? null,
      }
    : null;

export const publicLink = (link) =>
  link ? { _id: link._id, title: link.title || "", url: link.url } : null;

// "https://www.GitHub.com/user/repo/" aur "http://github.com/user/repo"
// ek hi link maane jaayein
export const normalizeUrl = (raw = "") => {
  const value = raw.toString().trim();
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const pathname = url.pathname.replace(/\/+$/, "");
    return `${host}${pathname}${url.search}`;
  } catch {
    return value.toLowerCase();
  }
};

// Map<key, item[]> - ek key ke kai items ho sakte hain (do files ka same naam)
const groupBy = (items, keyFn) => {
  const map = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
};

const takeFirst = (map, key) => {
  const list = map.get(key);
  if (!list?.length) return null;
  const item = list.shift();
  if (!list.length) map.delete(key);
  return item;
};

const STATUS_ORDER = ["modified", "renamed", "edited", "added", "removed", "unchanged"];

const summarize = (items) => {
  const summary = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0]));
  for (const item of items) summary[item.status] += 1;
  summary.changed = items.length - summary.unchanged;
  return summary;
};

const sortByStatus = (items) =>
  items.sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));

// Content same hai? Checksum dono me ho to pakka jawab, warna size se andaaza
const sameContent = (a, b) => {
  if (a.checksum && b.checksum) {
    return { same: a.checksum === b.checksum, verifiedBy: "checksum" };
  }
  return { same: (a.size ?? null) === (b.size ?? null), verifiedBy: "size" };
};

/**
 * Files ka diff - 3 steps:
 * 1. Same naam -> unchanged / modified (content check se)
 * 2. Naam alag par checksum same -> renamed
 * 3. Jo bache: purane me the -> removed, naye me hain -> added
 * Map use kiya hai, isliye O(n + m) - har file ke liye poori list scan nahi.
 */
export const diffFiles = (oldFiles = [], newFiles = []) => {
  const items = [];
  const newByName = groupBy(newFiles, (f) => nameKey(f.filename));
  const leftoverOld = [];

  // Step 1: naam se joda
  for (const oldFile of oldFiles) {
    const newFile = takeFirst(newByName, nameKey(oldFile.filename));
    if (!newFile) {
      leftoverOld.push(oldFile);
      continue;
    }
    const { same, verifiedBy } = sameContent(oldFile, newFile);
    items.push({
      status: same ? "unchanged" : "modified",
      verifiedBy,
      from: publicFile(oldFile),
      to: publicFile(newFile),
    });
  }

  // Step 2: naam badla, content wahi (sirf checksum se pakka keh sakte hain)
  const leftoverNew = [...newByName.values()].flat();
  const newByChecksum = groupBy(
    leftoverNew.filter((f) => f.checksum),
    (f) => f.checksum,
  );
  const renamedNew = new Set();

  for (const oldFile of [...leftoverOld]) {
    if (!oldFile.checksum) continue;
    const newFile = takeFirst(newByChecksum, oldFile.checksum);
    if (!newFile) continue;
    renamedNew.add(newFile);
    leftoverOld.splice(leftoverOld.indexOf(oldFile), 1);
    items.push({
      status: "renamed",
      verifiedBy: "checksum",
      from: publicFile(oldFile),
      to: publicFile(newFile),
    });
  }

  // Step 3: bache hue
  for (const oldFile of leftoverOld) {
    items.push({ status: "removed", from: publicFile(oldFile), to: null });
  }
  for (const newFile of leftoverNew) {
    if (renamedNew.has(newFile)) continue;
    items.push({ status: "added", from: null, to: publicFile(newFile) });
  }

  sortByStatus(items);
  return { items, summary: summarize(items) };
};

/**
 * Links ka diff - normalized URL se match.
 * URL same par title badla -> edited
 */
export const diffLinks = (oldLinks = [], newLinks = []) => {
  const items = [];
  const newByUrl = groupBy(newLinks, (l) => normalizeUrl(l.url));

  for (const oldLink of oldLinks) {
    const newLink = takeFirst(newByUrl, normalizeUrl(oldLink.url));
    if (!newLink) {
      items.push({ status: "removed", from: publicLink(oldLink), to: null });
      continue;
    }
    const titleChanged = (oldLink.title || "").trim() !== (newLink.title || "").trim();
    items.push({
      status: titleChanged ? "edited" : "unchanged",
      from: publicLink(oldLink),
      to: publicLink(newLink),
    });
  }

  for (const newLink of [...newByUrl.values()].flat()) {
    items.push({ status: "added", from: null, to: publicLink(newLink) });
  }

  sortByStatus(items);
  return { items, summary: summarize(items) };
};

// Har word apni baad wali space ke saath ek token ("fixed " , "the ", "bug")
const tokenize = (text = "") => text.trim().match(/\S+\s*/g) || [];

// Isse bada ho to word-diff ki jagah seedha "purana hataya, naya joda"
// (note max 1000 chars hai, ye limit kabhi nahi lagni chahiye - bas safety)
const MAX_DIFF_CELLS = 2_000_000;

/**
 * Word-level text diff - Longest Common Subsequence (LCS) se.
 * Wahi idea jo `git diff` me hai, bas lines ki jagah words.
 * Returns: [{ type: "same" | "added" | "removed", text }]
 */
export const diffText = (oldText = "", newText = "") => {
  const a = tokenize(oldText);
  const b = tokenize(newText);
  const n = a.length;
  const m = b.length;

  if (!n && !m) return [];
  if ((n + 1) * (m + 1) > MAX_DIFF_CELLS) {
    return [
      { type: "removed", text: oldText },
      { type: "added", text: newText },
    ].filter((s) => s.text);
  }

  // Space ka farak ignore karke word compare
  const wa = a.map((t) => t.trim());
  const wb = b.map((t) => t.trim());

  // lcs[i][j] = a[i..] aur b[j..] ka LCS length (peeche se bharte hain)
  const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] =
        wa[i] === wb[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const segments = [];
  const push = (type, text) => {
    const last = segments[segments.length - 1];
    if (last?.type === type) last.text += text;
    else segments.push({ type, text });
  };

  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (wa[i] === wb[j]) {
      push("same", b[j]);
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      push("removed", a[i++]);
    } else {
      push("added", b[j++]);
    }
  }
  while (i < n) push("removed", a[i++]);
  while (j < m) push("added", b[j++]);

  return segments;
};

const totalSize = (files = []) => files.reduce((sum, f) => sum + (f.size || 0), 0);

/**
 * Poora comparison: files + links + note + time.
 * older aur newer plain objects hone chahiye (.lean() / toObject()).
 */
export const compareSubmissions = (older, newer) => {
  const files = diffFiles(older.files, newer.files);
  const links = diffLinks(older.links, newer.links);

  const oldNote = (older.note || "").trim();
  const newNote = (newer.note || "").trim();
  const noteChanged = oldNote !== newNote;

  return {
    files,
    links,
    note: {
      changed: noteChanged,
      segments: noteChanged ? diffText(oldNote, newNote) : [],
    },
    meta: {
      timeBetweenMs: Math.max(
        0,
        new Date(newer.submittedAt).getTime() - new Date(older.submittedAt).getTime(),
      ),
      totalSize: { from: totalSize(older.files), to: totalSize(newer.files) },
    },
    hasChanges: files.summary.changed > 0 || links.summary.changed > 0 || noteChanged,
  };
};
