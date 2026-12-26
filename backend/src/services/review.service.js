import { ApiError } from "../utils/api-error.js";
import { applyReview } from "./taskWorkflow.service.js";
import { findTaskInProject, isProjectMember } from "./taskAccess.service.js";
import { SUBMISSION_PEOPLE } from "./submission.service.js";
import {
  announceCompleted,
  broadcastTask,
  logTaskActivity,
  notifyAssigned,
  notifyReviewed,
} from "./taskNotification.service.js";

// ==========================================================
// Admin ka review: approve ya changes maangna
// ==========================================================

export const reviewSubmission = async ({
  projectId,
  taskId,
  user,
  submissionId,
  status,
  feedback,
}) => {
  if (!["approved", "rejected"].includes(status)) {
    throw new ApiError(400, "Status must be approved or rejected");
  }

  const task = await findTaskInProject(taskId, projectId);
  const submission = task.submissions.id(submissionId);

  if (!submission) {
    throw new ApiError(404, "Submission not found");
  }
  if (submission.status !== "pending") {
    throw new ApiError(400, "This submission is already reviewed");
  }

  const cleanFeedback = (feedback || "").toString().trim().slice(0, 2000);
  // Reject karte waqt batana zaroori hai ki kya theek karna hai
  if (status === "rejected" && !cleanFeedback) {
    throw new ApiError(
      400,
      "Please add feedback so the member knows what to fix",
    );
  }

  const submitterIsMember = await isProjectMember(
    projectId,
    submission.submittedBy,
  );

  applyReview(task, submission, {
    status,
    feedback: cleanFeedback,
    reviewerId: user._id,
  });

  // Submit karne wala project chhod chuka hai aur changes chahiye:
  // ab kaam us member ko jaayega jise hataate waqt chuna gaya tha
  let handedOverTo = null;
  if (status === "rejected" && !submitterIsMember) {
    const next = task.handoverTo;
    handedOverTo =
      next && (await isProjectMember(projectId, next)) ? next : null;
    task.assignedTo = handedOverTo;
  }
  task.handoverTo = null;

  await task.save();
  await task.populate(SUBMISSION_PEOPLE);

  // Status badla (Completed / In Progress) - sabke Kanban / list update ho
  await broadcastTask(task);

  if (submitterIsMember) {
    await notifyReviewed(task, submission);
  } else if (handedOverTo && handedOverTo.toString() !== user._id.toString()) {
    await notifyAssigned(
      task,
      handedOverTo,
      ` Changes requested: ${submission.feedback.slice(0, 120)}`,
    );
  }

  await logTaskActivity(
    task,
    user,
    "TASK_REVIEWED",
    `${user.username} ${status} task "${task.title}"`,
  );

  // Complete ho gaya: iska intezaar karne walon ko "You can now start"
  if (status === "approved") await announceCompleted(task);

  return task;
};
