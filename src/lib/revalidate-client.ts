import { revalidatePath } from "next/cache";

export function revalidateClientPages(shareToken: string | null) {
  revalidatePath("/admin/clients");
  revalidatePath("/account");
  if (shareToken) revalidatePath(`/c/${shareToken}`);
}
