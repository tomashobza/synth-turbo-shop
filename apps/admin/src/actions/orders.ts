"use server";

import { ORDER_STATUS_LABELS } from "@turbo-shop/core";
import { transitionOrder } from "@turbo-shop/db";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { type FormState, orderTransitionSchema } from "@/lib/forms";
import { requireAdmin } from "@/lib/session";

export async function transitionOrderAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = orderTransitionSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error", message: "Invalid request" };
  const result = await transitionOrder(db(), parsed.data.orderId, parsed.data.to);
  if (!result.ok) {
    return {
      status: "error",
      message:
        result.error === "not_found"
          ? "Order not found"
          : `Cannot change a ${ORDER_STATUS_LABELS[result.error.invalid.from].toLowerCase()} order to ${ORDER_STATUS_LABELS[result.error.invalid.to].toLowerCase()}`,
    };
  }
  revalidatePath(`/orders/${parsed.data.orderId}`);
  revalidatePath("/orders");
  return {
    status: "success",
    message: `Order marked ${ORDER_STATUS_LABELS[result.value.status].toLowerCase()}`,
  };
}
