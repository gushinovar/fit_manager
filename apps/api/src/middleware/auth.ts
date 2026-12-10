import type { MiddlewareHandler } from "hono";
import type { Env } from "../env.js";

function constantTimeEquals(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= (bufA[i] ?? 0) ^ (bufB[i] ?? 0);
  }
  return diff === 0;
}

const PUBLIC_PATHS = new Set(["/api/v1/health", "/api/v1/webhook/whatsapp"]);

export const apiKeyAuth: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  if (PUBLIC_PATHS.has(c.req.path)) {
    return next();
  }

  const configuredKey = c.env.FITMANAGER_API_KEY;
  if (!configuredKey) {
    // Allow unauthenticated requests only in local dev/test when no key is configured.
    if (c.env.ENVIRONMENT === "production") {
      return c.json(
        { error: { code: "MISCONFIGURED_AUTH", message: "API key is not configured on server" } },
        500
      );
    }
    return next();
  }

  const headerKey =
    c.req.header("x-api-key") ??
    c.req.header("authorization")?.replace(/^Bearer\s+/i, "");

  if (!headerKey || !constantTimeEquals(headerKey, configuredKey)) {
    return c.json(
      { error: { code: "UNAUTHORIZED", message: "Missing or invalid API key" } },
      401
    );
  }

  return next();
};
