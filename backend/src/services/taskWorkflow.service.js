import { ApiError } from "../utils/api-error.js";
import { TaskStatusEnum } from "../utils/constants.js";

// ==========================================================
// Task workflow - status ke SAARE rules sirf is file me
//
// Kanban, Edit Task, Submit, Review aur Reopen sab yahin se guzarte hain.
// Pehle har controller khud task.status badal deta tha, isliye Kanban aur
// Edit Task ke rules alag-alag the.
//
//   todo <-> in_progress      haath se (admin ya assigned member)
//   ->  in_review             sirf submission se
//   ->  completed             approval se, ya admin seedha (jab kuch pending na ho)
//   completed -> wapas        sirf Reopen se (reason zaroori)
//   blocked task              shuru, submit ya complete nahi hota (sirf Todo par wapas)
//
// Ye functions task ko sirf memory me badalte hain. save() controller karta hai.
// ==========================================================

const { TODO, IN_PROGRESS, IN_REVIEW, COMPLETED } = TaskStatusEnum;

export const STATUS_LABELS = {
  [TODO]: "Todo",
  [IN_PROGRESS]: "In Progress",
  [IN_REVIEW]: "In Review",
  [COMPLETED]: "Completed",
};

const byTime = (a, b) => new Date(a.submittedAt) - new Date(b.submittedAt);

// Purane tasks / submissions me cycle field nahi hai -> pehla cycle maan lo
export const cycleOf = (item) => item?.cycle || 1;
export const currentCycleOf = (task) => task?.currentCycle || 1;

export const findPendingSubmission = (task) =>
  (task.submissions || []).find((s) => s.status === "pending") || null;

// Task ki abhi ki halat ek nazar me
export const getWorkflowState = (task) => {
  const cycle = currentCycleOf(task);
  const inCycle = (task.submissions || []).filter((s) => cycleOf(s) === cycle).sort(byTime);
  const latest = inCycle[inCycle.length - 1] || null;

  return {
    cycle,
    latest,
    pending: findPendingSubmission(task),
    approved: inCycle.find((s) => s.status === "approved") || null,
    // "Changes Requested" alag status nahi hai: In Progress + aakhri submission rejected
    changesRequested: task.status !== COMPLETED && latest?.status === "rejected",
  };
};

// blockInfo = dependency.service.js ka { isBlocked, blockedBy, blockerReason }
const blockedText = (task, { blockedBy = [], blockerReason = "" }) => {
  const parts = [];
  if (blockedBy.length) parts.push(`waiting for ${blockedBy.map((t) => `"${t.title}"`).join(", ")}`);
  if (blockerReason) parts.push(blockerReason);
  return `"${task.title}" is blocked: ${parts.join("; ")}`;
};

export const assertNotBlocked = (task, blockInfo) => {
  if (blockInfo?.isBlocked) throw new ApiError(400, blockedText(task, blockInfo));
};

/**
 * Haath se (Kanban / Edit Task) kaun kis status par le ja sakta hai.
 * Khaali list = task ko abhi haath se move nahi kar sakte.
 */
export const getAllowedStatuses = (task, { isAdmin, isAssignee }, blockInfo) => {
  if (task.status === COMPLETED) return [];
  if (findPendingSubmission(task)) return [];
  if (blockInfo?.isBlocked) return isAdmin || isAssignee ? [TODO] : [];
  if (isAdmin) return [TODO, IN_PROGRESS, COMPLETED];
  if (isAssignee && [TODO, IN_PROGRESS].includes(task.status)) return [TODO, IN_PROGRESS];
  return [];
};

/**
 * Haath se status badalna. Rule toota to saaf message ke saath error.
 * Return: true = status badla, false = pehle se wahi tha
 */
export const changeStatus = (task, nextStatus, actor, blockInfo) => {
  if (task.status === nextStatus) return false;

  if (!actor.isAdmin && !actor.isAssignee) {
    throw new ApiError(403, "Only the assigned member or an admin can move this task");
  }
  if (task.status === COMPLETED) {
    throw new ApiError(400, "This task is completed. An admin has to reopen it with a reason first.");
  }
  if (findPendingSubmission(task)) {
    throw new ApiError(400, "A submission is waiting for review. Approve it or request changes first.");
  }
  if (nextStatus === IN_REVIEW) {
    throw new ApiError(400, "A task moves to In Review only when the assigned member submits work.");
  }
  if (nextStatus !== TODO) assertNotBlocked(task, blockInfo);
  if (!getAllowedStatuses(task, actor, blockInfo).includes(nextStatus)) {
    throw new ApiError(
      403,
      "You can only move tasks between Todo and In Progress. Submit your work for review.",
    );
  }

  task.status = nextStatus;
  return true;
};

