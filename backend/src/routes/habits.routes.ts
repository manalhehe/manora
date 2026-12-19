import { Router } from "express";
import {
  completeHabit,
  createHabitHandler,
  deleteHabit,
  incompleteHabit,
  listHabits,
  updateHabit,
} from "../controllers/habits.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { checkRequestOrigin } from "../middleware/origin-check";

const router = Router();

router.get("/", requireAuth, listHabits);
router.post("/", requireAuth, checkRequestOrigin, createHabitHandler);
router.patch("/:habitId", requireAuth, checkRequestOrigin, updateHabit);
router.delete("/:habitId", requireAuth, checkRequestOrigin, deleteHabit);
router.put(
  "/:habitId/completions",
  requireAuth,
  checkRequestOrigin,
  completeHabit,
);
router.delete(
  "/:habitId/completions/:date",
  requireAuth,
  checkRequestOrigin,
  incompleteHabit,
);

export default router;
