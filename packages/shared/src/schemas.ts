import { z } from "zod";

export const CLIENT_STATUSES = ["active", "inactive", "prospect"] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const CLIENT_GENDERS = ["male", "female", "other"] as const;
export type ClientGender = (typeof CLIENT_GENDERS)[number];

export const PLAN_STATUSES = ["active", "completed", "paused"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const SESSION_STATUSES = ["scheduled", "completed", "cancelled", "no_show"] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const PAYMENT_STATUSES = ["pending", "paid", "overdue", "cancelled"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const CONVERSATION_CHANNELS = ["whatsapp", "manual"] as const;
export type ConversationChannel = (typeof CONVERSATION_CHANNELS)[number];

export const CONVERSATION_DIRECTIONS = ["inbound", "outbound"] as const;
export type ConversationDirection = (typeof CONVERSATION_DIRECTIONS)[number];

export const E164_PHONE_REGEX = /^\+[1-9]\d{1,14}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const phoneSchema = z
  .string()
  .trim()
  .regex(E164_PHONE_REGEX, "Phone must be in E.164 format (e.g. +34612345678)");

const isoDateSchema = z
  .string()
  .regex(ISO_DATE_REGEX, "Date must be in YYYY-MM-DD format");

const clientBaseFields = {
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  name: z.string().trim().min(1).max(200).optional(),
  phone: phoneSchema,
  email: z.string().trim().email("Invalid email address").optional().nullable(),
  birthDate: isoDateSchema.optional().nullable(),
  gender: z.enum(CLIENT_GENDERS).optional().nullable(),
  goals: z.string().trim().max(2000).optional().nullable(),
  medicalNotes: z.string().trim().max(2000).optional().nullable(),
  status: z.enum(CLIENT_STATUSES).default("prospect"),
  planType: z.string().trim().max(100).optional().nullable(),
  monthlyFee: z.number().positive("Monthly fee must be positive").optional().nullable(),
  notes: z.string().trim().max(4000).optional().nullable(),
};

export const createClientSchema = z
  .object(clientBaseFields)
  .superRefine((data, ctx) => {
    const hasSplitName = Boolean(data.firstName && data.lastName);
    const hasFullName = Boolean(data.name && data.name.trim().length > 0);
    if (!hasSplitName && !hasFullName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["firstName"],
        message: "Provide either 'firstName' and 'lastName', or 'name'",
      });
    }
  })
  .transform((data) => {
    let firstName = data.firstName?.trim() ?? "";
    let lastName = data.lastName?.trim() ?? "";

    if ((!firstName || !lastName) && data.name) {
      const parts = data.name.trim().split(/\s+/);
      firstName = firstName || parts[0] || "";
      lastName = lastName || parts.slice(1).join(" ") || "-";
    }

    return {
      firstName,
      lastName,
      phone: data.phone,
      email: data.email ?? null,
      birthDate: data.birthDate ?? null,
      gender: data.gender ?? null,
      goals: data.goals ?? null,
      medicalNotes: data.medicalNotes ?? null,
      status: data.status,
      planType: data.planType ?? null,
      monthlyFee: data.monthlyFee ?? null,
      notes: data.notes ?? null,
    };
  });

export type CreateClientInput = z.input<typeof createClientSchema>;
export type NormalizedCreateClient = z.output<typeof createClientSchema>;

export const updateClientSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().min(1).max(100).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    phone: phoneSchema.optional(),
    email: z.string().trim().email("Invalid email address").optional().nullable(),
    birthDate: isoDateSchema.optional().nullable(),
    gender: z.enum(CLIENT_GENDERS).optional().nullable(),
    goals: z.string().trim().max(2000).optional().nullable(),
    medicalNotes: z.string().trim().max(2000).optional().nullable(),
    status: z.enum(CLIENT_STATUSES).optional(),
    planType: z.string().trim().max(100).optional().nullable(),
    monthlyFee: z.number().positive("Monthly fee must be positive").optional().nullable(),
    notes: z.string().trim().max(4000).optional().nullable(),
  })
  .transform((data) => {
    const { name, ...rest } = data;
    if (name && (!rest.firstName || !rest.lastName)) {
      const parts = name.trim().split(/\s+/);
      return {
        ...rest,
        firstName: rest.firstName ?? parts[0],
        lastName: rest.lastName ?? (parts.slice(1).join(" ") || "-"),
      };
    }
    return rest;
  });

export type UpdateClientInput = z.input<typeof updateClientSchema>;

export const listClientsQuerySchema = z.object({
  status: z.enum(CLIENT_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const createTrainingPlanSchema = z.object({
  clientId: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  daysPerWeek: z.number().int().min(1).max(7).optional().nullable(),
  planDetails: z.record(z.unknown()).default({}),
  status: z.enum(PLAN_STATUSES).default("active"),
  startDate: isoDateSchema.optional().nullable(),
  endDate: isoDateSchema.optional().nullable(),
});

export const createSessionSchema = z.object({
  clientId: z.string().uuid(),
  trainingPlanId: z.string().uuid().optional().nullable(),
  scheduledAt: z.string().datetime({ offset: true }),
  completedAt: z.string().datetime({ offset: true }).optional().nullable(),
  durationMinutes: z.number().int().positive().default(60),
  status: z.enum(SESSION_STATUSES).default("scheduled"),
  notes: z.string().trim().max(4000).optional().nullable(),
});

export const createMeasurementSchema = z.object({
  clientId: z.string().uuid(),
  measuredAt: isoDateSchema.optional(),
  weightKg: z.number().positive().optional().nullable(),
  heightCm: z.number().positive().optional().nullable(),
  bodyFatPct: z.number().min(0).max(100).optional().nullable(),
  muscleMassKg: z.number().positive().optional().nullable(),
  circumferences: z.record(z.number().positive()).default({}),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const createPaymentSchema = z.object({
  clientId: z.string().uuid(),
  amount: z.number().positive("Amount must be greater than 0"),
  currency: z.string().trim().length(3).default("EUR"),
  status: z.enum(PAYMENT_STATUSES).default("pending"),
  concept: z.string().trim().max(255).optional().nullable(),
  paymentMethod: z.string().trim().max(100).optional().nullable(),
  periodMonth: z.string().trim().max(20).optional().nullable(),
  paymentDate: isoDateSchema.optional().nullable(),
  dueDate: isoDateSchema.optional().nullable(),
  paidAt: z.string().datetime({ offset: true }).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const createConversationSchema = z.object({
  clientId: z.string().uuid().optional().nullable(),
  phone: phoneSchema.optional().nullable(),
  channel: z.enum(CONVERSATION_CHANNELS).default("whatsapp"),
  direction: z.enum(CONVERSATION_DIRECTIONS),
  message: z.string().trim().min(1, "Message cannot be empty"),
  status: z.string().trim().default("received"),
  messageAt: z.string().datetime({ offset: true }).optional(),
  metaMessageId: z.string().trim().optional().nullable(),
  metadata: z.record(z.unknown()).default({}),
});

export interface ClientDTO {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  email: string | null;
  birthDate: string | null;
  gender: ClientGender | null;
  goals: string | null;
  medicalNotes: string | null;
  status: ClientStatus;
  planType: string | null;
  monthlyFee: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}
