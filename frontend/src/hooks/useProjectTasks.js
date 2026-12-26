import { useCallback, useState } from "react";
import { deleteTask, getTasks, updateTaskStatus } from "../services/taskService";

// ==========================================================
// Ek project ke tasks: list + us par hone wale kaam
//
// add / replace / drop  -> sirf screen ki list badalte hain (socket events)
// reload / move / remove -> server se baat karte hain
// ==========================================================
export default function useProjectTasks(projectId) {
  const [tasks, setTasks] = useState([]);

  const reload = useCallback(async () => {
    const res = await getTasks(projectId);
    setTasks(res.data.data);
  }, [projectId]);

  // Duplicate na bane (API response + socket dono se aa sakta hai)
  const add = useCallback(
    (task) => setTasks((prev) => [task, ...prev.filter((t) => t._id !== task._id)]),
    [],
  );

  const replace = useCallback(
    (task) => setTasks((prev) => prev.map((t) => (t._id === task._id ? task : t))),
    [],
  );

  const drop = useCallback(
    (taskId) => setTasks((prev) => prev.filter((t) => t._id !== taskId)),
    [],
  );

  // Sirf kuch fields badlo, baaki waise hi
  const patch = useCallback(
    (taskId, changes) =>
      setTasks((prev) => prev.map((t) => (t._id === taskId ? { ...t, ...changes } : t))),
    [],
  );

  // Kanban move: pehle UI turant update (optimistic), fail ho to wapas
  const move = async (task, status) => {
    if (task.status === status) return;

    patch(task._id, { status });
    try {
      const res = await updateTaskStatus(projectId, task._id, status);
      patch(task._id, res.data.data);
    } catch {
      // Error toast api.js khud dikha deta hai
      patch(task._id, { status: task.status });
    }
  };

  const remove = async (taskId) => {
    try {
      await deleteTask(projectId, taskId);
      await reload();
    } catch (error) {
      console.log(error.response?.data || error);
    }
  };

  return { tasks, setTasks, reload, add, replace, drop, patch, move, remove };
}
