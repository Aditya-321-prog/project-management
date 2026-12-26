import api from "./api";


export const getTasks = (projectId) =>
    api.get(`/tasks/${projectId}`);

// Saare projects ke mere tasks, ek page.
// params: { scope, view, status, priority, project, assignee, search, sortBy, limit, cursor }
export const getMyTasks = (params) =>
    api.get("/tasks/my", { params });

// Cards ke counts + filter dropdowns ki list
export const getMyTasksSummary = (scope = "assigned") =>
    api.get("/tasks/my/summary", { params: { scope } });

export const getTaskById = (projectId, taskId) =>
    api.get(`/tasks/${projectId}/${taskId}`);

export const createTask = (projectId, formData) =>
    api.post(
        `/tasks/${projectId}`,
        formData,
        {
            headers: {
                "Content-Type": "multipart/form-data",
            },
            // Create form khud error dikhata hai
            skipErrorToast: true,
        }
    );

// data FormData ho to multipart (files ke saath), warna normal JSON
export const updateTask = (projectId, taskId, data) =>
    api.put(
        `/tasks/${projectId}/${taskId}`,
        data,
        data instanceof FormData
            ? {
                headers: { "Content-Type": "multipart/form-data" },
                // Edit modal khud error dikhata hai - toast duplicate na ho
                skipErrorToast: true,
            }
            : undefined
    );


// Kanban drag & drop
export const updateTaskStatus = (projectId, taskId, status) =>
    api.patch(`/tasks/${projectId}/${taskId}/status`, { status });

// Completed task ko dobara kholna: { reason, dueDate? }
export const reopenTask = (projectId, taskId, data) =>
    api.patch(`/tasks/${projectId}/${taskId}/reopen`, data, {
        // Reopen modal khud error dikhata hai
        skipErrorToast: true,
    });

// Mark as blocked. Khaali reason = blocker hatao
export const updateTaskBlocker = (projectId, taskId, reason) =>
    api.patch(`/tasks/${projectId}/${taskId}/blocker`, { reason }, {
        // Dependencies card khud error dikhata hai
        skipErrorToast: true,
    });

export const deleteTask = (projectId, taskId) =>
    api.delete(`/tasks/${projectId}/${taskId}`);

export const submitTask = (projectId, taskId, formData) =>
    api.post(
        `/tasks/${projectId}/${taskId}/submit`,
        formData,
        {
            headers: {
                "Content-Type": "multipart/form-data",
            },
            // Submit form khud error dikhata hai
            skipErrorToast: true,
        }
    );
// Do attempts ka diff (sirf admin). from / to = submission ids
export const compareSubmissions = (projectId, taskId, from, to) =>
    api.get(`/tasks/${projectId}/${taskId}/submissions/compare`, {
        params: { from, to },
        // Compare view khud error dikhata hai
        skipErrorToast: true,
    });

export const reviewTask = (
    projectId,
    taskId,
    data
) =>
    api.patch(
        `/tasks/${projectId}/${taskId}/review`,
        data,
        { skipErrorToast: true }
    );

// ---------- Deadline extension ----------
// Teeno jagah form khud error dikhata hai, isliye toast nahi

// data: { requestedDueDate, reason }
export const requestExtension = (projectId, taskId, data) =>
    api.post(`/tasks/${projectId}/${taskId}/extensions`, data, { skipErrorToast: true });

// data: { status: "approved" | "rejected", note }
export const decideExtension = (projectId, taskId, requestId, data) =>
    api.patch(`/tasks/${projectId}/${taskId}/extensions/${requestId}`, data, { skipErrorToast: true });

export const withdrawExtension = (projectId, taskId, requestId) =>
    api.delete(`/tasks/${projectId}/${taskId}/extensions/${requestId}`, { skipErrorToast: true });
