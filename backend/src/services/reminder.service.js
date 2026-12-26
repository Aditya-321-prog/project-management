import { Task } from "../models/task.models.js";
import { User } from "../models/user.models.js";
import { ProjectMember } from "../models/projectmember.models.js";
import { Notification } from "../models/notification.models.js";
import { TaskStatusEnum, UserRolesEnum } from "../utils/constants.js";
import { getIO } from "../socket/socket.js";
import { sendEmail, deadlineReminderMailgenContent } from "../utils/mail.js";
import { DAY_MS, daysBetween, dueDateKey, localDateKey } from "../utils/date.js";
import { pickReviewers } from "../utils/projectAdmins.js";
import { withBlockInfo } from "./dependency.service.js";
import { findPendingSubmission, getWorkflowState } from "./taskWorkflow.service.js";

// ==========================================================
// Reminders: "ab kaam kiske paas atka hai" usi ko yaad dilao
//
//   Todo / In Progress / Changes Requested -> assigned member (deadline ke hisaab se)
//   In Review                              -> admin (review baaki hai)
//   Blocked (dependency / blocker baaki)    -> admin (member chaah kar bhi kaam nahi kar sakta)
//   Completed                              -> kisi ko nahi
//
// - Kal ya aaj due        -> "Due soon" (har deadline ke liye ek hi baar)
// - Deadline nikal gayi   -> "Overdue" (ek hi baar) + task dene wale admin ko bhi
// - Review baaki          -> admin ko 1 din baad, phir har 2 din me jab tak review na ho
// - Har user ko ek hi email (digest) jisme uske saare items hon
// Duplicate se bachne ke liye task.reminders me record rehta hai.
// ==========================================================

const positiveInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

// Date helpers ab common file me (analytics bhi use karta hai)
const todayKey = (now = new Date()) => localDateKey(now);
const dateKey = dueDateKey;

const sameDate = (a, b) => Boolean(a && b) && new Date(a).getTime() === new Date(b).getTime();

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const dueLabel = (daysLeft) => {
  if (daysLeft === 0) return "Today";
  if (daysLeft === 1) return "Tomorrow";
  return `${plural(Math.abs(daysLeft), "day")} ago`;
};

/**
 * Admin ko aaj review reminder bhejna hai?
 * waitingDays = member ne kitne din pehle submit kiya
 */
export const shouldRemindReviewer = (
  { waitingDays, sameSubmission, daysSinceLast },
  {
    after = positiveInt(process.env.REVIEW_REMINDER_AFTER_DAYS, 1),
    repeat = positiveInt(process.env.REVIEW_REMINDER_REPEAT_DAYS, 2),
  } = {},
) => {
  if (waitingDays < after) return false;
  if (!sameSubmission || daysSinceLast === null) return true;
  return daysSinceLast >= repeat;
};

let running = false;

