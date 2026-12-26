import mongoose from "mongoose";
import { Task } from "../models/task.models.js";
import { User } from "../models/user.models.js";
import { ApiError } from "../utils/api-error.js";
import {
  compareSubmissions,
  publicFile,
  publicLink,
} from "../utils/submissionCompare.js";
import { normalizeLinks, parseJSONField } from "../utils/taskInput.js";
import { applySubmission, assertCanSubmit } from "./taskWorkflow.service.js";
import { getBlockInfo } from "./dependency.service.js";
import { actorOn, findTaskInProject } from "./taskAccess.service.js";
import {
  broadcastTask,
  logTaskActivity,
  notifySubmitted,
} from "./taskNotification.service.js";

// ==========================================================
// Member ka kaam submit karna, aur do submissions compare karna
// ==========================================================

const PERSON = "username fullName avatar";

// Submit aur Review ke jawab me jaane wale users
export const SUBMISSION_PEOPLE = [
  { path: "assignedTo", select: PERSON },
  { path: "assignedBy", select: PERSON },
  { path: "submissions.submittedBy", select: PERSON },
  { path: "submissions.reviewedBy", select: PERSON },
];

export const submitWork = async ({
  projectId,
  taskId,
  user,
  input,
  uploads,
}) => {
  try {
    const task = await findTaskInProject(taskId, projectId);

    if (!actorOn(task, user).isAssignee) {
      throw new ApiError(403, "Only assigned member can submit this task");
    }

    // Files upload karne se pehle hi check (bekaar upload na ho)
    assertCanSubmit(task, await getBlockInfo(task));

    // Files ya links - kam se kam ek to ho
    const links = normalizeLinks(parseJSONField(input.links, "links"), user._id)
      .slice(0, 10)
      .map(({ title, url }) => ({ title, url }));

    if (!uploads.count && !links.length) {
      throw new ApiError(400, "Please add at least one file or link");
    }

    const files = await uploads.save("task-submissions");

    applySubmission(task, {
      submittedBy: user._id,
      note: (input.note || "").toString().trim().slice(0, 1000),
      links,
      files: files.map(({ uploadedBy, ...file }) => file),
    });

    await task.save();
    await task.populate(SUBMISSION_PEOPLE);

    await notifySubmitted(task, user);
    // Status "In Review" ho gaya - sabke Kanban / list update ho
    await broadcastTask(task);
    await logTaskActivity(
      task,
      user,
      "TASK_SUBMITTED",
      `${user.username} submitted task "${task.title}"`,
    );

    return task;
  } catch (error) {
    await uploads.discard();
    throw error;
  }
};

// ==========================================
// Do submissions compare karna
//
// from / to na do to: to = latest, from = usse pichla attempt.
// Galat order me do (naya -> purana) to apne aap seedha kar dete hain,
// taaki "added / removed" hamesha purane se naye ki taraf ho.
// ==========================================
export const compareAttempts = async ({ projectId, taskId, from, to }) => {
  if (!mongoose.isValidObjectId(taskId)) {
    throw new ApiError(400, "Invalid task id");
  }

  // project bhi filter me - doosre project ka task nahi khulega (IDOR)
  // .select + .lean -> sirf zaroori fields, plain object (fast)
  const task = await Task.findOne({ _id: taskId, project: projectId })
    .select("title submissions")
    .lean();

  if (!task) {
    throw new ApiError(404, "Task not found");
  }

  // Array me push hote hain to order pehle se purane -> naye hai,
  // phir bhi time se sort (data kabhi manually badla ho to bhi sahi)
  const ordered = [...(task.submissions || [])].sort(
    (a, b) => new Date(a.submittedAt) - new Date(b.submittedAt),
  );

  if (ordered.length < 2) {
    throw new ApiError(
      400,
      "Compare karne ke liye kam se kam 2 submissions chahiye",
    );
  }

  const { fromIndex, toIndex, swapped } = pickAttempts(ordered, from, to);
  const older = ordered[fromIndex];
  const newer = ordered[toIndex];

  // Sirf in 2 submissions ke users - ek hi query me ($in)
  const userIds = [
    older.submittedBy,
    older.reviewedBy,
    newer.submittedBy,
    newer.reviewedBy,
  ].filter(Boolean);
  const users = await User.find({ _id: { $in: userIds } })
    .select(PERSON)
    .lean();
  const userById = new Map(users.map((u) => [u._id.toString(), u]));
  const userOf = (id) => (id ? userById.get(id.toString()) || null : null);

  const shape = (submission, index) => ({
    _id: submission._id,
    attempt: index + 1,
    status: submission.status,
    note: submission.note || "",
    feedback: submission.feedback || "",
    submittedAt: submission.submittedAt,
    reviewedAt: submission.reviewedAt || null,
    submittedBy: userOf(submission.submittedBy),
    reviewedBy: userOf(submission.reviewedBy),
    files: (submission.files || []).map(publicFile),
    links: (submission.links || []).map(publicLink),
  });

  return {
    task: { _id: task._id, title: task.title, totalAttempts: ordered.length },
    from: shape(older, fromIndex),
    to: shape(newer, toIndex),
    swapped,
    diff: compareSubmissions(older, newer),
  };
};

// from / to ids -> array me kaunse number par hain
const pickAttempts = (ordered, from, to) => {
  const indexOf = (id, label) => {
    if (!mongoose.isValidObjectId(id)) {
      throw new ApiError(400, `Invalid ${label} submission id`);
    }
    const index = ordered.findIndex((s) => s._id.toString() === id.toString());
    if (index === -1) {
      throw new ApiError(404, `${label} submission not found in this task`);
    }
    return index;
  };

  const toIndex = to ? indexOf(to, "to") : ordered.length - 1;
  const fromIndex = from ? indexOf(from, "from") : toIndex - 1;

  if (fromIndex < 0) {
    throw new ApiError(
      400,
      "Ye pehla attempt hai - isse pehle koi submission nahi hai",
    );
  }
  if (fromIndex === toIndex) {
    throw new ApiError(400, "Compare ke liye do alag submissions choose karo");
  }

  return fromIndex > toIndex
    ? { fromIndex: toIndex, toIndex: fromIndex, swapped: true }
    : { fromIndex, toIndex, swapped: false };
};
