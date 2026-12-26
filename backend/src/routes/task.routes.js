import { Router } from "express";

import {
    requestExtension,
    decideExtension,
    withdrawExtension,
    getMyTasks,
    getMyTasksCounts,
    reopenCompletedTask,
    updateTaskBlocker,
    updateTaskStatus,
    createTask,
    getTasks,
    getTaskById,
    updateTask,
    deleteTask,
    createSubTask,
    updateSubTask,
    deleteSubTask,
    getSubTasks,
    submitTask,
    reviewTaskSubmission,
    compareTaskSubmissions,
} from "../controllers/task.controllers.js";
import {
    verifyJWT,
    validateProjectPermission,
} from "../middlewares/auth.middleware.js";


import { AvailableUserRole, UserRolesEnum } from "../utils/constants.js";
import { upload } from "../middlewares/multer.middleware.js";
import { setUploadFolder } from "../middlewares/uploadFolder.middleware.js";

const router = Router();


router.use(verifyJWT);


// My Tasks (saare projects) - "/:projectId" se PEHLE hona zaroori hai,
// warna "my" ko projectId samajh liya jaata
router.get("/my", getMyTasks);
router.get("/my/summary", getMyTasksCounts);

// /projects/:projectId/tasks


router
.route("/:projectId")
.get(
    validateProjectPermission(AvailableUserRole),
    getTasks
)
.post(
    validateProjectPermission([
        UserRolesEnum.ADMIN,
    ]),
    setUploadFolder("task-attachments"),
    upload.array("attachments", 10),
    createTask
);


// single task

router
.route("/:projectId/:taskId")
.get(
    validateProjectPermission(AvailableUserRole),
    getTaskById
)
.put(
    validateProjectPermission([
        UserRolesEnum.ADMIN,
    ]),
    setUploadFolder("task-attachments"),
    upload.array("attachments", 10),
    updateTask
)
.delete(
    validateProjectPermission([
        UserRolesEnum.ADMIN,
    ]),
    deleteTask
);
// Kanban drag & drop - permission controller me check hoti hai
router.patch(
    "/:projectId/:taskId/status",
    validateProjectPermission(AvailableUserRole),
    updateTaskStatus
);

// Mark as blocked / blocker hatana - admin ya assigned member (controller me check)
router.patch(
    "/:projectId/:taskId/blocker",
    validateProjectPermission(AvailableUserRole),
    updateTaskBlocker
);

// Completed task ko reason ke saath dobara kholna
router.patch(
    "/:projectId/:taskId/reopen",
    validateProjectPermission([
        UserRolesEnum.ADMIN,
    ]),
    reopenCompletedTask
);

router.post(
    "/:projectId/:taskId/submit",
    validateProjectPermission([
        UserRolesEnum.ADMIN,
        UserRolesEnum.MEMBER,
    ]),
    setUploadFolder("task-submissions"),
    upload.array("files", 10),
    submitTask
);

router.patch(
    "/:projectId/:taskId/review",
    validateProjectPermission([
        UserRolesEnum.ADMIN,
    ]),
    reviewTaskSubmission
);

// Deadline extension: member maange, admin faisla kare
router.post(
    "/:projectId/:taskId/extensions",
    validateProjectPermission(AvailableUserRole),
    requestExtension
);
router
.route("/:projectId/:taskId/extensions/:requestId")
.patch(
    validateProjectPermission([
        UserRolesEnum.ADMIN,
    ]),
    decideExtension
)
.delete(
    validateProjectPermission(AvailableUserRole),
    withdrawExtension
);

// Do attempts ka diff (files / links / note) - sirf admin
// ?from=<submissionId>&to=<submissionId> (dono optional)
router.get(
    "/:projectId/:taskId/submissions/compare",
    validateProjectPermission([
        UserRolesEnum.ADMIN,
    ]),
    compareTaskSubmissions
);
// subtasks



router
.route("/:projectId/:taskId/subtasks/:subTaskId")
.put(
    validateProjectPermission([
        UserRolesEnum.ADMIN,
        UserRolesEnum.MEMBER,
    ]),
    updateSubTask
)
.delete(
    validateProjectPermission([
        UserRolesEnum.ADMIN,
        UserRolesEnum.MEMBER,
    ]),
    deleteSubTask
)
router
  .route("/:projectId/:taskId/subtasks")
  .get(
    validateProjectPermission(AvailableUserRole),
    getSubTasks
  )
  .post(
    validateProjectPermission(AvailableUserRole),
    createSubTask
)


export default router;
