import mongoose from "mongoose";
import { Task } from "../models/task.models.js";
import { Project } from "../models/project.models.js";
import { ProjectMember } from "../models/projectmember.models.js";
import { User } from "../models/user.models.js";
import { ApiError } from "../utils/api-error.js";
import { AvailableTaskStatues, TaskStatusEnum } from "../utils/constants.js";
import { withBlockInfo } from "./dependency.service.js";
import { DAY_MS, localDateKey } from "../utils/date.js";

// ==========================================================
// My Tasks: filter + sort + cursor pagination, sab database me
//
// Pehle API pehle 500 tasks bhejti thi aur browser filter / sort karta tha.
// 500 se zyada ho to purane pending tasks dikhte hi nahi the.
//
// Cursor kya hai: pichhle page ke AAKHRI task ki sort values.
// Agla page = "is task ke baad wale". Skip/offset ki tarah gin kar nahi chhodte,
// isliye beech me naya task aa jaaye to bhi koi task repeat ya miss nahi hota.
// ==========================================================

const { TODO, IN_PROGRESS, COMPLETED } = TaskStatusEnum;

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const NO_DUE_DATE = new Date("9999-12-31T00:00:00.000Z"); // bina deadline wale sabse end me

const toId = (value) => new mongoose.Types.ObjectId(value);
const asText = (value) => (typeof value === "string" ? value.trim() : "");
const isSet = (value) => value !== "" && value !== "all";

// Due date DB me us din ki UTC midnight hoti hai, isliye "aaj" bhi waise hi banate hain
const startOfToday = () => new Date(localDateKey());

// In Review wala task member ke liye overdue nahi hai (uska kaam ho chuka)
const overdueMatch = (today) => ({
  status: { $in: [TODO, IN_PROGRESS] },
  dueDate: { $ne: null, $lt: today },
});

// Admin ne changes maange hain aur member ne abhi dobara submit nahi kiya.
// (taskWorkflow ke changesRequested wala rule, MongoDB ki bhasha me)
const changesMatch = () => ({
  status: { $in: [TODO, IN_PROGRESS] },
  $expr: {
    $let: {
      vars: { last: { $arrayElemAt: ["$submissions", -1] } },
      in: {
        $and: [
          { $eq: ["$$last.status", "rejected"] },
          { $eq: [{ $ifNull: ["$$last.cycle", 1] }, { $ifNull: ["$currentCycle", 1] }] },
        ],
      },
    },
  },
});

const VIEWS = {
  all: () => ({}),
  active: () => ({ status: { $ne: COMPLETED } }),
  completed: () => ({ status: COMPLETED }),
  overdue: overdueMatch,
  today: (today) => ({
    status: { $in: [TODO, IN_PROGRESS] },
    dueDate: { $gte: today, $lt: new Date(today.getTime() + DAY_MS) },
  }),
  changes: changesMatch,
  week: (today) => ({
    status: { $ne: COMPLETED },
    dueDate: { $gte: today, $lte: new Date(today.getTime() + 7 * DAY_MS) },
  }),
};

// ---------- Sorting ----------
// Har sort = [field, direction] ki list. Aakhri field hamesha _id hai, taaki
// do tasks kabhi "barabar" na hon - cursor ke liye ye zaroori hai.
const SORTS = {
  smart: [["_done", 1], ["_notOverdue", 1], ["_priority", 1], ["_due", 1], ["createdAt", -1], ["_id", -1]],
  priority: [["_done", 1], ["_priority", 1], ["_due", 1], ["_id", -1]],
  deadline: [["_done", 1], ["_due", 1], ["_priority", 1], ["_id", -1]],
  newest: [["createdAt", -1], ["_id", -1]],
  oldest: [["createdAt", 1], ["_id", 1]],
  title: [["_title", 1], ["_id", 1]],
};

const FIELD_TYPES = {
  _done: "number",
  _notOverdue: "number",
  _priority: "number",
  _due: "date",
  _title: "string",
  createdAt: "date",
  _id: "id",
};

