/**
 * Shared configuration flags. Kept out of client components so server
 * components read real values (exports from "use client" modules are
 * client references when imported on the server).
 */
export const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
export const clerkPublishableKey =
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

/** True when Clerk + Convex keys are present (live mode vs setup mode). */
export const isConfigured = Boolean(convexUrl && clerkPublishableKey);