export const runDeadlineReminders = async ({ now = new Date() } = {}) => {
  // Ek saath do baar na chale (cron + manual)
  if (running) return { skipped: true };
  running = true;

  const stats = { dueSoon: 0, overdue: 0, reviews: 0, blocked: 0, notifications: 0, emails: 0 };

  try {
    const today = todayKey(now);
    const dayAfterTomorrow = new Date(Date.parse(today) + 2 * DAY_MS);

    // 1. Jinki deadline kal tak hai (ya nikal chuki hai) aur kisi ko assigned hain
    // 2. Jinka submission review ka intezaar kar raha hai (deadline ho ya na ho)
    const found = await Task.find({
      status: { $ne: TaskStatusEnum.COMPLETED },
      $or: [
        { assignedTo: { $ne: null }, dueDate: { $ne: null, $lt: dayAfterTomorrow } },
        { "submissions.status": "pending" },
      ],
    })
      .select(
        "title status priority dueDate assignedTo assignedBy project reminders currentCycle " +
          "dependencies blockerReason extensionRequests.status " +
          "submissions._id submissions.status submissions.submittedAt submissions.submittedBy submissions.cycle",
      )
      .populate("project", "name")
      .lean();
    const tasks = await withBlockInfo(found);

    const perUser = new Map(); // userId -> { dueSoon: [], overdue: [], reviews: [] }
    const adminAlerts = []; // { adminId, assigneeId, item }
    const blockedAlerts = []; // { task, daysLeft, waitsForDecision }
    const pendingReviews = []; // { task, submission, waitingDays }
    const updates = [];

    const bucket = (userId) => {
      const key = userId.toString();
      if (!perUser.has(key)) perUser.set(key, { dueSoon: [], overdue: [], reviews: [] });
      return perUser.get(key);
    };

    const markSent = (task, fields) =>
      updates.push({ updateOne: { filter: { _id: task._id }, update: { $set: fields } } });

    for (const task of tasks) {
      // Project delete ho chuka ho to chhod do
      if (!task.project) continue;

      // ---------- Kaam admin ke paas hai: review baaki ----------
      // Member apna kaam kar chuka hai, use overdue / due soon kuch nahi jaata
      const pending = findPendingSubmission(task);
      if (pending) {
        const waitingDays = daysBetween(localDateKey(pending.submittedAt), today);
        const sentAt = task.reminders?.reviewSentAt;
        const remind = shouldRemindReviewer({
          waitingDays,
          sameSubmission: task.reminders?.reviewFor?.toString() === pending._id.toString(),
          daysSinceLast: sentAt ? daysBetween(localDateKey(sentAt), today) : null,
        });
        if (remind) pendingReviews.push({ task, submission: pending, waitingDays });
        continue;
      }

      // ---------- Kaam member ke paas hai: deadline ----------
      if (!task.assignedTo || !task.dueDate) continue;

      const daysLeft = daysBetween(today, dateKey(task.dueDate));

      // ---------- Faisla admin ke paas: task blocked hai, ya extension maangi hai ----------
      const waitsForDecision = (task.extensionRequests || []).some((r) => r.status === "pending");
      if ((task.isBlocked || waitsForDecision) && daysLeft <= 1) {
        const field = daysLeft < 0 ? "overdueFor" : "dueSoonFor";
        if (sameDate(task.reminders?.[field], task.dueDate)) continue;
        if (task.assignedBy) blockedAlerts.push({ task, daysLeft, waitsForDecision });
        markSent(task, { [`reminders.${field}`]: task.dueDate });
        stats.blocked += 1;
        continue;
      }
      const item = {
        _id: task._id,
        title: task.title,
        projectId: task.project._id,
        projectName: task.project.name,
        priority: task.priority,
        daysLeft,
        dueLabel: dueLabel(daysLeft),
        changesRequested: getWorkflowState(task).changesRequested,
      };

      if (daysLeft >= 0 && daysLeft <= 1) {
        if (sameDate(task.reminders?.dueSoonFor, task.dueDate)) continue;
        bucket(task.assignedTo).dueSoon.push(item);
        markSent(task, { "reminders.dueSoonFor": task.dueDate });
        stats.dueSoon += 1;
      } else if (daysLeft < 0) {
        if (sameDate(task.reminders?.overdueFor, task.dueDate)) continue;
        bucket(task.assignedTo).overdue.push(item);
        if (task.assignedBy && task.assignedBy.toString() !== task.assignedTo.toString()) {
          adminAlerts.push({ adminId: task.assignedBy, assigneeId: task.assignedTo, item });
        }
        markSent(task, { "reminders.overdueFor": task.dueDate });
        stats.overdue += 1;
      }
    }

    // ---------- Review reminders: har project ke admins ek hi query me ----------
    const adminsByProject = new Map();
    if (pendingReviews.length) {
      const admins = await ProjectMember.find({
        project: { $in: [...new Set(pendingReviews.map((r) => r.task.project._id.toString()))] },
        role: UserRolesEnum.ADMIN,
      })
        .select("project user")
        .lean();
      for (const { project, user } of admins) {
        const key = project.toString();
        if (!adminsByProject.has(key)) adminsByProject.set(key, []);
        adminsByProject.get(key).push(user.toString());
      }
    }

    // Messages me dikhane ke liye naam
    const nameIds = new Set([
      ...adminAlerts.map((a) => a.assigneeId.toString()),
      ...pendingReviews.map((r) => r.submission.submittedBy.toString()),
    ]);
    const people = await User.find({ _id: { $in: [...nameIds] } })
      .select("username fullName")
      .lean();
    const names = new Map(people.map((u) => [u._id.toString(), u.fullName || u.username]));
    const nameOf = (id) => names.get(id.toString()) || "A member";

    for (const { task, submission, waitingDays } of pendingReviews) {
      const reviewers = pickReviewers(adminsByProject.get(task.project._id.toString()) || [], {
        assignedBy: task.assignedBy,
        submittedBy: submission.submittedBy,
      });
      if (!reviewers.length) continue;

      const item = {
        _id: task._id,
        title: task.title,
        projectName: task.project.name,
        memberName: nameOf(submission.submittedBy),
        waitingLabel: waitingDays === 0 ? "today" : `${plural(waitingDays, "day")} ago`,
      };
      for (const adminId of reviewers) bucket(adminId).reviews.push(item);

      markSent(task, {
        "reminders.reviewFor": submission._id,
        "reminders.reviewSentAt": now,
      });
      stats.reviews += 1;
    }

    if (!updates.length) return stats;

    // ---------- In-app notifications ----------
    const notificationDocs = [];

    for (const [userId, { dueSoon, overdue, reviews }] of perUser) {
      for (const t of reviews) {
        notificationDocs.push({
          recipient: userId,
          title: "Review Pending",
          message: `${t.memberName} submitted the "${t.title}" task (${t.projectName}) ${t.waitingLabel}. Your review is pending.`,
          type: "task",
        });
      }
      for (const t of overdue) {
        notificationDocs.push({
          recipient: userId,
          title: "Task Overdue",
          message: t.changesRequested
            ? `Changes were requested on "${t.title}" (${t.projectName}) and it is overdue - it was due ${t.dueLabel}.`
            : `"${t.title}" (${t.projectName}) is overdue - it was due ${t.dueLabel}.`,
          type: "task",
        });
      }
      for (const t of dueSoon) {
        notificationDocs.push({
          recipient: userId,
          title: "Deadline Reminder",
          message: `"${t.title}" (${t.projectName}) is due ${t.dueLabel.toLowerCase()}.`,
          type: "task",
        });
      }
    }

    // Admin ko: tumhare diye task ki deadline nikal gayi (aur kaam submit nahi hua)
    for (const { adminId, assigneeId, item } of adminAlerts) {
      notificationDocs.push({
        recipient: adminId,
        title: "Task Overdue",
        message: `${nameOf(assigneeId)}'s task "${item.title}" (${item.projectName}) is overdue.`,
        type: "task",
      });
    }

    // Admin ko: deadline paas hai / nikal gayi, par task blocked hai
    for (const { task, daysLeft, waitsForDecision } of blockedAlerts) {
      const why = [
        task.blockedBy.length && `waiting for ${task.blockedBy.map((t) => `"${t.title}"`).join(", ")}`,
        task.blockerReason,
      ].filter(Boolean);
      const problem = why.length
        ? `it is still blocked: ${why.join("; ")}`
        : "its deadline extension request needs your decision";
      const when = daysLeft < 0 ? `was due ${dueLabel(daysLeft)}` : `is due ${dueLabel(daysLeft).toLowerCase()}`;
      notificationDocs.push({
        recipient: task.assignedBy,
        title: task.isBlocked ? "Blocked Task Needs Attention" : "Extension Request Waiting",
        message: `"${task.title}" (${task.project.name}) ${when} but ${problem}${
          task.isBlocked && waitsForDecision ? ". A deadline extension request is also waiting" : ""
        }.`,
        type: "task",
      });
    }

    const created = await Notification.insertMany(notificationDocs);
    stats.notifications = created.length;

    for (const n of created) {
      getIO().to(n.recipient.toString()).emit("new-notification", n);
    }

    // ---------- Emails (har user ko ek digest) ----------
    const users = await User.find({ _id: { $in: [...perUser.keys()] } })
      .select("email username fullName emailReminders")
      .lean();

    for (const user of users) {
      if (user.emailReminders === false || !user.email) continue;

      const { dueSoon, overdue, reviews } = perUser.get(user._id.toString());

      await sendEmail({
        email: user.email,
        subject: digestSubject({ dueSoon, overdue, reviews }),
        mailgenContent: deadlineReminderMailgenContent(user.fullName || user.username, {
          dueSoon,
          overdue,
          reviews,
        }),
      });
      stats.emails += 1;
    }

    // Sab bhejne ke baad hi "bhej diya" mark karo
    await Task.bulkWrite(updates);

    return stats;
  } finally {
    running = false;
  }
};

const digestSubject = ({ dueSoon, overdue, reviews }) => {
  const parts = [];
  if (overdue.length) parts.push(`${plural(overdue.length, "task")} overdue`);
  if (dueSoon.length) parts.push(`${plural(dueSoon.length, "task")} due soon`);
  if (reviews.length) parts.push(`${plural(reviews.length, "review")} pending`);
  return `${overdue.length ? "⚠️" : "⏰"} ${parts.join(" + ")}`;
};

// Testing ke liye export
export const _internal = { todayKey, dateKey, daysBetween, dueLabel };
