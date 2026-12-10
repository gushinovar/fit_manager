import { Hono, type Context } from "hono";
import { and, desc, eq, like, or, sql } from "drizzle-orm";
import {
  createClientSchema,
  listClientsQuerySchema,
  updateClientSchema,
  type ClientDTO,
  type ClientGender,
  type ClientStatus,
} from "@fit-manager/shared";
import type { Env } from "../env.js";
import { clients, createDb, type ClientRow } from "../db/index.js";

export const clientRoutes = new Hono<{ Bindings: Env }>();

function serializeClient(row: ClientRow): ClientDTO {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    fullName: `${row.firstName} ${row.lastName}`.trim(),
    phone: row.phone,
    email: row.email,
    birthDate: row.birthDate,
    gender: row.gender as ClientGender | null,
    goals: row.goals,
    medicalNotes: row.medicalNotes,
    status: row.status as ClientStatus,
    planType: row.planType,
    monthlyFee: row.monthlyFee,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function isUniquePhoneError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.message} ${String(err.cause ?? "")}` : String(err);
  return msg.includes("UNIQUE constraint failed") && msg.includes("clients.phone");
}

// GET /api/v1/clients
clientRoutes.get("/", async (c) => {
  const parsed = listClientsQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      400
    );
  }

  const { status, search, limit, offset } = parsed.data;
  const db = createDb(c.env.DB);

  const conditions = [];
  if (status) {
    conditions.push(eq(clients.status, status));
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      or(
        like(clients.firstName, pattern),
        like(clients.lastName, pattern),
        like(clients.phone, pattern),
        like(clients.email, pattern)
      )
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(clients)
      .where(whereClause)
      .orderBy(desc(clients.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)` })
      .from(clients)
      .where(whereClause),
  ]);

  return c.json({
    data: rows.map(serializeClient),
    meta: {
      total: Number(countRows[0]?.count ?? 0),
      limit,
      offset,
    },
  });
});

// POST /api/v1/clients
clientRoutes.post("/", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: "INVALID_JSON", message: "Request body must be valid JSON" } }, 400);
  }

  const parsed = createClientSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid client payload",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      422
    );
  }

  const db = createDb(c.env.DB);
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  try {
    const [created] = await db
      .insert(clients)
      .values({
        id,
        ...parsed.data,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!created) {
      return c.json({ error: { code: "INSERT_FAILED", message: "Could not create client" } }, 500);
    }

    return c.json({ data: serializeClient(created) }, 201);
  } catch (err) {
    if (isUniquePhoneError(err)) {
      return c.json(
        {
          error: {
            code: "DUPLICATE_PHONE",
            message: `A client with phone ${parsed.data.phone} already exists`,
          },
        },
        409
      );
    }
    throw err;
  }
});

// GET /api/v1/clients/by-phone/:phone
clientRoutes.get("/by-phone/:phone", async (c) => {
  const phone = decodeURIComponent(c.req.param("phone"));
  const db = createDb(c.env.DB);
  const [found] = await db.select().from(clients).where(eq(clients.phone, phone)).limit(1);

  if (!found) {
    return c.json({ error: { code: "NOT_FOUND", message: "Client not found" } }, 404);
  }

  return c.json({ data: serializeClient(found) });
});

// GET /api/v1/clients/:id
clientRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  const db = createDb(c.env.DB);
  const [found] = await db.select().from(clients).where(eq(clients.id, id)).limit(1);

  if (!found) {
    return c.json({ error: { code: "NOT_FOUND", message: "Client not found" } }, 404);
  }

  return c.json({ data: serializeClient(found) });
});

async function handleUpdate(c: Context<{ Bindings: Env }>) {
  const id = c.req.param("id");
  if (!id) {
    return c.json({ error: { code: "BAD_REQUEST", message: "Missing client id" } }, 400);
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: "INVALID_JSON", message: "Request body must be valid JSON" } }, 400);
  }

  const parsed = updateClientSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid client update payload",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      422
    );
  }

  const db = createDb(c.env.DB);
  const now = new Date().toISOString();

  try {
    const [updated] = await db
      .update(clients)
      .set({ ...parsed.data, updatedAt: now })
      .where(eq(clients.id, id))
      .returning();

    if (!updated) {
      return c.json({ error: { code: "NOT_FOUND", message: "Client not found" } }, 404);
    }

    return c.json({ data: serializeClient(updated) });
  } catch (err) {
    if (isUniquePhoneError(err)) {
      return c.json(
        { error: { code: "DUPLICATE_PHONE", message: "Phone number is already assigned to another client" } },
        409
      );
    }
    throw err;
  }
}

clientRoutes.put("/:id", handleUpdate);
clientRoutes.patch("/:id", handleUpdate);

// DELETE /api/v1/clients/:id (soft deactivate by default; ?hard=true removes permanently)
clientRoutes.delete("/:id", async (c) => {
  const id = c.req.param("id");
  const hard = c.req.query("hard") === "true";
  const db = createDb(c.env.DB);

  if (hard) {
    const [deleted] = await db.delete(clients).where(eq(clients.id, id)).returning();
    if (!deleted) {
      return c.json({ error: { code: "NOT_FOUND", message: "Client not found" } }, 404);
    }
    return c.json({ data: { id: deleted.id, deleted: true } });
  }

  const [deactivated] = await db
    .update(clients)
    .set({ status: "inactive", updatedAt: new Date().toISOString() })
    .where(eq(clients.id, id))
    .returning();

  if (!deactivated) {
    return c.json({ error: { code: "NOT_FOUND", message: "Client not found" } }, 404);
  }

  return c.json({ data: serializeClient(deactivated) });
});
