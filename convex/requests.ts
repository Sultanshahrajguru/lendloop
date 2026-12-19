import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { requireAdmin, requireUser } from "./lib/auth";
import { cleanDateRange } from "./lib/validation";

/**
 * Borrow requests / loans.
 *
 * RBAC summary (all enforced here, server-side):
 * - create: any signed-in user, never for their own tool.
 * - approve/decline: only the tool owner, only while pending.
 * - mark returned: the owner or the borrower of an approved loan.
 * - cancel: only the borrower, only while pending.
 * - view all loans: admin only.
 */

async function scheduleNotification(
  ctx: MutationCtx,
  request: Doc<"borrowRequests">,
  eventType: string,
  recipientId: Id<"users">,
) {
  // Deterministic idempotency key: one notification per status change.
  const eventId = `${request._id}:${eventType}:${request.updatedAt}`;
  await ctx.scheduler.runAfter(0, internal.webhooks.notifyRequestEvent, {
    eventId,
    eventType,
    requestId: request._id,
    status: request.status,
    // Minimal fields only: no names, emails, or descriptions leave Convex.
    recipientUserId: recipientId,
  });
}

async function present(
  ctx: QueryCtx,
  requests: Doc<"borrowRequests">[],
) {
  return await Promise.all(
    requests.map(async (request) => {
      const tool = await ctx.db.get(request.toolId);
      return {
        id: request._id,
        toolId: request.toolId,
        toolName: tool?.name ?? "(removed listing)",
        borrowerId: request.borrowerId,
        ownerId: request.ownerId,
        startDate: request.startDate,
        endDate: request.endDate,
        status: request.status,
        reminderSentAt: request.reminderSentAt ?? null,
        lastAutomationActivity: request.lastAutomationActivity ?? null,
      };
    }),
  );
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const requests = await ctx.db
      .query("borrowRequests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
      .order("desc")
      .collect();
    return await present(ctx, requests);
  },
});

export const incomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const requests = await ctx.db
      .query("borrowRequests")
      .withIndex("by_owner", (q) => q.eq("ownerId", me._id))
      .order("desc")
      .collect();
    return await present(ctx, requests);
  },
});

/** Admin only: every loan in the system. */
export const allLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const requests = await ctx.db
      .query("borrowRequests")
      .order("desc")
      .take(500);
    return await present(ctx, requests);
  },
});

export const createRequest = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const { startDate, endDate } = cleanDateRange(args.startDate, args.endDate);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("Tool not found");
    if (tool.ownerId === me._id) {
      throw new Error("You cannot borrow your own tool");
    }
    if (!tool.available) throw new Error("This tool is currently on loan");

    const duplicate = await ctx.db
      .query("borrowRequests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
      .filter((q) =>
        q.and(
          q.eq(q.field("toolId"), args.toolId),
          q.eq(q.field("status"), "pending"),
        ),
      )
      .first();
    if (duplicate) {
      throw new Error("You already have a pending request for this tool");
    }

    const now = Date.now();
    const requestId = await ctx.db.insert("borrowRequests", {
      toolId: args.toolId,
      borrowerId: me._id,
      ownerId: tool.ownerId,
      startDate,
      endDate,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    const request = await ctx.db.get(requestId);
    if (request) {
      await scheduleNotification(ctx, request, "request.created", tool.ownerId);
    }
    return requestId;
  },
});

async function loadRequest(ctx: MutationCtx, requestId: Id<"borrowRequests">) {
  const request = await ctx.db.get(requestId);
  if (!request) throw new Error("Request not found");
  return request;
}

export const approveRequest = mutation({
  args: { requestId: v.id("borrowRequests") },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const request = await loadRequest(ctx, args.requestId);
    if (request.ownerId !== me._id) {
      throw new Error("Only the tool owner can approve requests");
    }
    if (request.status !== "pending") {
      throw new Error("Only pending requests can be approved");
    }
    const tool = await ctx.db.get(request.toolId);
    if (!tool) throw new Error("Tool not found");
    if (!tool.available) throw new Error("This tool is already on loan");

    const now = Date.now();
    await ctx.db.patch(args.requestId, { status: "approved", updatedAt: now });
    await ctx.db.patch(request.toolId, { available: false, updatedAt: now });
    const updated = await loadRequest(ctx, args.requestId);
    await scheduleNotification(ctx, updated, "request.approved", request.borrowerId);
  },
});

export const declineRequest = mutation({
  args: { requestId: v.id("borrowRequests") },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const request = await loadRequest(ctx, args.requestId);
    if (request.ownerId !== me._id) {
      throw new Error("Only the tool owner can decline requests");
    }
    if (request.status !== "pending") {
      throw new Error("Only pending requests can be declined");
    }
    await ctx.db.patch(args.requestId, {
      status: "declined",
      updatedAt: Date.now(),
    });
    const updated = await loadRequest(ctx, args.requestId);
    await scheduleNotification(ctx, updated, "request.declined", request.borrowerId);
  },
});

export const cancelRequest = mutation({
  args: { requestId: v.id("borrowRequests") },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const request = await loadRequest(ctx, args.requestId);
    if (request.borrowerId !== me._id) {
      throw new Error("Only the borrower can cancel their request");
    }
    if (request.status !== "pending") {
      throw new Error("Only pending requests can be cancelled");
    }
    await ctx.db.patch(args.requestId, {
      status: "cancelled",
      updatedAt: Date.now(),
    });
    const updated = await loadRequest(ctx, args.requestId);
    await scheduleNotification(ctx, updated, "request.cancelled", request.ownerId);
  },
});

export const markReturned = mutation({
  args: { requestId: v.id("borrowRequests") },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const request = await loadRequest(ctx, args.requestId);
    if (request.ownerId !== me._id && request.borrowerId !== me._id) {
      throw new Error("Only the owner or borrower can mark a loan returned");
    }
    if (request.status !== "approved") {
      throw new Error("Only approved loans can be marked returned");
    }
    const now = Date.now();
    await ctx.db.patch(args.requestId, { status: "returned", updatedAt: now });
    const tool = await ctx.db.get(request.toolId);
    if (tool) {
      await ctx.db.patch(request.toolId, { available: true, updatedAt: now });
    }
    const updated = await loadRequest(ctx, args.requestId);
    const recipient =
      me._id === request.ownerId ? request.borrowerId : request.ownerId;
    await scheduleNotification(ctx, updated, "loan.returned", recipient);
  },
});
