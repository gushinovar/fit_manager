import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import type { Env } from "./env.js";
import { apiKeyAuth } from "./middleware/auth.js";
import { healthRoutes } from "./routes/health.js";
import { clientRoutes } from "./routes/clients.js";

export function createApp() {
  const app = new Hono<{ Bindings: Env }>();

  app.use("*", cors());
  app.use("*", logger());
  app.use("/api/*", apiKeyAuth);

  app.get("/", (c) =>
    c.json({
      service: "fit-manager-api",
      version: "0.2.0",
      docs: "/api/v1/health",
    })
  );

  app.route("/api/v1", healthRoutes);
  app.route("/api/v1/clients", clientRoutes);

  app.notFound((c) =>
    c.json(
      {
        error: {
          code: "NOT_FOUND",
          message: `Route ${c.req.method} ${c.req.path} not found`,
        },
      },
      404
    )
  );

  app.onError((err, c) => {
    console.error("[fit-manager-api] unhandled error:", err);
    return c.json(
      {
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected error occurred",
        },
      },
      500
    );
  });

  return app;
}

export const app = createApp();
