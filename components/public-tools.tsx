"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

/**
 * Read-only public list. The Convex query behind this returns name +
 * category only — no owner details ever reach the browser here.
 */
export function PublicTools() {
  const tools = useQuery(api.tools.publicAvailableTools);
  if (tools === undefined) return <p className="muted">Loading tools…</p>;
  if (tools.length === 0) {
    return (
      <p className="muted">
        No tools are available right now. Sign in to list the first one.
      </p>
    );
  }
  return (
    <ul className="tool-grid">
      {tools.map((tool: { id: string; name: string; category: string }) => (
        <li key={tool.id} className="card">
          <span className="card-title">{tool.name}</span>
          <span className="badge">{tool.category}</span>
        </li>
      ))}
    </ul>
  );
}
