import { ApiResponse } from "../utils/api-response.js";
import { asyncHandler } from "../utils/async-handler.js";
import { uploadsOf } from "../utils/taskInput.js";
import * as taskService from "../services/task.service.js";
import * as taskUpdateService from "../services/taskUpdate.service.js";
import * as taskStatusService from "../services/taskStatus.service.js";
import * as submissionService from "../services/submission.service.js";
import * as extensionService from "../services/deadlineExtension.service.js";
import * as reviewService from "../services/review.service.js";
import * as subtaskService from "../services/subtask.service.js";
import * as myTasksService from "../services/myTasks.service.js";

// ==========================================================
// Task controllers: sirf HTTP ka kaam
//   request se data nikaalo -> service ko do -> jawab bhejo
// Business logic yahan mat likhna, wo services/ me hai.
// ==========================================================

const send = (res, status, data, message) =>
  res.status(status).json(new ApiResponse(status, data, message));

// Har service ko ye teen cheezein chahiye
const contextOf = (req) => ({
  projectId: req.params.projectId,
  taskId: req.params.taskId,
  user: req.user,
});

// ---------- Tasks ----------

const getTasks = asyncHandler(async (req, res) => {
  const tasks = await taskService.listProjectTasks(req.params.projectId);
  return send(res, 200, tasks, "Task fetched successfully");
});

const getTaskById = asyncHandler(async (req, res) => {
  const task = await taskService.getTaskDetails(contextOf(req));
  return send(res, 200, task, "Task fetched successfully");
});

const createTask = asyncHandler(async (req, res) => {
  const task = await taskService.createTask({
    ...contextOf(req),
    input: req.body,
    uploads: uploadsOf(req),
  });
  return send(res, 201, task, "Task created successfully");
});

const updateTask = asyncHandler(async (req, res) => {
  const task = await taskUpdateService.updateTask({
    ...contextOf(req),
    input: req.body,
    uploads: uploadsOf(req),
  });
  return send(res, 200, task, "Task updated successfully");
});

const deleteTask = asyncHandler(async (req, res) => {
  await taskService.deleteTask(contextOf(req));
  return send(res, 200, {}, "Task deleted successfully");
});

// ---------- My Tasks ----------
// GET /tasks/my?scope=assigned|created&view=active&status=&priority=&project=
//               &assignee=&search=&sortBy=smart&limit=20&cursor=
const getMyTasks = asyncHandler(async (req, res) => {
  const page = await myTasksService.getMyTasksPage(req.user._id, req.query);
  return send(res, 200, page, "My tasks fetched successfully");
});

// GET /tasks/my/summary?scope=assigned|created
const getMyTasksCounts = asyncHandler(async (req, res) => {
  const summary = await myTasksService.getMyTasksSummary(
    req.user._id,
    req.query.scope,
  );
  return send(res, 200, summary, "My tasks summary fetched successfully");
});

// ---------- Status ----------

// PATCH /tasks/:projectId/:taskId/status  { status }
const updateTaskStatus = asyncHandler(async (req, res) => {
  const { task, message } = await taskStatusService.moveTask({
    ...contextOf(req),
    status: req.body?.status,
  });
  return send(res, 200, task, message);
});

// PATCH /tasks/:projectId/:taskId/reopen  { reason, dueDate? }
const reopenCompletedTask = asyncHandler(async (req, res) => {
  const { task, message } = await taskStatusService.reopenCompleted({
    ...contextOf(req),
    reason: req.body?.reason,
    dueDate: req.body?.dueDate,
  });
  return send(res, 200, task, message);
});

// PATCH /tasks/:projectId/:taskId/blocker  { reason }   reason khaali = blocker hatao
const updateTaskBlocker = asyncHandler(async (req, res) => {
  const { task, message } = await taskStatusService.setBlocker({
    ...contextOf(req),
    reason: req.body?.reason,
  });
  return send(res, 200, task, message);
});

// ---------- Submit aur review ----------

const submitTask = asyncHandler(async (req, res) => {
  const task = await submissionService.submitWork({
    ...contextOf(req),
    input: req.body,
    uploads: uploadsOf(req),
  });
  return send(res, 200, task, "Task submitted successfully");
});

const reviewTaskSubmission = asyncHandler(async (req, res) => {
  const { submissionId, status, feedback } = req.body;
  const task = await reviewService.reviewSubmission({
    ...contextOf(req),
    submissionId,
    status,
    feedback,
  });
  return send(res, 200, task, "Submission reviewed successfully");
});

// GET /tasks/:projectId/:taskId/submissions/compare?from=<id>&to=<id>
const compareTaskSubmissions = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const result = await submissionService.compareAttempts({
    ...contextOf(req),
    from,
    to,
  });
  return send(res, 200, result, "Submissions compared");
});

// ---------- Deadline extension ----------

// POST /tasks/:projectId/:taskId/extensions  { requestedDueDate, reason }
const requestExtension = asyncHandler(async (req, res) => {
  const request = await extensionService.requestExtension({
    ...contextOf(req),
    requestedDueDate: req.body?.requestedDueDate,
    reason: req.body?.reason,
  });
  return send(res, 201, request, "Extension requested");
});

// PATCH /tasks/:projectId/:taskId/extensions/:requestId  { status, note? }
const decideExtension = asyncHandler(async (req, res) => {
  const request = await extensionService.decideExtension({
    ...contextOf(req),
    requestId: req.params.requestId,
    status: req.body?.status,
    note: req.body?.note,
  });
  return send(res, 200, request, `Extension ${request.status}`);
});

// DELETE /tasks/:projectId/:taskId/extensions/:requestId  (member apni request wapas le)
const withdrawExtension = asyncHandler(async (req, res) => {
  const request = await extensionService.withdrawExtension({
    ...contextOf(req),
    requestId: req.params.requestId,
  });
  return send(res, 200, request, "Extension request withdrawn");
});

// ---------- Checklist (subtasks) ----------

const getSubTasks = asyncHandler(async (req, res) => {
  const subtasks = await subtaskService.listSubtasks(contextOf(req));
  return send(res, 200, subtasks, "Subtasks fetched successfully");
});

const createSubTask = asyncHandler(async (req, res) => {
  const subtask = await subtaskService.createSubtask({
    ...contextOf(req),
    title: req.body.title,
  });
  return send(res, 201, subtask, "Subtask created successfully");
});

const updateSubTask = asyncHandler(async (req, res) => {
  const { title, isCompleted } = req.body;
  const subtask = await subtaskService.updateSubtask({
    ...contextOf(req),
    subTaskId: req.params.subTaskId,
    title,
    isCompleted,
  });
  return send(res, 200, subtask, "Subtask updated successfully");
});

const deleteSubTask = asyncHandler(async (req, res) => {
  await subtaskService.deleteSubtask({
    ...contextOf(req),
    subTaskId: req.params.subTaskId,
  });
  return send(res, 200, {}, "Subtask deleted successfully");
});

export {
  requestExtension,
  decideExtension,
  withdrawExtension,
  getMyTasks,
  getMyTasksCounts,
  reopenCompletedTask,
  updateTaskBlocker,
  updateTaskStatus,
  createSubTask,
  createTask,
  deleteTask,
  deleteSubTask,
  getTaskById,
  getTasks,
  updateSubTask,
  updateTask,
  getSubTasks,
  submitTask,
  reviewTaskSubmission,
  compareTaskSubmissions,
};
