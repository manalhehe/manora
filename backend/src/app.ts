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
import weightRoutes from "./routes/weight.routes";
import waterRoutes from "./routes/water.routes";

export function createApp() {
  const { frontendOrigin } = getConfig();
  const app = express();

  app.disable("x-powered-by");
  app.use((_request, response, next) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    response.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'",
    );
    next();
  });
  if (process.env.NODE_ENV !== "test") {
    app.use((request, response, next) => {
      const startedAt = Date.now();
      response.on("finish", () => {
        console.log(
          JSON.stringify({
            method: request.method,
            path: request.path,
            status: response.statusCode,
            durationMs: Date.now() - startedAt,
          }),
        );
      });
      next();
    });
  }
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
  app.use("/api/weight", weightRoutes);
  app.use("/api/water", waterRoutes);
  app.use(errorHandler);

  return app;
}
