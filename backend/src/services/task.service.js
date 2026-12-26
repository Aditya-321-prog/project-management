import mongoose from "mongoose";
import { Comment } from "../models/comment.models.js";
import { Project } from "../models/project.models.js";
import { Subtask } from "../models/subtask.models.js";
import { Task } from "../models/task.models.js";
import { User } from "../models/user.models.js";
import { ApiError } from "../utils/api-error.js";
import { TaskStatusEnum, UserRolesEnum } from "../utils/constants.js";
import { deleteStoredFiles } from "../utils/storage.js";
import { normalizeLinks, parseJSONField } from "../utils/taskInput.js";
import {
  assertInitialStatus,
  assertNotBlocked,
  findPendingSubmission,
} from "./taskWorkflow.service.js";
import {
  cleanBlockerReason,
  findDependents,
  planDependencies,
  saveBlocking,
  withBlockInfo,
  withProjectLock,
} from "./dependency.service.js";
import { assertProjectMember, findTaskToManage } from "./taskAccess.service.js";
import { taskDetailsPipeline } from "./taskDetails.pipeline.js";
import {
  announceBlocked,
  announceUnblocked,
  dependentIdsOf,
  emitToProjectMembers,
  logTaskActivity,
  notifyAssigned,
  notifyDeleted,
  toListTask,
  toListTasks,
} from "./taskNotification.service.js";

// ==========================================================
// Task ka basic kaam: list, details, create, delete
// (edit -> taskUpdate.service.js, status -> taskStatus.service.js)
// ==========================================================

export const listProjectTasks = async (projectId) => {
  const project = await Project.findById(projectId);
  if (!project) {
    throw new ApiError(404, "Project not found");
  }

  // Submissions ka sirf status chahiye (review baaki hai ya nahi), files nahi
  const tasks = await Task.find({ project: projectId })
    .select(
      "-submissions.files -submissions.links -submissions.note -submissions.feedback",
    )
    .populate("assignedTo", "avatar username fullName")
    .sort({ createdAt: -1 })
    .lean();

  return toListTasks(tasks);
};

// Task page ka poora data
export const getTaskDetails = async ({ projectId, taskId, user }) => {
  if (!mongoose.isValidObjectId(taskId)) {
    throw new ApiError(400, "Invalid task id");
  }

  const found = await Task.aggregate(taskDetailsPipeline(taskId, projectId));
  if (!found.length) {
    throw new ApiError(404, "Task not found");
  }

  // Kis wajah se blocked hai, aur kaunse tasks iska intezaar kar rahe hain
  const [task] = await withBlockInfo(found);
  task.blocking = await findDependents(task._id)
    .select("title status assignedTo")
    .populate("assignedTo", "username fullName")
    .lean();

  task.submissionCount = task.submissions.length;
  task.hasPendingSubmission = Boolean(findPendingSubmission(task));
  task.reopens = await withNames(task.reopens, ["reopenedBy"]);
  task.extensionRequests = await withNames(task.extensionRequests, ["requestedBy", "decidedBy"]);

  if (!canSeeSubmissions(task, user)) {
    task.submissions = [];
    task.extensionRequests = [];
  }

  return task;
};

// Submissions (files, feedback) sirf admin, assigned member ya jisne
// submit kiya usko. Pehle ye check sirf frontend me tha - API seedha
// call karke koi bhi member sabki files ke URL dekh sakta tha.
const canSeeSubmissions = (task, user) => {
  const userId = user._id.toString();
  return (
    user.role === UserRolesEnum.ADMIN ||
    task.assignedTo?._id?.toString() === userId ||
    task.submissions.some((s) => s.submittedBy?._id?.toString() === userId)
  );
};

// List ke andar ki user ids ki jagah naam aur photo (ek hi query me)
const withNames = async (items, fields) => {
  if (!items.length) return items;

  const ids = items.flatMap((item) => fields.map((field) => item[field])).filter(Boolean);
  const users = await User.find({ _id: { $in: ids } })
    .select("username fullName avatar")
    .lean();
  const byId = new Map(users.map((u) => [u._id.toString(), u]));

  return items.map((item) => ({
    ...item,
    ...Object.fromEntries(fields.map((f) => [f, byId.get(item[f]?.toString()) || null])),
  }));
};

