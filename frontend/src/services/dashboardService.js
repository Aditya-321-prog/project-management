import api from "./api";

export const getDashboardStats = () =>
  api.get("/dashboard/stats");

// "Aaj mujhe kya karna hai": { counts, priorities, attention }
export const getDashboardToday = () =>
  api.get("/dashboard/today");
