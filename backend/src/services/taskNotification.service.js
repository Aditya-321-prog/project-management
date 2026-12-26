import { ProjectMember } from "../models/projectmember.models.js";
import { Notification } from "../models/notification.models.js";
import { Task } from "../models/task.models.js";
import { getIO } from "../socket/socket.js";
import { logActivity } from "../utils/logActivity.js";
import { getAdminIds, pickReviewers } from "../utils/projectAdmins.js";
import { dueDateKey } from "../utils/date.js";
import { TaskStatusEnum } from "../utils/constants.js";
import {
  STATUS_LABELS,
  findPendingSubmission,
} from "./taskWorkflow.service.js";
import { isProjectMember } from "./taskAccess.service.js";
import { findDependents, withBlockInfo } from "./dependency.service.js";

// ==========================================================
// Task badalne par sabko batana: live cards (Socket.IO) + notifications + activity
//
// Har notification ka text isi file me hai. Message badalna ho to yahin badlo.
// ==========================================================

const { TODO, IN_PROGRESS } = TaskStatusEnum;

/**
 * List / Kanban ke liye tasks: submissions ki files aur feedback sab members ko
 * nahi jaate, bas itna ki review baaki hai ya nahi. Saath me blocked ki jaankari.
 * Extension requests ki wajah bhi personal hai, wo task page par hi dikhti hai.
 */
export const toListTasks = (tasks) =>
  withBlockInfo(
    tasks.map((task) => {
      const { submissions = [], extensionRequests = [], ...rest } =
        typeof task.toObject === "function" ? task.toObject() : task;
      return {
        ...rest,
        hasPendingSubmission: Boolean(findPendingSubmission({ submissions })),
        hasPendingExtension: extensionRequests.some((r) => r.status === "pending"),
      };
    }),
  );

export const toListTask = async (task) => (await toListTasks([task]))[0];

export const sendNotification = async (recipient, { title, message }) => {
  const notification = await Notification.create({
    recipient,
    title,
    message,
    type: "task",
  });
  getIO().to(recipient.toString()).emit("new-notification", notification);
};

// Project ke sab members ko socket event
export const emitToProjectMembers = async (projectId, event, payload) => {
  const members = await ProjectMember.find({ project: projectId })
    .select("user")
    .lean();
  for (const member of members) {
    getIO().to(member.user.toString()).emit(event, payload);
  }
};

export const broadcastTask = async (task) =>
  emitToProjectMembers(task.project, "task-updated", await toListTask(task));

const sameId = (a, b) => a?.toString() === b?.toString();

export const logTaskActivity = (task, user, action, description) =>
  logActivity({
    project: task.project,
    user: user._id,
    action,
    entityType: "task",
    entityId: task._id,
    description,
  });

// ==========================================================
// Ek-ek notification
// ==========================================================

export const notifyAssigned = (task, userId, extra = "") =>
  sendNotification(userId, {
    title: "New Task Assigned",
    message: `You have been assigned task "${task.title}".${extra}`,
  });

export const notifyUpdated = (task, userId, extra = "") =>
  sendNotification(userId, {
    title: "Task Updated",
    message: `Task "${task.title}" has been updated.${extra}`,
  });

export const notifyDeleted = (task, userId) =>
  sendNotification(userId, {
    title: "Task Deleted",
    message: `Task "${task.title}" has been deleted.`,
  });

export const notifyStatusChanged = (task, userId, byUser) =>
  sendNotification(userId, {
    title: "Task Status Changed",
    message: `${byUser.username} moved "${task.title}" to ${STATUS_LABELS[task.status]}.`,
  });

export const notifyReopened = (task, userId, byUser, reason) =>
  sendNotification(userId, {
    title: "Task Reopened",
    message: `${byUser.username} reopened "${task.title}": ${reason.slice(0, 120)}`,
  });

export const notifyReviewed = async (task, submission) => {
  const approved = submission.status === "approved";
  const userId = submission.submittedBy._id || submission.submittedBy;

  getIO()
    .to(userId.toString())
    .emit("task-reviewed", await toListTask(task));
  await sendNotification(userId, {
    title: approved ? "Task Approved" : "Task Rejected",
    message: approved
      ? `Your submission for "${task.title}" has been approved.`
      : `Changes requested on "${task.title}": ${submission.feedback.slice(0, 120)}`,
  });
};

// Review / madad karne wale admins: task dene wala, wo na ho to baaki admins
const adminsFor = async (task, user) =>
  pickReviewers(await getAdminIds(task.project), {
    assignedBy: task.assignedBy?._id || task.assignedBy,
    submittedBy: user._id,
  });

export const notifySubmitted = async (task, byUser) => {
  for (const adminId of await adminsFor(task, byUser)) {
    getIO()
      .to(adminId)
      .emit("task-submitted", await toListTask(task));
    if (sameId(adminId, byUser._id)) continue;
    await sendNotification(adminId, {
      title: "Task Submitted",
      message: `${byUser.username} submitted "${task.title}".`,
    });
  }
};

