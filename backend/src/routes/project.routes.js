import { Router } from "express";
import {
  addMembersToProject,
  createProject,
  deleteMember,
  getMemberRemovalPreview,
  getProjects,
  getProjectById,
  getProjectMembers,
  updateProject,
  deleteProject,
  updateMemberRole,
} from "../controllers/project.controllers.js";
import { validate } from "../middlewares/validator.middleware.js";
import { getProjectAnalytics } from "../controllers/analytics.controllers.js";
import { exportProjectReport } from "../controllers/export.controllers.js";
import {
  createProjectValidator,
  addMembertoProjectValidator,
} from "../validators/index.js";
import {
  verifyJWT,
  validateProjectPermission,
} from "../middlewares/auth.middleware.js";
import { AvailableUserRole, UserRolesEnum } from "../utils/constants.js";

const router = Router();
router.use(verifyJWT);

router
  .route("/")
  .get(getProjects)
  .post(createProjectValidator(), validate, createProject);

router
  .route("/:projectId")
  .get(validateProjectPermission(AvailableUserRole), getProjectById)
  .put(
    validateProjectPermission([UserRolesEnum.ADMIN]),
    createProjectValidator(),
    validate,
    updateProject,
  )
  .delete(validateProjectPermission([UserRolesEnum.ADMIN]), deleteProject);

router
  .route("/:projectId/members")
  // Pehle yahan permission check nahi tha - koi bhi logged-in user
  // kisi bhi project ke members (emails samet) dekh sakta tha
  .get(validateProjectPermission(AvailableUserRole), getProjectMembers)
  .post(
    validateProjectPermission([UserRolesEnum.ADMIN]),
    addMembertoProjectValidator(),
    validate,
    addMembersToProject,
  );

router
  .route("/:projectId/members/:userId")
  .put(validateProjectPermission([UserRolesEnum.ADMIN]), updateMemberRole)
  .delete(validateProjectPermission([UserRolesEnum.ADMIN]), deleteMember);

// Member hatane se pehle: uske kitne tasks hain
router.get(
  "/:projectId/members/:userId/removal-preview",
  validateProjectPermission([UserRolesEnum.ADMIN]),
  getMemberRemovalPreview,
);

// Project analytics (sab members dekh sakte hain)
router.get(
  "/:projectId/analytics",
  validateProjectPermission(AvailableUserRole),
  getProjectAnalytics,
);

// Report download: ?format=pdf|csv&range=30
router.get(
  "/:projectId/export",
  validateProjectPermission(AvailableUserRole),
  exportProjectReport,
);

export default router;
