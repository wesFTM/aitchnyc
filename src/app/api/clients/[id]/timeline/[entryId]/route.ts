import { NextResponse } from "next/server";
import { parseTimelineBody, parseTimelineKind } from "@/lib/client-pipeline";
import { isUser, jsonError, requireAdmin } from "@/lib/http";
import { deleteClientTimeline, findClientTimelineEntry, findUserById, updateClientTimeline } from "@/lib/queries";
import { revalidateClientPages } from "@/lib/revalidate-client";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; entryId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const admin = await requireAdmin();
  if (!isUser(admin)) return admin;
  const { id, entryId } = await context.params;
  const client = await findUserById(id);
  if (!client || client.role !== "client") return jsonError("Client not found.", 404);
  const existing = await findClientTimelineEntry(entryId, id);
  if (!existing) return jsonError("That timeline entry was not found.", 404);
  const body = (await request.json().catch(() => null)) as { kind?: unknown; body?: unknown } | null;
  const kind = parseTimelineKind(body?.kind);
  if (typeof kind !== "string") return jsonError(kind.error);
  const text = parseTimelineBody(body?.body);
  if (typeof text !== "string") return jsonError(text.error);
  await updateClientTimeline(entryId, id, kind, text);
  revalidateClientPages(client.share_token);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const admin = await requireAdmin();
  if (!isUser(admin)) return admin;
  const { id, entryId } = await context.params;
  const client = await findUserById(id);
  if (!client || client.role !== "client") return jsonError("Client not found.", 404);
  const existing = await findClientTimelineEntry(entryId, id);
  if (!existing) return jsonError("That timeline entry was not found.", 404);
  await deleteClientTimeline(entryId, id);
  revalidateClientPages(client.share_token);
  return NextResponse.json({ ok: true });
}
