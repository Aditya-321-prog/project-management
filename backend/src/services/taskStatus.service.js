import { ApiError } from "../utils/api-error.js";
import { AvailableTaskStatues, TaskStatusEnum } from "../utils/constants.js";
import {
  STATUS_LABELS,
  changeStatus,
  reopenTask,
} from "./taskWorkflow.service.js";
import { cleanBlockerReason, getBlockInfo } from "./dependency.service.js";
import {
  actorOn,
  findTaskInProject,
  isProjectMember,
} from "./taskAccess.service.js";
import {
  announceBlocked,
  announceCompleted,
  announceUnblocked,
  broadcastTask,
  dependentIdsOf,
  logTaskActivity,
  notifyMemberBlocked,
  notifyReopened,
  notifyStatusChanged,
  toListTask,
} from "./taskNotification.service.js";

// ==========================================================
// Task ka status badalna: Kanban, Reopen, Mark as blocked
//
// Yahan "kaam ke steps" hain: task laao -> rule lagao -> save -> sabko batao.
// "Kya allowed hai" wale rules taskWorkflow.service.js me hain.
//
// Har function { task, message } lautata hai. Response controller bhejta hai.
// ==========================================================

const { TODO, IN_PROGRESS, COMPLETED } = TaskStatusEnum;
const ASSIGNEE_FIELDS = "avatar username fullName";

// ---------- Kanban drag & drop ----------
export const moveTask = async ({ projectId, taskId, user, status }) => {
  if (!AvailableTaskStatues.includes(status)) {
    throw new ApiError(400, "Invalid status");
  }

  const task = await findTaskInProject(taskId, projectId);
  const actor = actorOn(task, user);
  const previousStatus = task.status;

  const changed = changeStatus(task, status, actor, await getBlockInfo(task));
  if (changed) await task.save();
  await task.populate("assignedTo", ASSIGNEE_FIELDS);
  if (!changed)
    return { task: await toListTask(task), message: "Status unchanged" };

  // Doosre bande ko batao: admin ne move kiya -> assignee ko, assignee ne -> admin ko
  const recipient = actor.isAssignee ? task.assignedBy : task.assignedTo?._id;
  if (recipient && recipient.toString() !== user._id.toString()) {
    await notifyStatusChanged(task, recipient, user);
  }
  await broadcastTask(task);
  await logTaskActivity(
    task,
    user,
    "TASK_STATUS_CHANGED",
    `${user.username} moved "${task.title}" from ${STATUS_LABELS[previousStatus]} to ${STATUS_LABELS[status]}`,
  );
  if (task.status === COMPLETED) await announceCompleted(task);

  return { task: await toListTask(task), message: "Task status updated" };
};

// ---------- Completed task ko reason ke saath dobara kholna ----------
export const reopenCompleted = async ({
  projectId,
  taskId,
  user,
  reason,
  dueDate,
}) => {
  const task = await findTaskInProject(taskId, projectId);

  if (dueDate && Number.isNaN(Date.parse(dueDate))) {
    throw new ApiError(400, "Invalid due date");
  }

  // Jisne kaam kiya tha wo project chhod chuka hai -> task unassigned khulega.
  // Uska naam purani submissions me rehta hai.
  const assigneeLeft =
    Boolean(task.assignedTo) &&
    !(await isProjectMember(projectId, task.assignedTo));
  if (assigneeLeft) task.assignedTo = null;

  reopenTask(task, { userId: user._id, reason, dueDate });
  await task.save();
  await task.populate("assignedTo", ASSIGNEE_FIELDS);

  const savedReason = task.reopens[task.reopens.length - 1].reason;
  const assigneeId = task.assignedTo?._id;
  if (assigneeId && assigneeId.toString() !== user._id.toString()) {
    await notifyReopened(task, assigneeId, user, savedReason);
  }
  await broadcastTask(task);
  await logTaskActivity(
    task,
    user,
    "TASK_REOPENED",
    `${user.username} reopened "${task.title}": ${savedReason.slice(0, 200)}`,
  );

  // Iska intezaar karne wale tasks phir se blocked
  await announceBlocked(
    await dependentIdsOf(task._id),
    `"${task.title}" was reopened`,
    {
      exceptUserId: user._id,
    },
  );

  return {
    task: await toListTask(task),
    message: assigneeLeft
      ? "Task reopened. The previous member has left, so please assign it to someone."
      : "Task reopened",
  };
};

// ---------- Mark as blocked (khaali reason = blocker hatao) ----------
export const setBlocker = async ({
  projectId,
  taskId,
  user,
  reason: input,
}) => {
  const reason = cleanBlockerReason(input);
  const task = await findTaskInProject(taskId, projectId);
  const { isAdmin, isAssignee } = actorOn(task, user);

  if (!isAdmin && !isAssignee) {
    throw new ApiError(
      403,
      "Only the assigned member or an admin can change the blocker",
    );
  }
  if (reason && ![TODO, IN_PROGRESS].includes(task.status)) {
    throw new ApiError(
      400,
      "Only tasks in Todo or In Progress can be marked as blocked",
    );
  }

  const oldReason = task.blockerReason || "";
  if (reason === oldReason)
    return { task: await toListTask(task), message: "No change" };

  task.blockerReason = reason;
  await task.save();
  await task.populate("assignedTo", ASSIGNEE_FIELDS);

  if (!reason) {
    await announceUnblocked([task._id], "The blocker was removed.");
  } else if (isAssignee) {
    await notifyMemberBlocked(task, user, reason);
    await broadcastTask(task);
  } else {
    await announceBlocked([task._id], reason.slice(0, 200), {
      exceptUserId: user._id,
    });
  }

  await logTaskActivity(
    task,
    user,
    reason ? "TASK_BLOCKED" : "TASK_UNBLOCKED",
    reason
      ? `${user.username} ${oldReason ? "updated the blocker on" : "marked as blocked"} "${task.title}": ${reason.slice(0, 200)}`
      : `${user.username} removed the blocker from "${task.title}"`,
  );

  return {
    task: await toListTask(task),
    message: reason ? "Task marked as blocked" : "Blocker removed",
  };
};
