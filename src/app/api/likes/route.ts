import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getCurrentUser } from "@/lib/auth";
import { setListingReaction } from "@/lib/queries";
import { parseReaction } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "client") return jsonError("Sign in to mark a listing.", 401);
  const parsed = parseReaction(await request.json().catch(() => null));
  if ("error" in parsed) return jsonError(parsed.error);
  const saved = await setListingReaction(user.id, parsed.propertyId, parsed.reaction);
  if (!saved) return jsonError("That listing isn't on this page.", 404);
  revalidatePath("/account");
  revalidatePath(`/properties/${parsed.propertyId}`);
  revalidatePath("/admin/clients");
  revalidatePath(`/admin/properties/${parsed.propertyId}`);
  return NextResponse.json({ ok: true, reaction: parsed.reaction });
}
