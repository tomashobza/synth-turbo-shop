"use server";

import { placeOrder } from "@turbo-shop/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentCart } from "@/lib/cart";
import { db } from "@/lib/db";
import { payments } from "@/lib/payments";
import { getCurrentUser } from "@/lib/session";
import {
  type FormState,
  checkoutSchema,
  fieldErrors,
  formValues,
  parseExpiry,
} from "@/lib/validation";

const CARD_FIELDS = ["cardNumber", "cardCvc", "cardExpiry"];

export async function placeOrderAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = formValues(form, CARD_FIELDS);
  const parsed = checkoutSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error),
      values,
    };
  }
  const [cart, user] = await Promise.all([getCurrentCart(), getCurrentUser()]);
  if (!cart || cart.items.length === 0) {
    return { status: "error", message: "Your cart is empty.", values };
  }
  const f = parsed.data;
  const expiry = parseExpiry(f.cardExpiry);
  const result = await placeOrder(
    db(),
    {
      cartId: cart.id,
      userId: user?.id ?? null,
      email: f.email,
      shippingMethod: f.shippingMethod,
      address: {
        name: f.name,
        line1: f.line1,
        line2: f.line2 || null,
        city: f.city,
        region: f.region || null,
        postalCode: f.postalCode,
        country: f.country,
      },
      card: {
        number: f.cardNumber,
        expMonth: expiry.month,
        expYear: expiry.year,
        cvc: f.cardCvc,
        holderName: f.cardName,
      },
    },
    { payments: payments() },
  );

  if (!result.ok) {
    const e = result.error;
    switch (e.type) {
      case "payment_failed":
        return {
          status: "error",
          message: e.message,
          fieldErrors: { cardNumber: e.message },
          values,
        };
      case "out_of_stock":
        return {
          status: "error",
          message: `Not enough stock for ${e.shortages.map((s) => `${s.name} (${s.available} left)`).join(", ")}. Please update your cart.`,
          values,
        };
      case "unsupported_destination":
        return { status: "error", message: e.message, fieldErrors: { country: e.message }, values };
      case "invalid_cart":
        return { status: "error", message: e.message, values };
      case "empty_cart":
      case "cart_not_found":
        return { status: "error", message: "Your cart is empty.", values };
    }
  }
  revalidatePath("/", "layout");
  redirect(`/orders/${result.value.publicToken}`);
}
