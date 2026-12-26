import mongoose from "mongoose";
import { Project } from "../models/project.models.js";
import { ProjectMember } from "../models/projectmember.models.js";
import { Task } from "../models/task.models.js";
import { User } from "../models/user.models.js";
import { ApiError } from "../utils/api-error.js";
import { TaskStatusEnum, UserRolesEnum } from "../utils/constants.js";
import { findPendingExtension } from "./deadlineExtension.service.js";

// ==========================================================
// Review Inbox: main jitne projects ka admin hoon, un sab ke pending reviews
//
// Task kisne assign kiya, isse farak nahi padta - project ka koi bhi admin
// review kar sakta hai, isliye sabke inbox me aata hai.
// ==========================================================

const MAX_ITEMS = 200;
const PERSON = "username fullName avatar";

export const adminProjectIds = (userId) =>
  ProjectMember.find({ user: userId, role: UserRolesEnum.ADMIN }).distinct("project");

const pendingReviewMatch = (projectIds) => ({
  project: { $in: projectIds },
  status: { $ne: TaskStatusEnum.COMPLETED },
  "submissions.status": "pending",
});

const pendingExtensionMatch = (projectIds) => ({
  project: { $in: projectIds },
  status: { $ne: TaskStatusEnum.COMPLETED },
  "extensionRequests.status": "pending",
});

// Sidebar ke liye: halka, sirf ginti
export const getInboxCounts = async (userId) => {
  const projectIds = await adminProjectIds(userId);
  if (!projectIds.length) return { isAdmin: false, reviews: 0, extensions: 0 };

  const [reviews, extensions] = await Promise.all([
    Task.countDocuments(pendingReviewMatch(projectIds)),
    Task.countDocuments(pendingExtensionMatch(projectIds)),
  ]);
  return { isAdmin: true, reviews, extensions };
};

const optionalId = (value, label) => {
  if (!value || value === "all") return null;
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
    throw new ApiError(400, `Invalid ${label}`);
  }
  return value;
};

// Dropdown ke options: kis project / member ke kitne baaki hain
const countBy = (items, pick) => {
  const counts = new Map();
  for (const item of items) {
    const key = pick(item);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
};

// ids -> { id: document } (ek hi query me)
const mapById = async (Model, ids, fields) => {
  const docs = await Model.find({ _id: { $in: ids } })
    .select(fields)
    .lean();
  return new Map(docs.map((d) => [d._id.toString(), d]));
};

/**
 * { items, total, projects, members }
 * items: sabse purana submission sabse pehle
 */
export const getPendingReviews = async (userId, query = {}) => {
  const project = optionalId(query.project, "project");
  const member = optionalId(query.member, "member");

  // Poori submissions list nahi laate: sirf pending wala, aur kitne attempts hue
  const found = await Task.aggregate([
    { $match: pendingReviewMatch(await adminProjectIds(userId)) },
    {
      $project: {
        title: 1,
        priority: 1,
        dueDate: 1,
        project: 1,
        assignedBy: 1,
        attempts: { $size: "$submissions" },
        pending: {
          $first: {
            $filter: {
              input: "$submissions",
              as: "s",
              cond: { $eq: ["$$s.status", "pending"] },
            },
          },
        },
      },
    },
    { $sort: { "pending.submittedAt": 1, _id: 1 } },
  ]);

  const rows = found.map((t) => ({
    ...t,
    projectId: t.project.toString(),
    memberId: t.pending.submittedBy.toString(),
  }));
  const [projects, users] = await Promise.all([
    mapById(Project, [...new Set(rows.map((r) => r.projectId))], "name"),
    mapById(
      User,
      [...new Set(rows.flatMap((r) => [r.memberId, r.assignedBy?.toString()]).filter(Boolean))],
      PERSON,
    ),
  ]);

  const matching = rows.filter(
    (r) => (!project || r.projectId === project) && (!member || r.memberId === member),
  );

  const toOptions = (counts, docs, name) =>
    [...counts]
      .filter(([id]) => docs.has(id))
      .map(([id, count]) => ({ _id: id, name: name(docs.get(id)), count }))
      .sort((a, b) => a.name.localeCompare(b.name));

  return {
    items: matching.slice(0, MAX_ITEMS).map((r) => ({
      _id: r._id,
      title: r.title,
      priority: r.priority,
      dueDate: r.dueDate || null,
      project: projects.get(r.projectId) || null,
      assignedBy: users.get(r.assignedBy?.toString()) || null,
      attempts: r.attempts,
      submission: {
        _id: r.pending._id,
        submittedAt: r.pending.submittedAt,
        submittedBy: users.get(r.memberId) || null,
        fileCount: (r.pending.files || []).length,
        linkCount: (r.pending.links || []).length,
      },
    })),
    total: matching.length,
    projects: toOptions(
      countBy(rows, (r) => r.projectId),
      projects,
      (p) => p.name,
    ),
    members: toOptions(
      countBy(rows, (r) => r.memberId),
      users,
      (u) => u.fullName || u.username,
    ),
  };
};

// Deadline badhane ki pending requests (purani pehle)
export const getPendingExtensions = async (userId) => {
  const tasks = await Task.find(pendingExtensionMatch(await adminProjectIds(userId)))
    .select("title priority dueDate project extensionRequests")
    .populate("project", "name")
    .populate("extensionRequests.requestedBy", PERSON)
    .lean();

  return tasks
    .map(({ extensionRequests, ...task }) => ({
      ...task,
      request: findPendingExtension({ extensionRequests }),
    }))
    .sort((a, b) => a.request.createdAt - b.request.createdAt)
    .slice(0, MAX_ITEMS);
};
