import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

/**
 * Clerk session handling. Route protection is intentionally light
 * here (the dashboard renders a sign-in prompt when signed out);
 * the real authorisation boundary is Convex function-level RBAC.
 * Skipped entirely when Clerk keys are absent (setup mode).
 */
const clerk = clerkMiddleware();

export default function proxy(
  request: Parameters<typeof clerk>[0],
  event: Parameters<typeof clerk>[1],
) {
  if (
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
    !process.env.CLERK_SECRET_KEY
  ) {
    return NextResponse.next();
  }
  return clerk(request, event);
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
