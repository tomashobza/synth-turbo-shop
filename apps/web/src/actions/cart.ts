"use server";

import {
  type CartError,
  addItem,
  addPromoCode,
  removeItem,
  removePromoCode,
  setItemQuantity,
} from "@turbo-shop/db";
import { revalidatePath } from "next/cache";
import { ensureCartId, getCurrentCart } from "@/lib/cart";
import { db } from "@/lib/db";
import { type FormState, cartItemSchema, promoCodeSchema } from "@/lib/validation";

const CART_ERRORS: Record<CartError, string> = {
  product_not_found: "That product no longer exists.",
  product_unavailable: "That product is no longer available.",
  insufficient_stock: "Sorry, we do not have that many in stock.",
  invalid_quantity: "Please choose a valid quantity.",
};

export async function addToCartAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = cartItemSchema.safeParse({
    productId: form.get("productId"),
    quantity: form.get("quantity") ?? 1,
  });
  if (!parsed.success || parsed.data.quantity < 1) {
    return { status: "error", message: "Please choose a valid quantity." };
  }
  const cartId = await ensureCartId();
  const result = await addItem(db(), cartId, parsed.data.productId, parsed.data.quantity);
  if (!result.ok) return { status: "error", message: CART_ERRORS[result.error] };
  revalidatePath("/", "layout");
  return { status: "success", message: `Added to cart (${result.value} in cart)` };
}

export async function updateCartItemAction(form: FormData): Promise<void> {
  const cart = await getCurrentCart();
  const parsed = cartItemSchema.safeParse({
    productId: form.get("productId"),
    quantity: form.get("quantity"),
  });
  if (!cart || !parsed.success) return;
  const outcome = await setItemQuantity(db(), cart.id, parsed.data.productId, parsed.data.quantity);
  // Asking for more than we have still leaves the cart at the maximum available.
  if (!outcome.ok && outcome.error === "insufficient_stock") {
    const item = cart.items.find((i) => i.product.id === parsed.data.productId);
    if (item) await setItemQuantity(db(), cart.id, item.product.id, item.product.stock.available);
  }
  revalidatePath("/", "layout");
}

export async function removeCartItemAction(form: FormData): Promise<void> {
  const cart = await getCurrentCart();
  const productId = form.get("productId");
  if (!cart || typeof productId !== "string") return;
  await removeItem(db(), cart.id, productId);
  revalidatePath("/", "layout");
}

export async function applyPromoCodeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = promoCodeSchema.safeParse(form.get("code"));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message };
  const cartId = await ensureCartId();
  await addPromoCode(db(), cartId, parsed.data);
  revalidatePath("/cart");
  return { status: "success", message: `Code ${parsed.data.toUpperCase()} added` };
}

export async function removePromoCodeAction(form: FormData): Promise<void> {
  const cart = await getCurrentCart();
  const code = form.get("code");
  if (!cart || typeof code !== "string") return;
  await removePromoCode(db(), cart.id, code);
  revalidatePath("/cart");
}
