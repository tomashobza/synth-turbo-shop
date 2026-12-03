"use server";

import { adjustInventory } from "@turbo-shop/db";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { type FormState, adjustmentSchema, fieldErrors } from "@/lib/forms";
import { requireAdmin } from "@/lib/session";

export async function adjustStockAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = adjustmentSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return { status: "error", message: Object.values(fieldErrors(parsed.error))[0] };
  const result = await adjustInventory(db(), parsed.data);
  if (!result.ok) return { status: "error", message: result.error };
  revalidatePath("/inventory");
  revalidatePath(`/products/${parsed.data.productId}`);
  return { status: "success", message: `On hand is now ${result.value.onHand}` };
}
