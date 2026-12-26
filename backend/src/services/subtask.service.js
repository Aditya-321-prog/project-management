import { Subtask } from "../models/subtask.models.js";
import { ApiError } from "../utils/api-error.js";
import { UserRolesEnum } from "../utils/constants.js";
import { logActivity } from "../utils/logActivity.js";
import { actorOn, findTaskInProject } from "./taskAccess.service.js";

// ==========================================================
// Checklist (subtasks) - admin ya assigned member
// ==========================================================

const assertCanManage = (task, user) => {
  const { isAdmin, isAssignee } = actorOn(task, user);
  if (!isAdmin && !isAssignee) {
    throw new ApiError(
      403,
      "Only assigned member can manage personal checklist",
    );
  }
};

const assertTitle = (title) => {
  if (!title?.trim()) throw new ApiError(400, "Title is required");
};

const findSubtask = async (subTaskId, task) => {
  const subtask = await Subtask.findOne({ _id: subTaskId, task: task._id });
  if (!subtask) throw new ApiError(404, "Subtask not found");
  return subtask;
};

const log = (task, subtask, user, action, text) =>
  logActivity({
    project: task.project,
    user: user._id,
    action,
    entityType: "subtask",
    entityId: subtask._id,
    description: `${user.username} ${text}`,
  });

export const listSubtasks = async ({ projectId, taskId }) => {
  const task = await findTaskInProject(taskId, projectId);
  return Subtask.find({ task: task._id })
    .populate("createdBy", "username fullName avatar")
    .sort({ createdAt: -1 })
    .lean();
};

export const createSubtask = async ({ projectId, taskId, user, title }) => {
  assertTitle(title);
  const task = await findTaskInProject(taskId, projectId);
  assertCanManage(task, user);

  const subtask = await Subtask.create({
    title: title.trim(),
    task: task._id,
    createdBy: user._id,
  });
  await log(
    task,
    subtask,
    user,
    "SUBTASK_CREATED",
    `added subtask "${subtask.title}"`,
  );
  return subtask;
};

export const updateSubtask = async ({
  projectId,
  taskId,
  subTaskId,
  user,
  title,
  isCompleted,
}) => {
  const task = await findTaskInProject(taskId, projectId);
  await findSubtask(subTaskId, task);
  assertCanManage(task, user);
  if (title !== undefined) assertTitle(title);

  const subtask = await Subtask.findByIdAndUpdate(
    subTaskId,
    {
      ...(title !== undefined && { title: title.trim() }),
      ...(isCompleted !== undefined && { isCompleted: Boolean(isCompleted) }),
    },
    { new: true, runValidators: true },
  );

  if (title !== undefined) {
    await log(
      task,
      subtask,
      user,
      "SUBTASK_UPDATED",
      `updated subtask "${subtask.title}"`,
    );
  }
  if (isCompleted !== undefined) {
    await log(
      task,
      subtask,
      user,
      "SUBTASK_STATUS_CHANGED",
      subtask.isCompleted
        ? `completed subtask "${subtask.title}"`
        : `marked subtask "${subtask.title}" incomplete`,
    );
  }
  return subtask;
};

export const deleteSubtask = async ({ projectId, taskId, subTaskId, user }) => {
  const task = await findTaskInProject(taskId, projectId);
  const subtask = await findSubtask(subTaskId, task);

  if (
    user.role !== UserRolesEnum.ADMIN &&
    subtask.createdBy.toString() !== user._id.toString()
  ) {
    throw new ApiError(403, "You can delete only your own subtasks");
  }

  await Subtask.findByIdAndDelete(subTaskId);
  await log(
    task,
    subtask,
    user,
    "SUBTASK_DELETED",
    `deleted subtask "${subtask.title}"`,
  );
};