// ==========================================================
// Create
// ==========================================================
export const createTask = async ({ projectId, user, input, uploads }) => {
  try {
    const { status, assignedTo } = input;
    const title = input.title?.trim();

    if (!title) {
      throw new ApiError(400, "Title is required");
    }
    assertInitialStatus(status);

    const project = await Project.findById(projectId);
    if (!project) {
      throw new ApiError(404, "Project not found");
    }

    // links FormData me JSON string ban ke aate hain
    const links = normalizeLinks(
      parseJSONField(input.links, "links"),
      user._id,
    );
    if (assignedTo) await assertProjectMember(projectId, assignedTo);

    const blockerReason = cleanBlockerReason(input.blockerReason);
    const dependencies =
      parseJSONField(input.dependencies, "dependencies") ?? [];
    const blocking = parseJSONField(input.blocking, "blocking tasks") ?? [];

    // Upload lock ke bahar: ek badi file baaki logon ko na roke
    const attachments = await uploads.save();

    // Id pehle se bana lete hain, taaki circular check me naya task bhi shaamil ho
    const taskId = new mongoose.Types.ObjectId();

    const { task, plan } = await withProjectLock(projectId, async () => {
      const plan = await planDependencies({
        projectId,
        task: { _id: taskId, title, status: TaskStatusEnum.TODO },
        dependencies,
        blocking,
      });

      if (status === TaskStatusEnum.IN_PROGRESS) {
        assertNotBlocked(
          { title },
          {
            isBlocked: plan.openTitles.length > 0 || Boolean(blockerReason),
            blockedBy: plan.openTitles.map((t) => ({ title: t })),
            blockerReason,
          },
        );
      }

      const task = await Task.create({
        _id: taskId,
        dependencies: plan.dependencies,
        blockerReason,
        title,
        description: input.description,
        project: projectId,
        assignedTo: assignedTo || undefined,
        status: status || undefined,
        assignedBy: user._id,
        attachments,
        links,
        priority: input.priority || undefined,
        dueDate: input.dueDate || undefined,
      });
      await saveBlocking(taskId, plan);
      return { task, plan };
    });

    await task.populate("assignedTo", "avatar username fullName");
    const listTask = await toListTask(task);

    if (assignedTo && assignedTo.toString() !== user._id.toString()) {
      await notifyAssigned(
        task,
        assignedTo,
        listTask.isBlocked
          ? " It is blocked for now, we will tell you when you can start."
          : "",
      );
    }

    // Project ke sab members ki list real-time update ho
    await emitToProjectMembers(projectId, "task-created", listTask);

    // Jin tasks ko ye rok raha hai
    await announceBlocked(plan.addBlocking, `waiting for "${task.title}"`, {
      exceptUserId: user._id,
    });

    await logTaskActivity(
      task,
      user,
      "TASK_CREATED",
      `${user.username} created task "${task.title}"`,
    );

    return listTask;
  } catch (error) {
    // Task nahi bana to upload ho chuki files bhi hata do
    await uploads.discard();
    throw error;
  }
};

// ==========================================================
// Delete
// ==========================================================
export const deleteTask = async ({ projectId, taskId, user }) => {
  const task = await findTaskToManage(taskId, projectId);

  // Iska intezaar karne wale tasks (complete tha to wo pehle se khule the)
  const waitingIds = await dependentIdsOf(task._id);
  const wasCompleted = task.status === TaskStatusEnum.COMPLETED;

  // Attachments + submissions ki saari files (local ya Cloudinary)
  await deleteStoredFiles([
    ...(task.attachments || []),
    ...(task.submissions || []).flatMap((submission) => submission.files || []),
  ]);

  await Promise.all([
    Task.findByIdAndDelete(taskId),
    Subtask.deleteMany({ task: taskId }),
    Comment.deleteMany({ task: taskId }),
    // Delete hue task ka intezaar koi na kare
    Task.updateMany(
      { dependencies: task._id },
      { $pull: { dependencies: task._id }, $inc: { __v: 1 } },
    ),
  ]);

  if (!wasCompleted) {
    await announceUnblocked(waitingIds, `${task.title} was deleted.`);
  }

  // Assigned member ko batao (agar delete karne wala khud wo nahi hai)
  if (task.assignedTo && task.assignedTo.toString() !== user._id.toString()) {
    await notifyDeleted(task, task.assignedTo);
  }

  await emitToProjectMembers(projectId, "task-deleted", {
    taskId: task._id,
    projectId,
  });
  await logTaskActivity(
    task,
    user,
    "TASK_DELETED",
    `${user.username} deleted task "${task.title}"`,
  );
};
