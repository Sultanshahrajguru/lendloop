import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireUser } from "./lib/auth";
import { cleanCategory, cleanCondition, cleanText } from "./lib/validation";

/**
 * Public, unauthenticated list for the landing page.
 * Data minimisation: name + category only — no owner details, no ids
 * beyond what React needs as a key, nothing about borrowers.
 */
export const publicAvailableTools = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_available", (q) => q.eq("available", true))
      .order("desc")
      .take(100);
    return tools.map((tool) => ({
      id: tool._id,
      name: tool.name,
      category: tool.category,
    }));
  },
});

/** Authenticated catalogue, optionally filtered by category. */
export const listTools = query({
  args: { category: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const tools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) =>
            q.eq("category", cleanCategory(args.category!)),
          )
          .order("desc")
          .take(200)
      : await ctx.db.query("tools").order("desc").take(200);

    return await Promise.all(
      tools.map(async (tool) => {
        const owner = await ctx.db.get(tool.ownerId);
        return {
          id: tool._id,
          ownerId: tool.ownerId,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          available: tool.available,
          isMine: tool.ownerId === me._id,
          ownerTrusted: owner?.trustedLender ?? false,
        };
      }),
    );
  },
});

export const myListings = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", me._id))
      .order("desc")
      .collect();
    return tools.map((tool) => ({
      id: tool._id,
      name: tool.name,
      category: tool.category,
      condition: tool.condition,
      description: tool.description,
      available: tool.available,
    }));
  },
});

const toolFields = {
  name: v.string(),
  category: v.string(),
  condition: v.string(),
  description: v.string(),
};

function validatedToolFields(args: {
  name: string;
  category: string;
  condition: string;
  description: string;
}) {
  return {
    name: cleanText(args.name, "Name", 80),
    category: cleanCategory(args.category),
    condition: cleanCondition(args.condition),
    description: cleanText(args.description, "Description", 500),
  };
}

export const createTool = mutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const now = Date.now();
    return await ctx.db.insert("tools", {
      ownerId: me._id,
      ...validatedToolFields(args),
      available: true,
      createdAt: now,
      updatedAt: now,
    });
  },
});

/** Owners may edit only their own listings (admins included). */
export const updateTool = mutation({
  args: { toolId: v.id("tools"), ...toolFields },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("Tool not found");
    if (tool.ownerId !== me._id) {
      throw new Error("You can only edit your own listings");
    }
    await ctx.db.patch(args.toolId, {
      ...validatedToolFields(args),
      updatedAt: Date.now(),
    });
  },
});

/** Owners delete their own listings; admins may remove any listing. */
export const deleteTool = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("Tool not found");
    if (tool.ownerId !== me._id && me.role !== "admin") {
      throw new Error("You can only delete your own listings");
    }
    const activeLoan = await ctx.db
      .query("borrowRequests")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .filter((q) => q.eq(q.field("status"), "approved"))
      .first();
    if (activeLoan) {
      throw new Error("This tool is currently on loan and cannot be removed");
    }
    await ctx.db.delete(args.toolId);
  },
});
