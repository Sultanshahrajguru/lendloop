import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

/**
 * Server-side authorisation helpers.
 *
 * Every public Convex function that touches user data goes through
 * requireUser()/requireAdmin(). The UI hiding a button is never the
 * security boundary — these checks are.
 */

function adminClerkIds(): Set<string> {
  // Bootstrap admins without a database edit: set ADMIN_CLERK_IDS in the
  // Convex deployment environment (comma-separated Clerk user ids).
  return new Set(
    (process.env.ADMIN_CLERK_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export async function getCurrentUser(
  ctx: QueryCtx | MutationCtx,
): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

export async function requireUser(
  ctx: QueryCtx | MutationCtx,
): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated");
  const user = await getCurrentUser(ctx);
  if (!user) {
    throw new Error("User record not found — call users.ensureCurrentUser first");
  }
  return user;
}

export async function requireAdmin(
  ctx: QueryCtx | MutationCtx,
): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw new Error("Admin role required");
  return user;
}

/** Role a Clerk id should hold, honouring the env bootstrap list. */
export function roleForClerkId(clerkId: string): "admin" | "user" {
  return adminClerkIds().has(clerkId) ? "admin" : "user";
}
