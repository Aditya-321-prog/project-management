import { Project } from "../models/project.models.js";
import { ProjectMember } from "../models/projectmember.models.js";
import { Task } from "../models/task.models.js";
import { TaskStatusEnum, UserRolesEnum } from "../utils/constants.js";
import { daysBetween, dueDateKey, localDateKey } from "../utils/date.js";
import { withBlockInfo } from "./dependency.service.js";
import { getMyTasksSummary } from "./myTasks.service.js";
import { getPendingExtensions, getPendingReviews } from "./reviewInbox.service.js";
import { getWorkflowState } from "./taskWorkflow.service.js";

// ==========================================================
// Dashboard: "aaj mujhe kya karna hai?"
//
//   counts      mere tasks: overdue, due today, changes requested, completed
//   priorities  agla kaam, order me. Blocked tasks yahan nahi (abhi kar hi nahi sakte)
//   attention   jin par dhyan chahiye: reviews, requests, blocked, unassigned...
// ==========================================================

const { TODO, IN_PROGRESS, COMPLETED } = TaskStatusEnum;
const WORKABLE = { status: { $in: [TODO, IN_PROGRESS] } };

const MAX_PRIORITIES = 6;
const MAX_EXAMPLES = 10; // har "needs attention" me kitne tasks ke link
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

/**
 * Kaunsa task pehle? Chhota number = pehle.
 * Overdue > aaj due > changes maange gaye > 3 din me due > shuru ho chuka > baaki
 */
export const urgencyOf = ({ daysLeft, changesRequested, status }) => {
  if (daysLeft !== null && daysLeft < 0) return 0;
  if (daysLeft === 0) return 1;
  if (changesRequested) return 2;
  if (daysLeft !== null && daysLeft <= 3) return 3;
  return status === IN_PROGRESS ? 4 : 5;
};

const comparePriority = (a, b) =>
  a.urgency - b.urgency ||
  (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3) ||
  (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) ||
  b.createdAt - a.createdAt;

const actionOf = ({ changesRequested, status }) => {
  if (changesRequested) return "resubmit";
  return status === IN_PROGRESS ? "continue" : "start";
};

const getPriorities = async (userId, projectIds) => {
  const tasks = await Task.find({
    ...WORKABLE,
    assignedTo: userId,
    project: { $in: projectIds },
  })
    .select(
      "title priority status dueDate project createdAt currentCycle dependencies blockerReason " +
        "submissions.status submissions.cycle submissions.submittedAt",
    )
    .populate("project", "name")
    .lean();

  const today = localDateKey();
  return (await withBlockInfo(tasks))
    .filter((task) => !task.isBlocked)
    .map((task) => {
      const item = {
        _id: task._id,
        title: task.title,
        priority: task.priority,
        status: task.status,
        dueDate: task.dueDate || null,
        project: task.project,
        createdAt: task.createdAt,
        daysLeft: task.dueDate ? daysBetween(today, dueDateKey(task.dueDate)) : null,
        changesRequested: getWorkflowState(task).changesRequested,
      };
      return { ...item, urgency: urgencyOf(item), action: actionOf(item) };
    })
    .sort(comparePriority)
    .slice(0, MAX_PRIORITIES);
};

// ---------- Needs attention ----------

const taskLink = (t) => ({ _id: t._id, title: t.title, project: t.project });

const group = (type, all) => ({
  type,
  count: all.length,
  tasks: all.slice(0, MAX_EXAMPLES).map(taskLink),
});

// Admin: apne projects ke saare blocked tasks. Member: sirf apne.
const getBlocked = async (userId, projectIds, adminIds) => {
  const candidates = await Task.find({
    ...WORKABLE,
    $and: [
      {
        $or: [{ project: { $in: adminIds } }, { assignedTo: userId, project: { $in: projectIds } }],
      },
      { $or: [{ blockerReason: { $nin: ["", null] } }, { "dependencies.0": { $exists: true } }] },
    ],
  })
    .select("title project status dependencies blockerReason")
    .populate("project", "name")
    .sort({ createdAt: -1 })
    .lean();
  return (await withBlockInfo(candidates)).filter((t) => t.isBlocked);
};

const getUnassigned = (adminIds) =>
  Task.find({ project: { $in: adminIds }, status: { $ne: COMPLETED }, assignedTo: null })
    .select("title project")
    .populate("project", "name")
    .sort({ createdAt: -1 })
    .lean();

// Projects jinme high priority tasks ki deadline nikal chuki hai
const getProjectsAtRisk = async (adminIds) => {
  const rows = await Task.aggregate([
    {
      $match: {
        ...WORKABLE,
        project: { $in: adminIds },
        priority: "high",
        dueDate: { $ne: null, $lt: new Date(localDateKey()) },
      },
    },
    { $group: { _id: "$project", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);
  const projects = await Project.find({ _id: { $in: rows.map((r) => r._id) } })
    .select("name")
    .lean();
  const names = new Map(projects.map((p) => [p._id.toString(), p.name]));
  return rows.map((r) => ({ _id: r._id, name: names.get(r._id.toString()), count: r.count }));
};

const getAttention = async (userId, projectIds, adminIds) => {
  const [reviews, extensions, blocked, unassigned, atRisk] = await Promise.all([
    getPendingReviews(userId),
    getPendingExtensions(userId),
    getBlocked(userId, projectIds, adminIds),
    getUnassigned(adminIds),
    getProjectsAtRisk(adminIds),
  ]);

  return [
    { ...group("reviews", reviews.items), count: reviews.total },
    group("extensions", extensions),
    group("blocked", blocked),
    group("unassigned", unassigned),
    { type: "projectsAtRisk", count: atRisk.length, projects: atRisk.slice(0, MAX_EXAMPLES) },
  ].filter((item) => item.count > 0);
};

export const getToday = async (userId) => {
  const memberships = await ProjectMember.find({ user: userId }).select("project role").lean();
  const projectIds = memberships.map((m) => m.project);
  const adminIds = memberships.filter((m) => m.role === UserRolesEnum.ADMIN).map((m) => m.project);

  const [{ counts }, priorities, attention] = await Promise.all([
    // My Tasks wale hi counts: yahan aur us page par number hamesha same
    getMyTasksSummary(userId, "assigned"),
    getPriorities(userId, projectIds),
    getAttention(userId, projectIds, adminIds),
  ]);

  return {
    counts: {
      overdue: counts.overdue,
      today: counts.today,
      changes: counts.changes,
      completed: counts.completed,
    },
    priorities,
    attention,
  };
};
