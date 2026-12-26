import api from "./api";

// Mere saare admin projects ke pending reviews. params: { project, member }
export const getReviewInbox = (params) => api.get("/reviews", { params });

// Sidebar badge: { isAdmin, reviews, extensions }
export const getReviewCounts = () => api.get("/reviews/count");

// Deadline badhane ki pending requests
export const getExtensionInbox = () => api.get("/reviews/extensions");
