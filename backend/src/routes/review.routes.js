import { Router } from "express";
import {
  getExtensionInbox,
  getReviewCounts,
  getReviewInbox,
} from "../controllers/review.controllers.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

// Project permission check yahan nahi: service khud sirf un projects ka
// data laati hai jinka user admin hai. Admin na ho to khaali list.
router.use(verifyJWT);

router.get("/", getReviewInbox);
router.get("/count", getReviewCounts);
router.get("/extensions", getExtensionInbox);

export default router;
