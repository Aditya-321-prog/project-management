import mongoose from "mongoose";
import { Task } from "../models/task.models.js";
import { ApiError } from "../utils/api-error.js";
import { TaskStatusEnum } from "../utils/constants.js";
import { findCycle } from "../utils/taskGraph.js";

// ==========================================================
// Task dependencies aur blockers
//
// Task do wajah se blocked hota hai:
//   1. dependencies me se koi task abhi complete nahi hai  (apne aap khulta hai)
//   2. blockerReason likha hua hai                          (haath se hatana padta hai)
//
// "Blocked" database me save NAHI hota, har baar in dono se nikaalte hain.
// Save karte to dependency complete hone par use bhi update karna yaad rakhna
// padta, aur ek baar bhoole to galat data.
//
// "Blocking tasks" bhi alag save nahi hota: A blocks B == B depends on A.
// ==========================================================

const { TODO, IN_PROGRESS, COMPLETED } = TaskStatusEnum;

const MAX_LINKS = 20;
const MAX_REASON = 500;

const key = (id) => id.toString();

// Sirf in status me "blocked" ka matlab hai. Submit ya complete ho chuka task blocked nahi.
const isWorkable = (task) => [TODO, IN_PROGRESS].includes(task.status);

export const cleanBlockerReason = (value) => {
  if (value !== undefined && value !== null && typeof value !== "string") {
    throw new ApiError(400, "Blocker reason must be text");
  }
  return (value || "").trim().slice(0, MAX_REASON);
};

// ==========================================================
// Padhna: kaunsa task kis wajah se blocked hai
// ==========================================================

/**
 * Plain tasks me blocked ki jaankari jodo.
 * Poori list ke liye sirf EK query (har task ke liye alag nahi).
 *
 *   dependencies: [{ _id, title, status }]
 *   blockedBy:    jo dependencies abhi complete nahi hain
 *   isBlocked:    true / false
 */
export const withBlockInfo = async (tasks) => {
  const ids = [...new Set(tasks.flatMap((t) => (t.dependencies || []).map(key)))];
  const found = ids.length
    ? await Task.find({ _id: { $in: ids } }).select("title status").lean()
    : [];
  const byId = new Map(found.map((t) => [key(t._id), t]));

  return tasks.map((task) => {
    const dependencies = (task.dependencies || []).map((id) => byId.get(key(id))).filter(Boolean);
    const open = dependencies.filter((d) => d.status !== COMPLETED);
    const blockerReason = task.blockerReason || "";
    const workable = isWorkable(task);

    return {
      ...task,
      dependencies,
      blockerReason,
      blockedBy: workable ? open : [],
      isBlocked: workable && (open.length > 0 || Boolean(blockerReason)),
    };
  });
};

// Ek task ke liye. Mongoose document ya plain object dono chalte hain
export const getBlockInfo = async (task) => {
  const [info] = await withBlockInfo([
    {
      status: task.status,
      dependencies: [...(task.dependencies || [])],
      blockerReason: task.blockerReason,
    },
  ]);
  return info;
};

// Is task ka intezaar karne wale tasks
export const findDependents = (taskId) => Task.find({ dependencies: taskId });

// ==========================================================
// Likhna: dependencies badalna
// ==========================================================

// Ek project ki dependencies ek waqt me ek hi request badle. Warna do admins ek
// saath "A depends on B" aur "B depends on A" save kar dete: dono check paas ho
// jaate kyunki dono ne purana data dekha tha.
const queues = new Map();

export const withProjectLock = async (projectId, work) => {
  const id = key(projectId);
  const previous = queues.get(id) || Promise.resolve();
  const run = previous.then(work);
  const settled = run.catch(() => {});
  queues.set(id, settled);
  try {
    return await run;
  } finally {
    if (queues.get(id) === settled) queues.delete(id);
  }
};

const uniqueIds = (value, label) => {
  if (!Array.isArray(value)) throw new ApiError(400, `Invalid ${label}`);
  const ids = [...new Set(value.map((id) => String(id)))];
  if (ids.some((id) => !mongoose.isValidObjectId(id))) throw new ApiError(400, `Invalid ${label}`);
  if (ids.length > MAX_LINKS) throw new ApiError(400, `Max ${MAX_LINKS} tasks allowed in ${label}`);
  return ids;
};

