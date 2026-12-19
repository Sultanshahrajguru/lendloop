import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { todayIso } from "./lib/validation";

/**
 * Internal functions behind the signed HTTP endpoints in http.ts.
 * They are internal-only: the only way in is the HMAC-verified
 * HTTP layer, never a direct client call.
 */

export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = todayIso();
    const approved = await ctx.db
      .query("borrowRequests")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();
    const overdue = approved.filter((loan) => loan.endDate < today);
    return await Promise.all(
      overdue.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        return {
          // Minimal fields for the reminder workflow: ids + dates +
          // tool name. No borrower name/email is stored or sent;
          // n8n resolves contact details in its own credential store
          // if a real channel replaces the mock notifier.
          requestId: loan._id,
          borrowerId: loan.borrowerId,
          toolName: tool?.name ?? "(removed listing)",
          endDate: loan.endDate,
          reminderSentAt: loan.reminderSentAt ?? null,
        };
      }),
    );
  },
});

export const recordReminder = internalMutation({
  args: {
    requestId: v.id("borrowRequests"),
    idempotencyKey: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
    if (existing) return { duplicate: true };

    const loan = await ctx.db.get(args.requestId);
    if (!loan) throw new Error("Loan not found");

    const now = Date.now();
    const detail = `Reminder sent ${todayIso()}`;
    await ctx.db.insert("automationEvents", {
      idempotencyKey: args.idempotencyKey,
      type: "loan.overdue_reminder",
      requestId: args.requestId,
      detail,
      createdAt: now,
    });
    await ctx.db.patch(args.requestId, {
      reminderSentAt: now,
      lastAutomationActivity: detail,
      updatedAt: now,
    });
    return { duplicate: false };
  },
});
