import { Router } from "express";
import {
  dashboardProgress,
  dashboardSummary,
} from "../controllers/dashboard.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.get("/summary", requireAuth, dashboardSummary);
router.get("/progress", requireAuth, dashboardProgress);

export default router;
