import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { relations, sql } from "drizzle-orm";

const nowIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

// 1. Clients
export const clients = sqliteTable(
  "clients",
  {
    id: text("id").primaryKey(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    birthDate: text("birth_date"),
    gender: text("gender"),
    goals: text("goals"),
    medicalNotes: text("medical_notes"),
    status: text("status").notNull().default("prospect"),
    planType: text("plan_type"),
    monthlyFee: real("monthly_fee"),
    notes: text("notes"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (table) => [
    uniqueIndex("clients_phone_unique").on(table.phone),
    index("clients_status_idx").on(table.status),
  ]
);

// 2. Training Plans
export const trainingPlans = sqliteTable(
  "training_plans",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    daysPerWeek: integer("days_per_week"),
    planDetails: text("plan_details", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").notNull().default("active"),
    startDate: text("start_date"),
    endDate: text("end_date"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (table) => [
    index("training_plans_client_id_idx").on(table.clientId),
    index("training_plans_status_idx").on(table.status),
  ]
);

// 3. Sessions
export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    trainingPlanId: text("training_plan_id").references(() => trainingPlans.id, {
      onDelete: "set null",
    }),
    scheduledAt: text("scheduled_at").notNull(),
    completedAt: text("completed_at"),
    durationMinutes: integer("duration_minutes").notNull().default(60),
    status: text("status").notNull().default("scheduled"),
    notes: text("notes"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (table) => [
    index("sessions_client_id_idx").on(table.clientId),
    index("sessions_training_plan_id_idx").on(table.trainingPlanId),
    index("sessions_scheduled_at_idx").on(table.scheduledAt),
    index("sessions_status_idx").on(table.status),
  ]
);

// 4. Measurements
export const measurements = sqliteTable(
  "measurements",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    measuredAt: text("measured_at").notNull(),
    weightKg: real("weight_kg"),
    heightCm: real("height_cm"),
    bodyFatPct: real("body_fat_pct"),
    muscleMassKg: real("muscle_mass_kg"),
    circumferences: text("circumferences", { mode: "json" }).$type<Record<string, number>>().notNull().default({}),
    notes: text("notes"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (table) => [
    index("measurements_client_id_idx").on(table.clientId),
    index("measurements_measured_at_idx").on(table.measuredAt),
  ]
);

// 5. Payments
export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    amount: real("amount").notNull(),
    currency: text("currency").notNull().default("EUR"),
    status: text("status").notNull().default("pending"),
    concept: text("concept"),
    paymentMethod: text("payment_method"),
    periodMonth: text("period_month"),
    paymentDate: text("payment_date"),
    dueDate: text("due_date"),
    paidAt: text("paid_at"),
    notes: text("notes"),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (table) => [
    index("payments_client_id_idx").on(table.clientId),
    index("payments_status_idx").on(table.status),
    index("payments_due_date_idx").on(table.dueDate),
  ]
);

// 6. Conversations
export const conversations = sqliteTable(
  "conversations",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id").references(() => clients.id, { onDelete: "set null" }),
    phone: text("phone"),
    channel: text("channel").notNull().default("whatsapp"),
    direction: text("direction").notNull(),
    message: text("message").notNull(),
    status: text("status").notNull().default("received"),
    messageAt: text("message_at").notNull().default(nowIso),
    metaMessageId: text("meta_message_id"),
    metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
    createdAt: text("created_at").notNull().default(nowIso),
    updatedAt: text("updated_at").notNull().default(nowIso),
  },
  (table) => [
    index("conversations_client_id_idx").on(table.clientId),
    index("conversations_phone_idx").on(table.phone),
    index("conversations_message_at_idx").on(table.messageAt),
  ]
);

// Relations
export const clientsRelations = relations(clients, ({ many }) => ({
  trainingPlans: many(trainingPlans),
  sessions: many(sessions),
  measurements: many(measurements),
  payments: many(payments),
  conversations: many(conversations),
}));

export const trainingPlansRelations = relations(trainingPlans, ({ one, many }) => ({
  client: one(clients, { fields: [trainingPlans.clientId], references: [clients.id] }),
  sessions: many(sessions),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  client: one(clients, { fields: [sessions.clientId], references: [clients.id] }),
  trainingPlan: one(trainingPlans, {
    fields: [sessions.trainingPlanId],
    references: [trainingPlans.id],
  }),
}));

export const measurementsRelations = relations(measurements, ({ one }) => ({
  client: one(clients, { fields: [measurements.clientId], references: [clients.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  client: one(clients, { fields: [payments.clientId], references: [clients.id] }),
}));

export const conversationsRelations = relations(conversations, ({ one }) => ({
  client: one(clients, { fields: [conversations.clientId], references: [clients.id] }),
}));

export type ClientRow = typeof clients.$inferSelect;
export type NewClientRow = typeof clients.$inferInsert;
