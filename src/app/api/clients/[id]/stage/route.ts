import { NextResponse } from "next/server";
import { parseClientStage } from "@/lib/client-pipeline";
import { isUser, jsonError, requireAdmin } from "@/lib/http";
import { findUserById, setClientStage } from "@/lib/queries";
import { revalidateClientPages } from "@/lib/revalidate-client";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const admin = await requireAdmin();
  if (!isUser(admin)) return admin;
  const { id } = await context.params;
  const client = await findUserById(id);
  if (!client || client.role !== "client") return jsonError("Client not found.", 404);
  const body = (await request.json().catch(() => null)) as { stage?: unknown } | null;
  const stage = parseClientStage(body?.stage);
  if (typeof stage !== "string") return jsonError(stage.error);
  await setClientStage(id, stage);
  revalidateClientPages(client.share_token);
  return NextResponse.json({ ok: true, stage });
}
