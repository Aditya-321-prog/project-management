import { ApiResponse } from "../utils/api-response.js";
import { asyncHandler } from "../utils/async-handler.js";
import * as inbox from "../services/reviewInbox.service.js";

// GET /reviews?project=&member=
export const getReviewInbox = asyncHandler(async (req, res) => {
  const data = await inbox.getPendingReviews(req.user._id, req.query);
  return res.status(200).json(new ApiResponse(200, data, "Pending reviews fetched"));
});

// GET /reviews/count  (sidebar)
export const getReviewCounts = asyncHandler(async (req, res) => {
  const data = await inbox.getInboxCounts(req.user._id);
  return res.status(200).json(new ApiResponse(200, data, "Review counts fetched"));
});

// GET /reviews/extensions
export const getExtensionInbox = asyncHandler(async (req, res) => {
  const data = await inbox.getPendingExtensions(req.user._id);
  return res.status(200).json(new ApiResponse(200, data, "Extension requests fetched"));
});
