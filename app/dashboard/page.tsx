import Link from "next/link";
import { SignedIn, SignedOut, UserButton } from "@clerk/nextjs";
import { Dashboard } from "@/components/dashboard";
import { SetupNotice } from "@/components/providers";
import { isConfigured } from "@/lib/config";

export default function DashboardPage() {
  if (!isConfigured) {
    return (
      <>
        <h1>Dashboard</h1>
        <SetupNotice />
      </>
    );
  }
  return (
    <>
      <div className="row row-between">
        <h1>Dashboard</h1>
        <SignedIn>
          <UserButton />
        </SignedIn>
      </div>
      <SignedOut>
        <p className="muted">You need to sign in to lend or borrow tools.</p>
        <Link className="button" href="/sign-in">
          Sign in to lend or borrow
        </Link>
      </SignedOut>
      <SignedIn>
        <Dashboard />
      </SignedIn>
    </>
  );
}
