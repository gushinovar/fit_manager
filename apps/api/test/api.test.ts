import { describe, it, expect } from "vitest";
import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import worker from "../src/index.js";

async function req(path: string, init?: RequestInit, overrideEnv?: Partial<typeof env>) {
  const ctx = createExecutionContext();
  const res = await worker.fetch(
    new Request(`http://localhost${path}`, init),
    { ...env, ...overrideEnv },
    ctx
  );
  await waitOnExecutionContext(ctx);
  return res;
}

describe("FitManager Cloudflare Workers API", () => {
  it("GET /api/v1/health verifies D1 connectivity", async () => {
    const res = await req("/api/v1/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("ok");
    expect(body.runtime).toBe("cloudflare-workers");
    expect(body.database).toBe("d1-connected");
  });

  it("D1 schema contains all 6 core tables", async () => {
    const result = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'd1_%' AND name NOT LIKE '_cf_%' ORDER BY name"
    ).all<{ name: string }>();

    const names = result.results.map((r) => r.name);
    expect(names).toEqual([
      "clients",
      "conversations",
      "measurements",
      "payments",
      "sessions",
      "training_plans",
    ]);
  });

  it("enforces X-API-Key when FITMANAGER_API_KEY is configured", async () => {
    const unauth = await req("/api/v1/clients", undefined, { FITMANAGER_API_KEY: "top-secret" });
    expect(unauth.status).toBe(401);

    const auth = await req(
      "/api/v1/clients",
      { headers: { "X-API-Key": "top-secret" } },
      { FITMANAGER_API_KEY: "top-secret" }
    );
    expect(auth.status).toBe(200);

    // Health stays public
    const health = await req("/api/v1/health", undefined, { FITMANAGER_API_KEY: "top-secret" });
    expect(health.status).toBe(200);
  });

  it("performs full Client CRUD lifecycle with validation and duplicate phone handling", async () => {
    // 1. Invalid phone rejected (422)
    const badPhone = await req("/api/v1/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Juan Pérez", phone: "612345678" }),
    });
    expect(badPhone.status).toBe(422);

    // 2. Create client using single `name` field (auto-splits first/last)
    const createdRes = await req("/api/v1/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Juan Pérez",
        phone: "+34612345678",
        email: "juan@example.com",
        goals: "Perder grasa y ganar fuerza",
        status: "active",
      }),
    });
    expect(createdRes.status).toBe(201);
    const createdBody = (await createdRes.json()) as { data: { id: string; firstName: string; lastName: string; status: string } };
    expect(createdBody.data.firstName).toBe("Juan");
    expect(createdBody.data.lastName).toBe("Pérez");
    expect(createdBody.data.status).toBe("active");
    const clientId = createdBody.data.id;

    // 3. Duplicate phone returns 409 Conflict
    const dupRes = await req("/api/v1/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: "Otro", lastName: "Cliente", phone: "+34612345678" }),
    });
    expect(dupRes.status).toBe(409);

    // 4. List + filter by status & search
    const listRes = await req("/api/v1/clients?status=active&search=Juan");
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { data: Array<{ id: string }>; meta: { total: number } };
    expect(listBody.meta.total).toBe(1);
    expect(listBody.data[0]?.id).toBe(clientId);

    // 5. Get by ID and by phone
    const showRes = await req(`/api/v1/clients/${clientId}`);
    expect(showRes.status).toBe(200);

    const byPhoneRes = await req(`/api/v1/clients/by-phone/${encodeURIComponent("+34612345678")}`);
    expect(byPhoneRes.status).toBe(200);
    const byPhoneBody = (await byPhoneRes.json()) as { data: { id: string } };
    expect(byPhoneBody.data.id).toBe(clientId);

    // 6. Update client
    const updateRes = await req(`/api/v1/clients/${clientId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goals: "Hipertrofia Q4", monthlyFee: 180 }),
    });
    expect(updateRes.status).toBe(200);
    const updateBody = (await updateRes.json()) as { data: { goals: string; monthlyFee: number } };
    expect(updateBody.data.goals).toBe("Hipertrofia Q4");
    expect(updateBody.data.monthlyFee).toBe(180);

    // 7. Soft deactivate (DELETE without ?hard=true)
    const deactivateRes = await req(`/api/v1/clients/${clientId}`, { method: "DELETE" });
    expect(deactivateRes.status).toBe(200);
    const deactivateBody = (await deactivateRes.json()) as { data: { status: string } };
    expect(deactivateBody.data.status).toBe("inactive");
  });

  it("cron handler marks pending past-due payments as overdue", async () => {
    const clientRes = await req("/api/v1/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: "María", lastName: "López", phone: "+34699000111" }),
    });
    const { data: client } = (await clientRes.json()) as { data: { id: string } };

    const paymentId = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO payments (id, client_id, amount, currency, status, due_date) VALUES (?, ?, ?, 'EUR', 'pending', '2020-01-01')"
    )
      .bind(paymentId, client.id, 150)
      .run();

    const ctx = createExecutionContext();
    await worker.scheduled(
      { cron: "0 * * * *", scheduledTime: Date.now(), noRetry: () => {} } as ScheduledController,
      env,
      ctx
    );
    await waitOnExecutionContext(ctx);

    const row = await env.DB.prepare("SELECT status FROM payments WHERE id = ?")
      .bind(paymentId)
      .first<{ status: string }>();
    expect(row?.status).toBe("overdue");
  });
});
