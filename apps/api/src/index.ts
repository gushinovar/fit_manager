import { and, eq, lt } from "drizzle-orm";
import { app } from "./app.js";
import { createDb, payments } from "./db/index.js";
import type { Env } from "./env.js";

async function markOverduePayments(env: Env): Promise<number> {
  const db = createDb(env.DB);
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const updated = await db
    .update(payments)
    .set({ status: "overdue", updatedAt: now })
    .where(and(eq(payments.status, "pending"), lt(payments.dueDate, today)))
    .returning({ id: payments.id });

  return updated.length;
}

export default {
  fetch: app.fetch,

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      (async () => {
        const overdueCount = await markOverduePayments(env);
        console.log(
          `[fit-manager-cron] cron=${controller.cron} marked_overdue_payments=${overdueCount}`
        );
      })()
    );
  },
} satisfies ExportedHandler<Env>;
