import { Router } from "express";

import {
getDashboardStats,
getDashboardToday
} from "../controllers/dashboard.controllers.js";

import {
verifyJWT
} from "../middlewares/auth.middleware.js";


const router = Router();


router.use(verifyJWT);


router.get(
"/stats",
getDashboardStats
);


router.get("/today", getDashboardToday);

export default router;