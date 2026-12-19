import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { getConfig } from "./config/env";
import { errorHandler } from "./middleware/error-handler";
import authRoutes from "./routes/auth.routes";
import healthRoutes from "./routes/health.routes";
import onboardingRoutes from "./routes/onboarding.routes";
import habitsRoutes from "./routes/habits.routes";
import activitiesRoutes from "./routes/activities.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import nutritionRoutes from "./routes/nutrition.routes";

export function createApp() {
  const { frontendOrigin } = getConfig();
  const app = express();

  app.disable("x-powered-by");
  app.use(
    cors({
      origin: frontendOrigin,
      credentials: true,
    }),
  );
  app.use("/api/nutrition/recipes", express.json({ limit: "64kb" }));
  app.use(express.json({ limit: "10kb" }));
  app.use(cookieParser());
  app.use("/api/health", healthRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/onboarding", onboardingRoutes);
  app.use("/api/habits", habitsRoutes);
  app.use("/api/activities", activitiesRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/nutrition", nutritionRoutes);
  app.use(errorHandler);

  return app;
}
