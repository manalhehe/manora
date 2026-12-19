import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import {
  createCustomFoodHandler,
  createRecipeHandler,
  deleteCustomFoodHandler,
  deleteRecipeHandler,
  getFoodDetailsHandler,
  listCustomFoodsHandler,
  listRecipesHandler,
  lookupBarcodeHandler,
  searchFoodsHandler,
  updateCustomFoodHandler,
  updateRecipeHandler,
} from "../controllers/food-catalog.controller";
import {
  createMealHandler,
  createMealItemHandler,
  deleteMealHandler,
  deleteMealItemHandler,
  listMealsHandler,
  updateMealHandler,
  updateMealItemHandler,
} from "../controllers/nutrition.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { checkRequestOrigin } from "../middleware/origin-check";

const router = Router();

function getFoodRateLimitKey(request: Request): string {
  return `user:${request.authUserId}`;
}

const foodSearchRateLimit = rateLimit({
  limit: 30,
  windowMs: 60 * 1000,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: getFoodRateLimitKey,
  message: { error: "Too many food searches. Please wait a moment and try again." },
});

const foodBarcodeRateLimit = rateLimit({
  limit: 30,
  windowMs: 60 * 1000,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: getFoodRateLimitKey,
  message: { error: "Too many barcode lookups. Please wait a moment and try again." },
});

const foodDetailsRateLimit = rateLimit({
  limit: 60,
  windowMs: 60 * 1000,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: getFoodRateLimitKey,
  message: { error: "Too many food detail requests. Please wait a moment and try again." },
});

router.get("/meals", requireAuth, listMealsHandler);
router.post("/meals", requireAuth, checkRequestOrigin, createMealHandler);
router.patch(
  "/meals/:mealId",
  requireAuth,
  checkRequestOrigin,
  updateMealHandler,
);
router.delete(
  "/meals/:mealId",
  requireAuth,
  checkRequestOrigin,
  deleteMealHandler,
);
router.post(
  "/meals/:mealId/items",
  requireAuth,
  checkRequestOrigin,
  createMealItemHandler,
);
router.patch(
  "/items/:itemId",
  requireAuth,
  checkRequestOrigin,
  updateMealItemHandler,
);
router.delete(
  "/items/:itemId",
  requireAuth,
  checkRequestOrigin,
  deleteMealItemHandler,
);

router.get("/foods/search", requireAuth, foodSearchRateLimit, searchFoodsHandler);
router.get("/foods/barcode/:barcode", requireAuth, foodBarcodeRateLimit, lookupBarcodeHandler);
router.get("/foods/:provider/:sourceId", requireAuth, foodDetailsRateLimit, getFoodDetailsHandler);

router.get("/custom-foods", requireAuth, listCustomFoodsHandler);
router.post(
  "/custom-foods",
  requireAuth,
  checkRequestOrigin,
  createCustomFoodHandler,
);
router.patch(
  "/custom-foods/:foodId",
  requireAuth,
  checkRequestOrigin,
  updateCustomFoodHandler,
);
router.delete(
  "/custom-foods/:foodId",
  requireAuth,
  checkRequestOrigin,
  deleteCustomFoodHandler,
);

router.get("/recipes", requireAuth, listRecipesHandler);
router.post("/recipes", requireAuth, checkRequestOrigin, createRecipeHandler);
router.patch(
  "/recipes/:recipeId",
  requireAuth,
  checkRequestOrigin,
  updateRecipeHandler,
);
router.delete(
  "/recipes/:recipeId",
  requireAuth,
  checkRequestOrigin,
  deleteRecipeHandler,
);

export default router;
