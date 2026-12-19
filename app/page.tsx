import Link from "next/link";
import { PublicTools } from "@/components/public-tools";
import { SetupNotice } from "@/components/providers";
import { isConfigured } from "@/lib/config";

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <h1>LendLoop</h1>
        <p className="tagline">Borrow what you need. Lend what you don’t.</p>
        <p className="muted">
          A neighbourhood tool-lending board. Browse what is available
          nearby, then sign in to lend your own tools or request to borrow.
        </p>
        {isConfigured ? (
          <Link className="button" href="/sign-in">
            Sign in to lend or borrow
          </Link>
        ) : (
          <SetupNotice />
        )}
      </section>

      <section aria-labelledby="available-heading">
        <h2 id="available-heading">Available now</h2>
        {isConfigured ? (
          <PublicTools />
        ) : (
          <p className="muted">
            The live list of available tools appears here once Convex is
            configured.
          </p>
        )}
      </section>
    </>
  );
}
