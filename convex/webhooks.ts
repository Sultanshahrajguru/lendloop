import { internalAction, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { signPayload } from "./lib/security";

/**
 * Outbound automation: Convex -> n8n request notifications.
 *
 * - Payload is data-minimised: ids, event type and status only.
 * - Signed with HMAC-SHA256 (see lib/security.ts); n8n verifies.
 * - Stable idempotency key per status change, so n8n retries and
 *   Convex retries cannot produce duplicate notifications downstream
 *   (the workflow dedupes on this key).
 * - Bounded retries with backoff; final failures are recorded in
 *   automationEvents so they are visible, never silent.
 */

export const recordAutomationEvent = internalMutation({
  args: {
    idempotencyKey: v.string(),
    type: v.string(),
    requestId: v.optional(v.id("borrowRequests")),
    detail: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
    if (existing) return { duplicate: true };
    await ctx.db.insert("automationEvents", {
      ...args,
      createdAt: Date.now(),
    });
    if (args.requestId) {
      await ctx.db.patch(args.requestId, {
        lastAutomationActivity: args.detail,
      });
    }
    return { duplicate: false };
  },
});

export const notifyRequestEvent = internalAction({
  args: {
    eventId: v.string(),
    eventType: v.string(),
    requestId: v.id("borrowRequests"),
    status: v.string(),
    recipientUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const url = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!url || !secret) {
      // Automation is optional in local dev; record why nothing was sent.
      await ctx.runMutation(internal.webhooks.recordAutomationEvent, {
        idempotencyKey: `${args.eventId}:skipped`,
        type: args.eventType,
        requestId: args.requestId,
        detail: "Notification skipped: n8n webhook not configured",
      });
      return;
    }

    const payload = JSON.stringify({
      eventId: args.eventId,
      type: args.eventType,
      requestId: args.requestId,
      status: args.status,
      recipientUserId: args.recipientUserId,
    });

    let lastError = "unknown error";
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const { timestamp, signature } = await signPayload(secret, payload);
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-lendloop-timestamp": timestamp,
            "x-lendloop-signature": signature,
            "idempotency-key": args.eventId,
          },
          body: payload,
        });
        if (response.ok) {
          await ctx.runMutation(internal.webhooks.recordAutomationEvent, {
            idempotencyKey: `${args.eventId}:sent`,
            type: args.eventType,
            requestId: args.requestId,
            detail: `Notification sent (${args.eventType})`,
          });
          return;
        }
        lastError = `n8n responded ${response.status}`;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
      }
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
      }
    }

    await ctx.runMutation(internal.webhooks.recordAutomationEvent, {
      idempotencyKey: `${args.eventId}:failed`,
      type: args.eventType,
      requestId: args.requestId,
      detail: `Notification failed after 3 attempts: ${lastError}`,
    });
  },
});
