import { Router } from "express";
import {
  createWeightHandler,
  deleteWeightHandler,
  getLatestWeightHandler,
  listWeightHandler,
  updateWeightHandler,
} from "../controllers/weight.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { checkRequestOrigin } from "../middleware/origin-check";

const router = Router();

router.get("/", requireAuth, listWeightHandler);
router.get("/latest", requireAuth, getLatestWeightHandler);
router.post("/", requireAuth, checkRequestOrigin, createWeightHandler);
router.patch("/:id", requireAuth, checkRequestOrigin, updateWeightHandler);
router.delete("/:id", requireAuth, checkRequestOrigin, deleteWeightHandler);

export default router;
