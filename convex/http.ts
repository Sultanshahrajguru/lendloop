import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { verifyPayload } from "./lib/security";

/**
 * Signed HTTP endpoints consumed by the n8n overdue-reminders workflow.
 *
 * Every request must carry:
 *   x-lendloop-timestamp: <unix ms>
 *   x-lendloop-signature: hex(HMAC_SHA256(secret, `${timestamp}.${payload}`))
 * where payload is the raw request body for POST, and the literal
 * string "GET:/overdue-loans" for the GET. Unsigned, stale, or
 * tampered requests get a 401 and nothing else.
 */

const http = httpRouter();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function authorised(
  request: Request,
  payload: string,
): Promise<boolean> {
  const secret = process.env.N8N_WEBHOOK_SECRET ?? "";
  return await verifyPayload(
    secret,
    payload,
    request.headers.get("x-lendloop-timestamp"),
    request.headers.get("x-lendloop-signature"),
  );
}

http.route({
  path: "/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    if (!(await authorised(request, "GET:/overdue-loans"))) {
      return json({ error: "Invalid signature" }, 401);
    }
    const loans = await ctx.runQuery(internal.automation.overdueLoans, {});
    return json({ loans });
  }),
});

http.route({
  path: "/reminder-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    if (!(await authorised(request, rawBody))) {
      return json({ error: "Invalid signature" }, 401);
    }
    let body: { requestId?: string; idempotencyKey?: string };
    try {
      body = JSON.parse(rawBody) as typeof body;
    } catch {
      return json({ error: "Body must be JSON" }, 400);
    }
    if (!body.requestId || !body.idempotencyKey) {
      return json(
        { error: "requestId and idempotencyKey are required" },
        400,
      );
    }
    try {
      const result = await ctx.runMutation(
        internal.automation.recordReminder,
        {
          // Validated by Convex arg validators in recordReminder.
          requestId: body.requestId as never,
          idempotencyKey: body.idempotencyKey,
        },
      );
      return json({ ok: true, duplicate: result.duplicate });
    } catch {
      return json({ error: "Could not record reminder" }, 400);
    }
  }),
});

export default http;