// "high / medium / low" ko 0 / 1 / 2 banana padta hai, warna A-Z order lagta
const sortFields = (today) => ({
  _done: { $cond: [{ $eq: ["$status", COMPLETED] }, 1, 0] },
  _notOverdue: {
    $cond: [
      {
        $and: [
          { $in: ["$status", [TODO, IN_PROGRESS]] },
          { $gt: ["$dueDate", null] },
          { $lt: ["$dueDate", today] },
        ],
      },
      0,
      1,
    ],
  },
  _priority: {
    $switch: {
      branches: [
        { case: { $eq: ["$priority", "high"] }, then: 0 },
        { case: { $eq: ["$priority", "medium"] }, then: 1 },
      ],
      default: 2,
    },
  },
  _due: { $ifNull: ["$dueDate", NO_DUE_DATE] },
  _title: { $toLower: "$title" },
});

// ---------- Cursor ----------
const encodeCursor = (task, sortBy, dayKey) =>
  Buffer.from(
    JSON.stringify({ s: sortBy, d: dayKey, v: SORTS[sortBy].map(([field]) => task[field]) }),
  ).toString("base64url");

const parseValue = (type, value) => {
  if (type === "number" && typeof value === "number") return value;
  if (type === "string" && typeof value === "string") return value;
  if (type === "date" && typeof value === "string" && !Number.isNaN(Date.parse(value))) {
    return new Date(value);
  }
  if (type === "id" && typeof value === "string" && mongoose.isValidObjectId(value)) {
    return toId(value);
  }
  throw new Error("bad cursor value");
};

// Cursor browser se aata hai, isliye har value ka type check hota hai
const decodeCursor = (cursor, sortBy) => {
  try {
    const { s, d, v } = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    const fields = SORTS[sortBy];
    if (s !== sortBy || !Array.isArray(v) || v.length !== fields.length) throw new Error();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) throw new Error();
    return { today: new Date(d), values: fields.map(([field], i) => parseValue(FIELD_TYPES[field], v[i])) };
  } catch {
    throw new ApiError(400, "Invalid cursor");
  }
};

/**
 * "Is task ke baad wale" ki condition.
 * Do fields (A, B) ke liye:  A > a   YA   (A = a AUR B > b)
 */
const afterCursor = (sortBy, values) => ({
  $or: SORTS[sortBy].map(([field, direction], i) => ({
    ...Object.fromEntries(SORTS[sortBy].slice(0, i).map(([f], j) => [f, { $eq: values[j] }])),
    [field]: { [direction === 1 ? "$gt" : "$lt"]: values[i] },
  })),
});

// ---------- Filters ----------
const myProjectIds = (userId) => ProjectMember.find({ user: userId }).distinct("project");

const normalizeScope = (scope) => (scope === "created" ? "created" : "assigned");

// Sirf un projects ke tasks jinka main abhi bhi member hoon
const scopeMatch = (scope, userId, projectIds) => ({
  project: { $in: projectIds },
  ...(scope === "created" ? { assignedBy: userId } : { assignedTo: userId }),
});

const oneOf = (value, allowed, label) => {
  if (!allowed.includes(value)) throw new ApiError(400, `Invalid ${label}`);
  return value;
};

const idOf = (value, label) => {
  if (!mongoose.isValidObjectId(value)) throw new ApiError(400, `Invalid ${label}`);
  return toId(value);
};

// Search me likhe . * ( jaise characters ko normal text maano
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildFilters = (query, today) => {
  const conditions = [];

  const view = asText(query.view) || "all";
  conditions.push(VIEWS[oneOf(view, Object.keys(VIEWS), "view")](today));

  const status = asText(query.status);
  if (isSet(status)) conditions.push({ status: oneOf(status, AvailableTaskStatues, "status") });

  const priority = asText(query.priority);
  if (isSet(priority)) {
    conditions.push({ priority: oneOf(priority, ["high", "medium", "low"], "priority") });
  }

  const project = asText(query.project);
  if (isSet(project)) conditions.push({ project: idOf(project, "project") });

  const assignee = asText(query.assignee);
  if (assignee === "unassigned") conditions.push({ assignedTo: null });
  else if (isSet(assignee)) conditions.push({ assignedTo: idOf(assignee, "assignee") });

  const search = asText(query.search).slice(0, 100);
  if (search) {
    const regex = { $regex: escapeRegex(search), $options: "i" };
    conditions.push({ $or: [{ title: regex }, { description: regex }] });
  }

  return conditions;
};

