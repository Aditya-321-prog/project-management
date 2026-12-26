import mongoose from "mongoose";
import { Task } from "../models/task.models.js";
import { ProjectMember } from "../models/projectmember.models.js";
import { ApiError } from "../utils/api-error.js";
import { UserRolesEnum } from "../utils/constants.js";

// ==========================================================
// Task dhoondna aur "ye user kaun hai" - baaki task services isi ko use karti hain
// ==========================================================

// Task dhoondo aur check karo ki wo isi project ka hai.
// Pehle sirf taskId se dhoondte the - kisi dusre project ka admin
// URL me apna projectId aur tumhara taskId daal kar tumhara task
// dekh / review / comment kar sakta tha.
export const findTaskInProject = async (taskId, projectId) => {
  if (!mongoose.isValidObjectId(taskId)) {
    throw new ApiError(400, "Invalid task id");
  }

  const task = await Task.findById(taskId);

  if (!task || task.project.toString() !== projectId.toString()) {
    throw new ApiError(404, "Task not found");
  }

  return task;
};

// Edit aur Delete ke liye (doosre project ka task ho to 403)
export const findTaskToManage = async (taskId, projectId) => {
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, "Task not found");
  if (task.project.toString() !== projectId)
    throw new ApiError(403, "Invalid project");
  return task;
};

export const isProjectMember = async (projectId, userId) =>
  Boolean(await ProjectMember.exists({ project: projectId, user: userId }));

export const assertProjectMember = async (projectId, userId) => {
  if (!(await isProjectMember(projectId, userId))) {
    throw new ApiError(400, "User is not a member of this project");
  }
};

// Workflow rules ke liye: ye user is task par kaun hai
export const actorOn = (task, user) => ({
  isAdmin: user.role === UserRolesEnum.ADMIN,
  isAssignee: task.assignedTo?.toString() === user._id.toString(),
});
