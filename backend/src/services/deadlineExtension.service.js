import { ApiError } from "../utils/api-error.js";
import { TaskStatusEnum } from "../utils/constants.js";
import { DAY_MS, dueDateKey, localDateKey } from "../utils/date.js";
import { currentCycleOf, cycleOf } from "./taskWorkflow.service.js";
import { actorOn, findTaskInProject, isProjectMember } from "./taskAccess.service.js";
import {
  broadcastTask,
  logTaskActivity,
  notifyExtensionDecision,
  notifyExtensionRequested,
  prettyDay,
} from "./taskNotification.service.js";

// ==========================================================
// Deadline badhane ki request
//
//   member request bhejta hai -> admin approve / reject karta hai
//
// Har request task.extensionRequests me hamesha rehti hai (history).
// Pehli approval par purani deadline task.originalDueDate me save ho jaati hai
// aur phir kabhi nahi badalti, chahe deadline kitni bhi baar badhe.
//
// Pending request apne aap band hoti hai jab uska matlab na rahe: task complete
// ho jaaye, kisi aur ko chala jaaye, ya admin khud deadline badal de
// (task.closePendingExtension - task.models.js).
// ==========================================================

const { TODO, IN_PROGRESS, COMPLETED } = TaskStatusEnum;
const MAX_DAYS = 365;

export const findPendingExtension = (task) =>
  (task.extensionRequests || []).find((r) => r.status === "pending") || null;

const cleanText = (value, max) => (value || "").toString().trim().slice(0, max);

// "2026-12-26" -> us din ki UTC midnight (dueDate bhi isi tarah save hoti hai)
const parseDay = (value) => {
  const text = typeof value === "string" ? value.slice(0, 10) : "";
  const date = new Date(text);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(date.getTime())) {
    throw new ApiError(400, "Please choose a valid date");
  }
  return date;
};

// ---------- Rules ----------
const assertCanRequest = (task, { isAssignee }, requested) => {
  if (!isAssignee) {
    throw new ApiError(403, "Only the assigned member can ask for more time");
  }
  if (![TODO, IN_PROGRESS].includes(task.status)) {
    throw new ApiError(400, "You can only ask for more time before submitting the work");
  }
  if (!task.dueDate) {
    throw new ApiError(400, "This task has no deadline to extend");
  }
  if (findPendingExtension(task)) {
    throw new ApiError(400, "Your previous request is still waiting for a decision");
  }

  const key = dueDateKey(requested);
  if (key <= dueDateKey(task.dueDate)) {
    throw new ApiError(400, "The new date must be after the current deadline");
  }
  if (key < localDateKey()) {
    throw new ApiError(400, "The new date cannot be in the past");
  }
  if (requested - task.dueDate > MAX_DAYS * DAY_MS) {
    throw new ApiError(400, `You can ask for at most ${MAX_DAYS} extra days`);
  }
};

// ---------- Member: request ----------
export const requestExtension = async ({ projectId, taskId, user, requestedDueDate, reason }) => {
  const task = await findTaskInProject(taskId, projectId);
  const requested = parseDay(requestedDueDate);
  assertCanRequest(task, actorOn(task, user), requested);

  const cleanReason = cleanText(reason, 500);
  if (!cleanReason) {
    throw new ApiError(400, "Please write why you need more time");
  }

  task.extensionRequests.push({
    requestedBy: user._id,
    currentDueDate: task.dueDate,
    requestedDueDate: requested,
    reason: cleanReason,
  });
  await task.save();
  const request = findPendingExtension(task);

  await notifyExtensionRequested(task, user, request);
  await broadcastTask(task);
  await logTaskActivity(
    task,
    user,
    "EXTENSION_REQUESTED",
    `${user.username} asked to move the deadline of "${task.title}" from ${prettyDay(request.currentDueDate)} to ${prettyDay(requested)}: ${cleanReason.slice(0, 200)}`,
  );

  return request;
};

// ---------- Admin: approve / reject ----------
export const decideExtension = async ({ projectId, taskId, requestId, user, status, note }) => {
  if (!["approved", "rejected"].includes(status)) {
    throw new ApiError(400, "Status must be approved or rejected");
  }

  const task = await findTaskInProject(taskId, projectId);
  const request = findRequest(task, requestId);

  request.status = status;
  request.note = cleanText(note, 500);
  request.decidedBy = user._id;
  request.decidedAt = new Date();
  if (status === "approved") moveDeadline(task, request);

  // Deadline badli (ya pakki rahi) -> reminder naye sire se
  task.set("reminders.dueSoonFor", null);
  task.set("reminders.overdueFor", null);
  await task.save();

  if (await isProjectMember(projectId, request.requestedBy)) {
    await notifyExtensionDecision(task, user, request);
  }
  await broadcastTask(task);
  await logTaskActivity(
    task,
    user,
    status === "approved" ? "EXTENSION_APPROVED" : "EXTENSION_REJECTED",
    status === "approved"
      ? `${user.username} extended the deadline of "${task.title}" from ${prettyDay(request.currentDueDate)} to ${prettyDay(request.requestedDueDate)}`
      : `${user.username} rejected the deadline extension for "${task.title}"${request.note ? `: ${request.note.slice(0, 200)}` : ""}`,
  );

  return request;
};

const findRequest = (task, requestId) => {
  const request = (task.extensionRequests || []).find((r) => r._id.toString() === requestId);
  if (!request) throw new ApiError(404, "Extension request not found");
  if (request.status !== "pending") {
    throw new ApiError(400, "This request is already closed");
  }
  if (task.status === COMPLETED) {
    throw new ApiError(400, "This task is already completed");
  }
  return request;
};

const moveDeadline = (task, request) => {
  if (!task.originalDueDate) task.originalDueDate = task.dueDate;
  task.dueDate = request.requestedDueDate;

  // Admin ne der se jawab diya aur member itne me submit kar chuka: us submission
  // par bhi nayi deadline lage, warna approve hone ke baad bhi wo "late" ginta
  const cycle = currentCycleOf(task);
  for (const submission of task.submissions) {
    const sameDeadline =
      submission.dueDate?.getTime() === request.currentDueDate.getTime() &&
      submission.submittedAt > request.createdAt;
    if (cycleOf(submission) === cycle && sameDeadline) {
      submission.dueDate = request.requestedDueDate;
    }
  }
};

// ---------- Member: apni request wapas lena ----------
export const withdrawExtension = async ({ projectId, taskId, requestId, user }) => {
  const task = await findTaskInProject(taskId, projectId);
  const request = findRequest(task, requestId);
  if (request.requestedBy.toString() !== user._id.toString()) {
    throw new ApiError(403, "You can only withdraw your own request");
  }

  request.status = "cancelled";
  request.decidedAt = new Date();
  await task.save();

  await broadcastTask(task);
  await logTaskActivity(
    task,
    user,
    "EXTENSION_WITHDRAWN",
    `${user.username} withdrew the deadline extension request for "${task.title}"`,
  );
  return request;
};
