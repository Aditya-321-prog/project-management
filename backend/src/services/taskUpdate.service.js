import { ApiError } from "../utils/api-error.js";
import { AvailableTaskStatues, TaskStatusEnum } from "../utils/constants.js";
import { deleteStoredFiles } from "../utils/storage.js";
import { normalizeLinks, parseJSONField } from "../utils/taskInput.js";
import {
  STATUS_LABELS,
  assertCanReassign,
  changeStatus,
} from "./taskWorkflow.service.js";
import {
  cleanBlockerReason,
  getBlockInfo,
  planDependencies,
  saveBlocking,
  withProjectLock,
} from "./dependency.service.js";
import { assertProjectMember, findTaskToManage } from "./taskAccess.service.js";
import {
  announceBlocked,
  announceCompleted,
  announceUnblocked,
  broadcastTask,
  dependentIdsOf,
  logTaskActivity,
  notifyAssigned,
  notifyUpdated,
  refreshTasks,
  toListTask,
} from "./taskNotification.service.js";

// ==========================================================
// Edit Task
//
// updateTask upar se neeche padho, wo poori kahani hai. Har step apna
// chhota function hai. undefined field = us cheez ko mat chhedo.
// ==========================================================

const { TODO, IN_PROGRESS, COMPLETED } = TaskStatusEnum;
const isWorkable = (task) => [TODO, IN_PROGRESS].includes(task.status);

export const updateTask = async ({
  projectId,
  taskId,
  user,
  input,
  uploads,
}) => {
  try {
    const task = await findTaskToManage(taskId, projectId);

    // Badalne se pehle ki halat (baad me pata chale kya badla)
    const before = {
      title: task.title,
      status: task.status,
      assignee: task.assignedTo?.toString() || null,
    };

    // ---------- 1. Task ko memory me badlo ----------
    applyBasicFields(task, input);
    await applyAssignee(task, input.assignedTo, projectId);
    if (input.status && !AvailableTaskStatues.includes(input.status)) {
      throw new ApiError(400, "Invalid status");
    }
    applyLinks(task, input.links, user);
    const removedFiles = removeAttachments(task, input.removedAttachments);
    task.attachments.push(...(await uploads.save()));

    before.isBlocked = (await getBlockInfo(task)).isBlocked;
    applyBlockerReason(task, input.blockerReason);

    // ---------- 2. Save ----------
    const plan = await saveWithDependencies(task, projectId, input);

    // DB save hone ke baad hi purani files (disk / Cloudinary) delete karo
    await deleteStoredFiles(removedFiles);
    await task.populate("assignedTo", "avatar username fullName");

    // ---------- 3. Sabko batao ----------
    const isBlocked = (await getBlockInfo(task)).isBlocked;
    const gotUnblocked = before.isBlocked && !isBlocked && isWorkable(task);

    await notifyAssignee(task, user, before, { isBlocked, gotUnblocked });
    await broadcastTask(task);
    await logTaskActivity(
      task,
      user,
      "TASK_UPDATED",
      describeUpdate(task, user, before),
    );
    if (gotUnblocked)
      await announceUnblocked([task._id], "Nothing is blocking it any more.");
    await announceToOtherTasks(task, user, before, plan);

    return toListTask(task);
  } catch (error) {
    // Error aaya to is request me upload hui files bekaar hain, hata do
    await uploads.discard();
    throw error;
  }
};

// ==========================================================
// Step 1: fields
// ==========================================================

const applyBasicFields = (task, { title, description, priority, dueDate }) => {
  if (title !== undefined) {
    if (!title.trim()) throw new ApiError(400, "Title is required");
    task.title = title.trim();
  }
  if (description !== undefined) task.description = description;
  if (priority) task.priority = priority;
  if (dueDate !== undefined) {
    task.dueDate = dueDate || null;
    // Admin ne khud nayi deadline de di: purani date par bani request ab bemaani hai
    if (task.isModified("dueDate")) task.closePendingExtension();
  }
};

