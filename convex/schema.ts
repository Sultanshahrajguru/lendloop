import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const CATEGORIES = [
  "power tools",
  "garden",
  "kitchen",
  "camping",
  "cleaning",
  "automotive",
  "other",
] as const;

export const CONDITIONS = ["like new", "good", "fair", "worn"] as const;

export default defineSchema({
  users: defineTable({
    // Clerk subject id. We deliberately store no email/name here:
    // identity lives in Clerk, LendLoop only needs role + trust state.
    clerkId: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    trustedLender: v.boolean(),
    createdAt: v.number(),
  }).index("by_clerk_id", ["clerkId"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
    // Kept in sync by approve/return mutations so availability
    // queries stay simple and index-friendly.
    available: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_available", ["available"])
    .index("by_category", ["category"]),

  borrowRequests: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    ownerId: v.id("users"),
    // ISO dates (YYYY-MM-DD), validated server-side.
    startDate: v.string(),
    endDate: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("returned"),
      v.literal("cancelled"),
    ),
    reminderSentAt: v.optional(v.number()),
    // Human-readable last automation step, e.g. "Reminder sent 2026-12-19".
    lastAutomationActivity: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_borrower", ["borrowerId"])
    .index("by_owner", ["ownerId"])
    .index("by_tool", ["toolId"])
    .index("by_status", ["status"]),

  automationEvents: defineTable({
    // Stable key supplied by the sender; unique per logical event so
    // retries / duplicate deliveries never create duplicate records.
    idempotencyKey: v.string(),
    type: v.string(),
    requestId: v.optional(v.id("borrowRequests")),
    detail: v.string(),
    createdAt: v.number(),
  })
    .index("by_idempotency_key", ["idempotencyKey"])
    .index("by_request", ["requestId"]),
});
