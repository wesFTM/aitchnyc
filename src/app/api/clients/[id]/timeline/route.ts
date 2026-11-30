import { NextResponse } from "next/server";
import { parseTimelineBody, parseTimelineKind } from "@/lib/client-pipeline";
import { isUser, jsonError, requireAdmin } from "@/lib/http";
import { findUserById, insertClientTimeline } from "@/lib/queries";
import { revalidateClientPages } from "@/lib/revalidate-client";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const admin = await requireAdmin();
  if (!isUser(admin)) return admin;
  const { id } = await context.params;
  const client = await findUserById(id);
  if (!client || client.role !== "client") return jsonError("Client not found.", 404);
  const body = (await request.json().catch(() => null)) as { kind?: unknown; body?: unknown } | null;
  const kind = parseTimelineKind(body?.kind);
  if (typeof kind !== "string") return jsonError(kind.error);
  const text = parseTimelineBody(body?.body);
  if (typeof text !== "string") return jsonError(text.error);
  const entry = await insertClientTimeline(id, kind, text);
  revalidateClientPages(client.share_token);
  return NextResponse.json({ entry });
}
