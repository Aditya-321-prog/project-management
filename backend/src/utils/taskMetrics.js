import { cycleOf, currentCycleOf } from "../services/taskWorkflow.service.js";
import { DAY_MS, dueDateKey, localDateKey } from "./date.js";

// ==========================================================
// Performance ke hisaab (pure functions: na DB, na req/res)
//
// 1. On-time submission -> member ne deadline tak kaam submit kiya?   (member)
// 2. Review turnaround  -> admin ne review me kitna time lagaya?      (admin)
// 3. On-time completion -> approval samet poora task time par hua?    (dono)
// ==========================================================

const HOUR_MS = 60 * 60 * 1000;

const idOf = (value) => (value ? value.toString() : null);
const byTime = (a, b) => new Date(a.submittedAt) - new Date(b.submittedAt);

/**
 * Har submission cycle (round) ka ek result: { userId, onTime, dayKey }
 *
 * - Us round ka PEHLA submission dekhte hain. Admin der se reject kare aur
 *   member deadline ke baad theek karke de, to member "late" nahi hota.
 * - Credit submit karne wale ko milta hai, chahe task baad me kisi aur ko chala jaaye.
 * - Deadline nikal gayi aur kuch submit hi nahi hua -> late (warna jo kabhi
 *   submit nahi karta uska record sabse achha dikhta).
 * - Task deadline nikalne ke baad kisi naye member ko mila -> uske khate me nahi ginte.
 * - Deadline tak task blocked tha -> member kaam kar hi nahi sakta tha, nahi ginte.
 * - Reopen ke waqt deadline pehle hi nikal chuki thi -> us round ko nahi ginte.
 */
export const submissionResults = (task, today) => {
  // Member asal me kab se kaam kar sakta tha: task milne aur unblock hone me jo baad me ho
  const starts = [task.assignedAt, task.unblockedAt].filter(Boolean).map((d) => new Date(d));
  const readyAt = starts.length ? new Date(Math.max(...starts)) : null;
  const results = [];
  const current = currentCycleOf(task);

  for (let cycle = 1; cycle <= current; cycle += 1) {
    const reopen = (task.reopens || []).find((r) => r.cycle === cycle);
    // Purane data ka apne aap khula round: shuru kab hua pata nahi, isliye nahi ginte
    if (cycle > 1 && !reopen) continue;
    const startKey = reopen ? localDateKey(reopen.reopenedAt) : null;

    const first = (task.submissions || []).filter((s) => cycleOf(s) === cycle).sort(byTime)[0];
    // Purani submissions me deadline save nahi hai -> task ki deadline
    const due = first?.dueDate === undefined ? task.dueDate : first.dueDate;
    if (!due) continue;

    const dueKey = dueDateKey(due);
    if (startKey && dueKey < startKey) continue;

    const submittedBefore = first && readyAt && new Date(first.submittedAt) < readyAt;
    if (readyAt && !submittedBefore && dueKey < localDateKey(readyAt)) continue;

    if (first) {
      const dayKey = localDateKey(first.submittedAt);
      results.push({ userId: idOf(first.submittedBy), onTime: dayKey <= dueKey, dayKey });
    } else if (
      cycle === current &&
      task.status !== "completed" &&
      task.assignedTo &&
      !task.isBlocked &&
      dueKey < today
    ) {
      results.push({ userId: idOf(task.assignedTo), onTime: false, dayKey: dueKey });
    }
  }

  return results;
};

// Har review ka time: { userId (admin), hours, dayKey }
export const reviewResults = (task) =>
  (task.submissions || [])
    .filter((s) => ["approved", "rejected"].includes(s.status) && s.reviewedAt && s.submittedAt)
    .map((s) => ({
      userId: idOf(s.reviewedBy),
      hours: Math.max(0, (new Date(s.reviewedAt) - new Date(s.submittedAt)) / HOUR_MS),
      dayKey: localDateKey(s.reviewedAt),
    }));

// Har approve hui extension: { userId, days, dayKey }
export const extensionResults = (task) =>
  (task.extensionRequests || [])
    .filter((r) => r.status === "approved")
    .map((r) => ({
      userId: idOf(r.requestedBy),
      days: Math.round((new Date(r.requestedDueDate) - new Date(r.currentDueDate)) / DAY_MS),
      dayKey: localDateKey(r.decidedAt),
    }));

export const onTimePercent = (results) =>
  results.length
    ? Math.round((results.filter((r) => r.onTime).length / results.length) * 100)
    : null;

export const averageHours = (results) =>
  results.length
    ? Math.round((results.reduce((sum, r) => sum + r.hours, 0) / results.length) * 10) / 10
    : null;

// 5 -> "5h", 60 -> "2.5 days"
export const formatHours = (hours) => {
  if (hours === null || hours === undefined) return "-";
  if (hours < 1) return "<1h";
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = Math.round((hours / 24) * 10) / 10;
  return `${days} day${days === 1 ? "" : "s"}`;
};