// ==========================================================
// Ek page
// ==========================================================
export const getMyTasksPage = async (userId, query = {}) => {
  const scope = normalizeScope(query.scope);
  const sortBy = oneOf(asText(query.sortBy) || "smart", Object.keys(SORTS), "sort");
  const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || DEFAULT_LIMIT, 1), MAX_LIMIT);

  const cursor = asText(query.cursor) ? decodeCursor(asText(query.cursor), sortBy) : null;
  // Raat 12 baje beech me din badle to bhi saare pages ek hi "aaj" maanein
  const today = cursor?.today || startOfToday();

  const match = {
    $and: [
      scopeMatch(scope, userId, await myProjectIds(userId)),
      ...buildFilters(query, today),
    ],
  };

  const [rows, total] = await Promise.all([
    Task.aggregate([
      { $match: match },
      {
        $project: {
          title: 1,
          description: 1,
          status: 1,
          priority: 1,
          dueDate: 1,
          completedAt: 1,
          project: 1,
          assignedTo: 1,
          assignedBy: 1,
          dependencies: 1,
          blockerReason: 1,
          createdAt: 1,
          updatedAt: 1,
          ...sortFields(today),
        },
      },
      ...(cursor ? [{ $match: afterCursor(sortBy, cursor.values) }] : []),
      { $sort: Object.fromEntries(SORTS[sortBy]) },
      // Ek extra laate hain: mila to matlab aage aur tasks hain
      { $limit: limit + 1 },
    ]),
    // Total sirf pehle page par (Load more par wahi number rehta hai)
    cursor ? null : Task.countDocuments(match),
  ]);

  const hasMore = rows.length > limit;
  if (hasMore) rows.pop();

  const nextCursor = hasMore
    ? encodeCursor(rows[rows.length - 1], sortBy, today.toISOString().slice(0, 10))
    : null;

  await Task.populate(rows, [
    { path: "project", select: "name" },
    { path: "assignedTo", select: "avatar username fullName" },
    { path: "assignedBy", select: "avatar username fullName" },
  ]);

  const tasks = rows.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([key]) => key === "_id" || !key.startsWith("_"))),
  );

  return { tasks: await withBlockInfo(tasks), nextCursor, hasMore, total };
};

// ==========================================================
// Counts alag API me: list chahe 20 tasks laaye, number poore tasks ka hota hai
// ==========================================================
export const getMyTasksSummary = async (userId, scopeInput) => {
  const scope = normalizeScope(scopeInput);
  const today = startOfToday();
  const base = scopeMatch(scope, userId, await myProjectIds(userId));

  const viewNames = Object.keys(VIEWS);
  const [viewCounts, projectIds, assigneeIds] = await Promise.all([
    Promise.all(
      viewNames.map((view) => Task.countDocuments({ $and: [base, VIEWS[view](today)] })),
    ),
    Task.distinct("project", base),
    scope === "created" ? Task.distinct("assignedTo", base) : [],
  ]);

  const [projects, assignees] = await Promise.all([
    Project.find({ _id: { $in: projectIds } }).select("name").sort({ name: 1 }).lean(),
    User.find({ _id: { $in: assigneeIds.filter(Boolean) } })
      .select("username fullName avatar")
      .sort({ username: 1 })
      .lean(),
  ]);

  return {
    counts: Object.fromEntries(viewNames.map((view, i) => [view, viewCounts[i]])),
    projects,
    assignees,
  };
};
