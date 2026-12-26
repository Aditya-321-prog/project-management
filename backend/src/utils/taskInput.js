import { ApiError } from "./api-error.js";
import {
  deleteStoredFiles,
  removeTempUploads,
  storeUploadedFiles,
} from "./storage.js";

// ==========================================================
// Request se aaye task data ko saaf karna: JSON strings, links, files
// ==========================================================

// FormData se aaye JSON string ko array me badalta hai
export const parseJSONField = (value, fieldName) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    throw new ApiError(400, `Invalid ${fieldName} format`);
  }
};

// Links ko clean + validate karta hai.
// Purane links (jinka _id hai) ka addedBy/addedAt same rehta hai.
export const normalizeLinks = (links, userId, existingLinks = []) => {
  if (!Array.isArray(links)) return [];

  return links
    .filter((link) => link?.url?.trim())
    .map((link) => {
      let url = link.url.trim();
      if (!/^https?:\/\//i.test(url)) {
        url = `https://${url}`;
      }
      try {
        new URL(url);
      } catch {
        throw new ApiError(400, `Invalid link: ${link.url}`);
      }

      const old = link._id
        ? existingLinks.find((l) => l._id?.toString() === link._id)
        : null;

      return {
        ...(old ? { _id: old._id, addedAt: old.addedAt } : {}),
        title: link.title?.trim() || url,
        url,
        addedBy: old?.addedBy || userId,
      };
    });
};

/**
 * Is request ki uploaded files. Services ko poora `req` dene ki jagah ye
 * chhota object dete hain, isliye unhe bina Express ke bhi test kar sakte ho.
 *
 *   count      kitni files aayi
 *   save()     Cloudinary / local par rakho, attachment objects lautao
 *   discard()  request fail hui: temp aur save ho chuki files hata do
 */
export const uploadsOf = (req) => {
  const files = req.files || [];
  let saved = [];

  return {
    count: files.length,

    async save(folder = "task-attachments") {
      const stored = await storeUploadedFiles(req, files, folder);
      saved = files.map((file, i) => ({
        filename: file.originalname,
        url: stored[i].url,
        localPath: stored[i].localPath,
        publicId: stored[i].publicId,
        resourceType: stored[i].resourceType,
        mimetype: file.mimetype,
        size: file.size,
        checksum: stored[i].checksum || null,
        uploadedBy: req.user._id,
      }));
      return saved;
    },

    async discard() {
      removeTempUploads(files);
      await deleteStoredFiles(saved);
    },
  };
};
