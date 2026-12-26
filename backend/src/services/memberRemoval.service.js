import { Task } from "../models/task.models.js";
import { TaskStatusEnum } from "../utils/constants.js";
import { cancelPendingSubmissions } from "./taskWorkflow.service.js";

// ==========================================================
// Member hatate waqt uske tasks ka kya hoga
//
//   Active (submit nahi hua)  -> naye member ko, ya unassigned
//   Review me atka submission -> "review": admin pehle review kare (default)
//                                "reassign": submission band, task naye member ko
//   Completed                 -> usi ke naam par (history), jab tak admin mana na kare
// ==========================================================

export const PENDING_ACTIONS = ["review", "reassign"];

const { COMPLETED, IN_PROGRESS } = TaskStatusEnum;

const baseOf = (projectId, userId) => ({ project: projectId, assignedTo: userId });

const PENDING = { status: { $ne: COMPLETED }, "submissions.status": "pending" };
const ACTIVE = { status: { $ne: COMPLETED }, "submissions.status": { $ne: "pending" } };

// Popup me dikhane ke liye ginti
export const getRemovalPreview = async (projectId, userId) => {
  const base = baseOf(projectId, userId);

  const [active, completed, pendingTasks] = await Promise.all([
    Task.countDocuments({ ...base, ...ACTIVE }),
    Task.countDocuments({ ...base, status: COMPLETED }),
    Task.find({ ...base, ...PENDING })
      .select("title dueDate submissions.status submissions.submittedAt")
      .lean(),
  ]);

  return {
    // Pending wale bhi "active" hain, bas unka faisla alag hota hai
    activeTasks: active + pendingTasks.length,
    completedTasks: completed,
    pendingSubmissions: pendingTasks.map((t) => ({
      taskId: t._id,
      title: t.title,
      submittedAt: t.submissions.find((s) => s.status === "pending").submittedAt,
    })),
  };
};

export const handOverTasks = async (
  projectId,
  userId,
  { reassignTo = null, pendingAction = "review", preserveCompleted = true, actorId },
) => {
  const base = baseOf(projectId, userId);

  // Uski deadline extension requests ab bemaani hain. updateMany me pre-save hook
  // nahi chalta, isliye yahin band karte hain (list se alag query, kyunki purane
  // tasks me extensionRequests field hoti hi nahi).
  await Task.updateMany(
    { ...base, ...ACTIVE, "extensionRequests.status": "pending" },
    {
      $set: {
        "extensionRequests.$[open].status": "cancelled",
        "extensionRequests.$[open].decidedAt": new Date(),
      },
      $inc: { __v: 1 },
    },
    { arrayFilters: [{ "open.status": "pending" }] },
  );

  // Naye member ko deadline reminder fir se jaana chahiye.
  // updateMany save() se nahi guzarta, isliye version (__v) khud badhate hain.
  const active = await Task.updateMany(
    { ...base, ...ACTIVE },
    {
      $set: {
        assignedTo: reassignTo,
        assignedAt: reassignTo ? new Date() : null,
        "reminders.dueSoonFor": null,
        "reminders.overdueFor": null,
      },
      $inc: { __v: 1 },
    },
  );

  let pendingKept = 0;
  let pendingReassigned = 0;

  if (pendingAction === "review") {
    // Task abhi usi ke naam par rahega jisne kaam kiya. Approve -> uske naam
    // complete. Changes chahiye -> handoverTo wale member ko.
    const kept = await Task.updateMany(
      { ...base, ...PENDING },
      { $set: { handoverTo: reassignTo }, $inc: { __v: 1 } },
    );
    pendingKept = kept.modifiedCount;
  } else {
    const tasks = await Task.find({ ...base, ...PENDING });
    for (const task of tasks) {
      cancelPendingSubmissions(task, {
        userId: actorId,
        reason: "Closed because the member was removed from the project",
      });
      task.status = IN_PROGRESS;
      task.assignedTo = reassignTo;
      task.set("reminders", {
        dueSoonFor: null,
        overdueFor: null,
        reviewFor: null,
        reviewSentAt: null,
      });
      await task.save();
      pendingReassigned += 1;
    }
  }

  if (!preserveCompleted) {
    await Task.updateMany(
      { ...base, status: COMPLETED },
      { $set: { assignedTo: null }, $inc: { __v: 1 } },
    );
  }

  return { movedTasks: active.modifiedCount + pendingReassigned, pendingKept, pendingReassigned };
};
