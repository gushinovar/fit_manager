import { Hono } from "hono";
import type { Env } from "../env.js";

export const healthRoutes = new Hono<{ Bindings: Env }>();

healthRoutes.get("/health", async (c) => {
  const probe = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();

  return c.json({
    status: "ok",
    service: "fit-manager-api",
    runtime: "cloudflare-workers",
    database: probe?.ok === 1 ? "d1-connected" : "d1-error",
    environment: c.env.ENVIRONMENT ?? "development",
    timestamp: new Date().toISOString(),
  });
});