// Sirf tab check karo jab assignee sach me badla ho. Hata diye gaye
// member ka completed task edit karne par error nahi aana chahiye.
const applyAssignee = async (task, assignedTo, projectId) => {
  const current = task.assignedTo?.toString() || null;
  if (assignedTo === undefined || (assignedTo || null) === current) return;

  assertCanReassign(task);
  if (assignedTo) await assertProjectMember(projectId, assignedTo);
  task.assignedTo = assignedTo || null;
};

// Links ki poori final list aati hai
const applyLinks = (task, input, user) => {
  const links = parseJSONField(input, "links");
  if (links !== undefined)
    task.links = normalizeLinks(links, user._id, task.links);
};

// Return: hatayi gayi files (inhe DB save hone ke baad delete karna hai)
const removeAttachments = (task, input) => {
  const removeIds = parseJSONField(input, "removedAttachments") || [];
  if (!Array.isArray(removeIds) || !removeIds.length) return [];

  const isRemoved = (file) => removeIds.includes(file._id.toString());
  const removed = task.attachments.filter(isRemoved);
  task.attachments = task.attachments.filter((file) => !isRemoved(file));
  return removed;
};

const applyBlockerReason = (task, input) => {
  if (input === undefined) return;
  const reason = cleanBlockerReason(input);
  if (reason && reason !== (task.blockerReason || "") && !isWorkable(task)) {
    throw new ApiError(
      400,
      "Only tasks in Todo or In Progress can be marked as blocked",
    );
  }
  task.blockerReason = reason;
};

// ==========================================================
// Step 2: dependencies + status + save
// ==========================================================

// Pehle nayi dependencies lagti hain, phir status check hota hai:
// ek hi edit me blocker hata kar "In Progress" karna chalega
const saveWithDependencies = async (task, projectId, input) => {
  const dependencies = parseJSONField(input.dependencies, "dependencies");
  const blocking = parseJSONField(input.blocking, "blocking tasks");
  const changesGraph = dependencies !== undefined || blocking !== undefined;

  const save = async () => {
    let plan = { addBlocking: [], removeBlocking: [] };
    if (changesGraph) {
      plan = await planDependencies({
        projectId,
        task,
        dependencies,
        blocking,
      });
      if (dependencies !== undefined) task.dependencies = plan.dependencies;
    }
    if (input.status) {
      // Edit Task sirf admin ke liye khula hai
      const actor = { isAdmin: true, isAssignee: false };
      changeStatus(task, input.status, actor, await getBlockInfo(task));
    }
    await task.save();
    await saveBlocking(task._id, plan);
    return plan;
  };

  return changesGraph ? withProjectLock(projectId, save) : save();
};

// ==========================================================
// Step 3: batana
// ==========================================================

const notifyAssignee = async (
  task,
  user,
  before,
  { isBlocked, gotUnblocked },
) => {
  const assignee = task.assignedTo?._id?.toString();
  if (!assignee) return;

  if (assignee !== before.assignee) {
    await notifyAssigned(task, assignee);
  } else if (!gotUnblocked && assignee !== user._id.toString()) {
    // gotUnblocked me "You can now start" alag se jaata hai, do notification nahi
    await notifyUpdated(
      task,
      assignee,
      !before.isBlocked && isBlocked ? " It is now blocked." : "",
    );
  }
};

const describeUpdate = (task, user, before) => {
  const text = `${user.username} updated task "${task.title}"`;
  return before.status === task.status
    ? text
    : `${text} (${STATUS_LABELS[before.status]} to ${STATUS_LABELS[task.status]})`;
};

const announceToOtherTasks = async (task, user, before, plan) => {
  await announceBlocked(plan.addBlocking, `waiting for "${task.title}"`, {
    exceptUserId: user._id,
  });

  if (before.status === COMPLETED) {
    // Ye pehle se complete tha, wo tasks isse ruke hue nahi the
    await refreshTasks(plan.removeBlocking);
  } else {
    await announceUnblocked(
      plan.removeBlocking,
      `It no longer waits for ${task.title}.`,
    );
  }

  if (before.status !== task.status && task.status === COMPLETED) {
    await announceCompleted(task);
  } else if (before.title !== task.title) {
    // Intezaar karne wale cards par bhi naya naam dikhe
    await refreshTasks(await dependentIdsOf(task._id));
  }
};
