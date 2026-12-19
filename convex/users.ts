import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getCurrentUser, requireAdmin, roleForClerkId } from "./lib/auth";

/**
 * Called by the client after Clerk sign-in. Creates the LendLoop user
 * record on first sight and keeps the role in sync with the
 * ADMIN_CLERK_IDS bootstrap list. Stores no email or name.
 */
export const ensureCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");
    const role = roleForClerkId(identity.subject);
    const existing = await getCurrentUser(ctx);
    if (existing) {
      if (existing.role !== role) {
        await ctx.db.patch(existing._id, { role });
      }
      return existing._id;
    }
    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      role,
      trustedLender: false,
      createdAt: Date.now(),
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    return {
      id: user._id,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

/** Admin only: mark (or unmark) a lender as trusted. */
export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("User not found");
    await ctx.db.patch(args.userId, { trustedLender: args.trusted });
  },
});
