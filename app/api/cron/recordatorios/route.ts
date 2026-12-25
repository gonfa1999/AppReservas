import { createHash, timingSafeEqual } from "node:crypto";
import { sendReminders } from "@/lib/mail";

export const maxDuration = 60;
const h = (s: string) => createHash("sha256").update(s).digest();

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(h(req.headers.get("authorization") ?? ""), h(`Bearer ${secret}`)))
    return Response.json({ error: "No autorizado" }, { status: 401 });
  return Response.json(await sendReminders());
}