// Naya task sirf Todo ya In Progress me ban sakta hai
export const assertInitialStatus = (status) => {
  if (status && ![TODO, IN_PROGRESS].includes(status)) {
    throw new ApiError(400, "A new task can only start in Todo or In Progress");
  }
};

// Review baaki ho to assignee nahi badal sakte (kaam kisi ka, credit kisi aur ko)
export const assertCanReassign = (task) => {
  if (findPendingSubmission(task)) {
    throw new ApiError(400, "Review the pending submission before changing the assignee");
  }
};

export const assertCanSubmit = (task, blockInfo) => {
  if (task.status === COMPLETED) {
    throw new ApiError(400, "Task already completed. Ask an admin to reopen it.");
  }
  if (findPendingSubmission(task)) {
    throw new ApiError(400, "Your previous submission is still under review");
  }
  assertNotBlocked(task, blockInfo);
};

export const applySubmission = (task, submission) => {
  assertCanSubmit(task);

  // Purana data: approved task ko pehle Kanban se wapas khola gaya tha aur
  // member atak gaya tha. Uske liye yahin naya cycle shuru ho jaata hai.
  if (getWorkflowState(task).approved) {
    task.currentCycle = currentCycleOf(task) + 1;
  }

  task.submissions.push({
    ...submission,
    status: "pending",
    cycle: currentCycleOf(task),
    // Submit karte waqt ki deadline. Baad me deadline badle to bhi
    // on-time ka hisaab wahi rahe jo member ko us din dikh raha tha.
    dueDate: task.dueDate || null,
    submittedAt: new Date(),
  });
  task.status = IN_REVIEW;
};

export const applyReview = (task, submission, { status, feedback, reviewerId }) => {
  if (submission.status !== "pending") {
    throw new ApiError(400, "This submission is already reviewed");
  }

  submission.status = status;
  submission.feedback = feedback;
  submission.reviewedBy = reviewerId;
  submission.reviewedAt = new Date();

  if (status === "approved") {
    task.status = COMPLETED;
  } else {
    task.status = IN_PROGRESS;
    // Changes ke baad deadline nikli ho to member ko dobara yaad dilao
    task.set("reminders.overdueFor", null);
  }
};

// Submission band karna (na approve, na reject) - jaise member project se hat gaya
export const cancelPendingSubmissions = (task, { userId, reason }) => {
  let cancelled = 0;
  for (const submission of task.submissions) {
    if (submission.status !== "pending") continue;
    submission.status = "cancelled";
    submission.feedback = reason;
    submission.reviewedBy = userId;
    submission.reviewedAt = new Date();
    cancelled += 1;
  }
  return cancelled;
};

/**
 * Completed task ko dobara kholna: reason zaroori + naya submission cycle.
 * Purani submissions delete nahi hoti, wo purane cycle me history ban jaati hain.
 */
export const reopenTask = (task, { userId, reason, dueDate }) => {
  if (task.status !== COMPLETED) {
    throw new ApiError(400, "Only completed tasks can be reopened");
  }

  const cleanReason = (reason || "").toString().trim();
  if (!cleanReason) {
    throw new ApiError(400, "Please write a reason for reopening this task");
  }

  // Purane data me completed task par bhi pending submission ho sakti hai
  cancelPendingSubmissions(task, { userId, reason: "Closed because the task was reopened" });

  task.currentCycle = currentCycleOf(task) + 1;
  task.reopens.push({
    cycle: task.currentCycle,
    reason: cleanReason.slice(0, 1000),
    reopenedBy: userId,
    reopenedAt: new Date(),
    previousCompletedAt: task.completedAt,
  });
  task.status = task.assignedTo ? IN_PROGRESS : TODO;
  if (dueDate) task.dueDate = dueDate;
  // Naya round, nayi ginti. Purani extensions extensionRequests me rehti hain.
  task.originalDueDate = null;
  task.set("reminders", { dueSoonFor: null, overdueFor: null, reviewFor: null, reviewSentAt: null });
};
