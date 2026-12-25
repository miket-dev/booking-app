import { db } from "@/lib/db";
import { decrypt } from "@/server/secret-box";
import { verifyWebhook } from "@/server/webhook";

const MAX_BODY_LENGTH = 20_000;

/** Stands in for an external system: checks the signature and stores nothing. */
export async function POST(request: Request, { params }: RouteContext<"/api/mock-crm/[calendarId]">) {
  if (Number(request.headers.get("Content-Length") ?? Infinity) > MAX_BODY_LENGTH) {
    return Response.json({ error: "too large" }, { status: 413 });
  }
  const { calendarId } = await params;
  const calendar = await db.calendar.findUnique({
    where: { id: calendarId },
    select: { webhookSecret: true },
  });
  const secret = calendar && decrypt(calendar.webhookSecret);
  // The same answer for an unknown calendar, so ids cannot be guessed here.
  if (!secret || !verifyWebhook(secret, request.headers, await request.text())) {
    return Response.json({ error: "invalid signature" }, { status: 401 });
  }
  return Response.json({ received: true });
}
