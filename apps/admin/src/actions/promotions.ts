"use server";

import {
  DuplicatePromotionCodeError,
  createPromotion,
  deletePromotion,
  setPromotionActive,
  updatePromotion,
} from "@turbo-shop/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  type FormState,
  fieldErrors,
  formToObject,
  promotionFormSchema,
  toPromotionInput,
} from "@/lib/forms";
import { requireAdmin } from "@/lib/session";

export async function savePromotionAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = promotionFormSchema.safeParse(formToObject(form, ["targetIds"]));
  if (!parsed.success)
    return {
      status: "error",
      message: "Please fix the errors below.",
      fieldErrors: fieldErrors(parsed.error),
    };
  const input = toPromotionInput(parsed.data);
  if (!input.ok)
    return { status: "error", message: "Please fix the errors below.", fieldErrors: input.errors };
  const id = form.get("id");
  try {
    if (typeof id === "string" && id) await updatePromotion(db(), id, input.value);
    else await createPromotion(db(), input.value);
  } catch (error) {
    if (error instanceof DuplicatePromotionCodeError) {
      return { status: "error", fieldErrors: { code: error.message } };
    }
    throw error;
  }
  revalidatePath("/promotions");
  redirect("/promotions?saved=1");
}

export async function togglePromotionAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = form.get("id");
  if (typeof id === "string") await setPromotionActive(db(), id, form.get("active") === "true");
  revalidatePath("/promotions");
}

export async function deletePromotionAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = form.get("id");
  if (typeof id === "string") await deletePromotion(db(), id);
  revalidatePath("/promotions");
}
