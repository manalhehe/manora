import { Router } from "express";
import {
  createActivityHandler,
  deleteActivityHandler,
  listActivitiesHandler,
  updateActivityHandler,
} from "../controllers/activities.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { checkRequestOrigin } from "../middleware/origin-check";

const router = Router();

router.get("/", requireAuth, listActivitiesHandler);
router.post("/", requireAuth, checkRequestOrigin, createActivityHandler);
router.patch(
  "/:activityId",
  requireAuth,
  checkRequestOrigin,
  updateActivityHandler,
);
router.delete(
  "/:activityId",
  requireAuth,
  checkRequestOrigin,
  deleteActivityHandler,
);

export default router;
