"use client";

import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import type { ReactNode } from "react";

import { clerkPublishableKey as clerkKey, convexUrl, isConfigured } from "@/lib/config";

const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

/**
 * Wraps the app in Clerk + Convex when keys are present. Without keys
 * (fresh clone, CI, review) the app still renders and explains what
 * to configure instead of crashing — see README "Setup".
 */
export function Providers({ children }: { children: ReactNode }) {
  if (!isConfigured || !convex) return <>{children}</>;
  return (
    <ClerkProvider publishableKey={clerkKey}>
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        {children}
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}

export function SetupNotice() {
  return (
    <div className="notice" role="status">
      <strong>Setup mode.</strong> Clerk and/or Convex keys are not
      configured yet, so live data and sign-in are disabled. Copy{" "}
      <code>.env.example</code> to <code>.env.local</code> and follow the
      README setup steps.
    </div>
  );
}
