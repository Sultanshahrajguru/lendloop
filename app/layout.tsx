import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "LendLoop — Borrow what you need. Lend what you don’t.",
  description:
    "A neighbourhood tool-lending board: list tools you are willing to lend and borrow from neighbours.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <header className="site-header">
            <Link href="/" className="brand">
              LendLoop
            </Link>
            <nav>
              <Link href="/dashboard">Dashboard</Link>
            </nav>
          </header>
          <main className="container">{children}</main>
          <footer className="site-footer">
            Borrow what you need. Lend what you don’t.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
