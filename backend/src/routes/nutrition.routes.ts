import { Router } from "express";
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

router.get("/foods/search", requireAuth, searchFoodsHandler);
router.get("/foods/barcode/:barcode", requireAuth, lookupBarcodeHandler);
router.get("/foods/:provider/:sourceId", requireAuth, getFoodDetailsHandler);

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
