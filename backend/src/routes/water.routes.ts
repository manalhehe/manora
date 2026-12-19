import { Router } from "express";
import {
  createWaterEntryHandler,
  deleteWaterEntryHandler,
  getWaterDayHandler,
  getWaterHistoryHandler,
  getWaterSettingsHandler,
  updateWaterEntryHandler,
  updateWaterSettingsHandler,
} from "../controllers/water.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { checkRequestOrigin } from "../middleware/origin-check";

const router = Router();

router.get("/", requireAuth, getWaterDayHandler);
router.get("/history", requireAuth, getWaterHistoryHandler);
router.get("/settings", requireAuth, getWaterSettingsHandler);
router.put("/settings", requireAuth, checkRequestOrigin, updateWaterSettingsHandler);
router.post("/", requireAuth, checkRequestOrigin, createWaterEntryHandler);
router.patch("/:id", requireAuth, checkRequestOrigin, updateWaterEntryHandler);
router.delete("/:id", requireAuth, checkRequestOrigin, deleteWaterEntryHandler);

export default router;