/**
 * Nayi dependencies check karo aur batao kya-kya badlega. Database me kuch nahi likhta.
 * dependencies / blocking undefined = us cheez ko mat chhedo.
 * Hamesha withProjectLock ke andar chalao.
 */
export const planDependencies = async ({ projectId, task, dependencies, blocking }) => {
  const taskId = key(task._id);
  const projectTasks = await Task.find({ project: projectId })
    .select("title status dependencies")
    .lean();
  const byId = new Map(projectTasks.map((t) => [key(t._id), t]));

  const currentDeps = (task.dependencies || []).map(key).filter((id) => byId.has(id));
  const currentBlocking = projectTasks
    .filter((t) => (t.dependencies || []).some((id) => key(id) === taskId))
    .map((t) => key(t._id));

  const nextDeps = dependencies === undefined ? currentDeps : uniqueIds(dependencies, "dependencies");
  const nextBlocking = blocking === undefined ? currentBlocking : uniqueIds(blocking, "blocking tasks");

  const added = nextDeps.filter((id) => !currentDeps.includes(id));
  const addBlocking = nextBlocking.filter((id) => !currentBlocking.includes(id));
  const removeBlocking = currentBlocking.filter((id) => !nextBlocking.includes(id));

  for (const id of [...added, ...addBlocking]) {
    if (id === taskId) throw new ApiError(400, "A task cannot depend on itself");
    // Doosre project ka task yahan mil hi nahi sakta
    if (!byId.has(id)) throw new ApiError(400, "Dependencies must be tasks of this project");
  }

  // Jiska kaam submit / complete ho chuka use ab rokne ka matlab nahi
  if (added.length && !isWorkable(task)) {
    throw new ApiError(400, "Dependencies can only be added while the task is in Todo or In Progress");
  }
  for (const id of addBlocking) {
    const target = byId.get(id);
    if (!isWorkable(target)) {
      throw new ApiError(400, `"${target.title}" is already submitted or completed, it cannot be blocked`);
    }
    if ((target.dependencies || []).length >= MAX_LINKS) {
      throw new ApiError(400, `"${target.title}" already has ${MAX_LINKS} dependencies`);
    }
  }

  // ---------- Circular dependency ----------
  // Pehle memory me naya graph banao, chakkar na ho tabhi save karenge.
  // Har nayi line isi task se judi hai, isliye isi task se DFS kaafi hai.
  const graph = new Map(
    projectTasks.map((t) => [key(t._id), (t.dependencies || []).map(key)]),
  );
  graph.set(taskId, nextDeps);
  for (const id of addBlocking) graph.set(id, [...graph.get(id), taskId]);
  for (const id of removeBlocking) graph.set(id, graph.get(id).filter((dep) => dep !== taskId));

  if (added.length || addBlocking.length) {
    const cycle = findCycle(graph, taskId);
    if (cycle) {
      const titles = cycle.map((id) => (id === taskId ? task.title : byId.get(id)?.title) || "Task");
      throw new ApiError(
        400,
        `Circular dependency: ${titles.map((t) => `"${t}"`).join(" waits for ")}. None of them could ever start.`,
      );
    }
  }

  return {
    dependencies: nextDeps,
    addBlocking,
    removeBlocking,
    openTitles: nextDeps.map((id) => byId.get(id)).filter((t) => t.status !== COMPLETED).map((t) => t.title),
  };
};

// Doosre tasks ki dependencies badalna ("Blocking tasks" wala hissa).
// $addToSet = pehle se ho to dobara nahi jodta. __v = optimistic locking ka version.
export const saveBlocking = async (taskId, { addBlocking = [], removeBlocking = [] }) => {
  if (addBlocking.length) {
    await Task.updateMany(
      { _id: { $in: addBlocking } },
      { $addToSet: { dependencies: taskId }, $inc: { __v: 1 } },
    );
  }
  if (removeBlocking.length) {
    await Task.updateMany(
      { _id: { $in: removeBlocking } },
      { $pull: { dependencies: taskId }, $inc: { __v: 1 } },
    );
  }
};