// Member atka hua hai: task dene wale admin ko batao, wahi madad kar sakta hai
export const notifyMemberBlocked = async (task, byUser, reason) => {
  for (const adminId of await adminsFor(task, byUser)) {
    if (sameId(adminId, byUser._id)) continue;
    await sendNotification(adminId, {
      title: "Task Blocked",
      message: `${byUser.username} is blocked on "${task.title}": ${reason.slice(0, 200)}`,
    });
  }
};

// ---------- Deadline extension ----------

// Date -> "26 Dec 2026"
export const prettyDay = (date) =>
  new Date(dueDateKey(date)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export const notifyExtensionRequested = async (task, byUser, request) => {
  for (const adminId of await adminsFor(task, byUser)) {
    if (sameId(adminId, byUser._id)) continue;
    await sendNotification(adminId, {
      title: "Deadline Extension Requested",
      message: `${byUser.username} asked to move "${task.title}" from ${prettyDay(request.currentDueDate)} to ${prettyDay(request.requestedDueDate)}: ${request.reason.slice(0, 200)}`,
    });
  }
};

export const notifyExtensionDecision = async (task, byUser, request) => {
  if (sameId(request.requestedBy, byUser._id)) return;
  const note = request.note ? ` Note: ${request.note.slice(0, 200)}` : "";
  await sendNotification(request.requestedBy, {
    title: request.status === "approved" ? "Deadline Extended" : "Extension Rejected",
    message:
      request.status === "approved"
        ? `"${task.title}" is now due on ${prettyDay(request.requestedDueDate)}.${note}`
        : `The deadline of "${task.title}" stays ${prettyDay(task.dueDate)}.${note}`,
  });
};

// ==========================================================
// Doosre tasks par asar (dependencies)
// ==========================================================

export const dependentIdsOf = async (taskId) =>
  (await findDependents(taskId).select("_id").lean()).map((t) => t._id);

/**
 * Ye tasks shayad abhi unblock hue hain: card refresh karo, aur jo sach me
 * khul gaya uske member ko batao. headline = "Login API is complete."
 *
 * Do dependencies me se ek hi complete hui ho to sirf card badalta hai,
 * notification tab jaati hai jab aakhri rukawat hate.
 */
export const announceUnblocked = async (taskIds, headline) => {
  if (!taskIds.length) return;

  const tasks = await Task.find({ _id: { $in: taskIds } }).populate(
    "assignedTo",
    "avatar username fullName",
  );
  const infos = await toListTasks(tasks);

  for (const [i, task] of tasks.entries()) {
    const info = infos[i];
    const ready = !info.isBlocked && [TODO, IN_PROGRESS].includes(task.status);

    if (ready) {
      // Kab khula: on-time ka hisaab isi se fair rehta hai. Reminder bhi naye sire se.
      await Task.updateOne(
        { _id: task._id },
        {
          $set: {
            unblockedAt: new Date(),
            "reminders.dueSoonFor": null,
            "reminders.overdueFor": null,
          },
        },
      );

      const userId = task.assignedTo?._id;
      if (userId && (await isProjectMember(task.project, userId))) {
        const verb = task.status === TODO ? "start" : "continue";
        await sendNotification(userId, {
          title: "Task Unblocked",
          message: `${headline} You can now ${verb} ${task.title}.`,
        });
      }
    }

    await emitToProjectMembers(task.project, "task-updated", info);
  }
};

// Dependency complete hui -> iska intezaar karne walon ko batao
export const announceCompleted = async (task) =>
  announceUnblocked(
    await dependentIdsOf(task._id),
    `${task.title} is complete.`,
  );

// Ye tasks (dobara) blocked ho gaye: card refresh + member ko batao
export const announceBlocked = async (
  taskIds,
  reasonText,
  { exceptUserId } = {},
) => {
  if (!taskIds.length) return;

  const tasks = await Task.find({ _id: { $in: taskIds } }).populate(
    "assignedTo",
    "avatar username fullName",
  );
  const infos = await toListTasks(tasks);

  for (const [i, task] of tasks.entries()) {
    const userId = task.assignedTo?._id;
    if (
      infos[i].isBlocked &&
      userId &&
      userId.toString() !== exceptUserId?.toString() &&
      (await isProjectMember(task.project, userId))
    ) {
      await sendNotification(userId, {
        title: "Task Blocked",
        message: `${task.title} is blocked: ${reasonText}`,
      });
    }
    await emitToProjectMembers(task.project, "task-updated", infos[i]);
  }
};

// Sirf cards refresh (koi notification nahi)
export const refreshTasks = async (taskIds) => {
  if (!taskIds.length) return;
  const tasks = await Task.find({ _id: { $in: taskIds } }).populate(
    "assignedTo",
    "avatar username fullName",
  );
  for (const info of await toListTasks(tasks)) {
    await emitToProjectMembers(info.project, "task-updated", info);
  }
};
