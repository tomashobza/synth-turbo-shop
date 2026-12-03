import {
  type Address,
  MAX_LINE_QUANTITY,
  type Quote,
  type Result,
  type ShippingMethod,
  err,
  normalizeCode,
  ok,
  quoteOrder,
} from "@turbo-shop/core";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { Executor } from "../client.js";
import { cartItems, carts } from "../schema.js";
import { type Product, getProductById, getProductsByIds, toCartLine } from "./catalog.js";
import { getPromotionsForCart } from "./promotions.js";

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface Cart {
  id: string;
  userId: string | null;
  promoCodes: string[];
  items: CartItem[];
}

export type CartError =
  "product_not_found" | "product_unavailable" | "insufficient_stock" | "invalid_quantity";

export const MAX_PROMO_CODES = 3;

export async function createCart(db: Executor, userId: string | null = null): Promise<string> {
  const [row] = await db.insert(carts).values({ userId }).returning({ id: carts.id });
  return row!.id;
}

export async function getCart(db: Executor, cartId: string): Promise<Cart | null> {
  const [cart] = await db.select().from(carts).where(eq(carts.id, cartId));
  if (!cart) return null;
  const items = await db
    .select({ productId: cartItems.productId, quantity: cartItems.quantity })
    .from(cartItems)
    .where(eq(cartItems.cartId, cartId))
    .orderBy(asc(cartItems.addedAt), asc(cartItems.productId));
  const products = new Map(
    (
      await getProductsByIds(
        db,
        items.map((i) => i.productId),
      )
    ).map((p) => [p.id, p]),
  );
  return {
    id: cart.id,
    userId: cart.userId,
    promoCodes: cart.promoCodes,
    items: items.flatMap((i) => {
      const product = products.get(i.productId);
      return product ? [{ product, quantity: i.quantity }] : [];
    }),
  };
}

export async function findCartForUser(db: Executor, userId: string): Promise<string | null> {
  const [row] = await db
    .select({ id: carts.id })
    .from(carts)
    .where(eq(carts.userId, userId))
    .orderBy(desc(carts.updatedAt))
    .limit(1);
  return row?.id ?? null;
}

async function touch(db: Executor, cartId: string) {
  await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));
}

async function currentQuantity(db: Executor, cartId: string, productId: string): Promise<number> {
  const [row] = await db
    .select({ quantity: cartItems.quantity })
    .from(cartItems)
    .where(and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId)));
  return row?.quantity ?? 0;
}

export async function setItemQuantity(
  db: Executor,
  cartId: string,
  productId: string,
  quantity: number,
): Promise<Result<number, CartError>> {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_LINE_QUANTITY) {
    return err("invalid_quantity");
  }
  if (quantity === 0) {
    await removeItem(db, cartId, productId);
    return ok(0);
  }
  const product = await getProductById(db, productId);
  if (!product) return err("product_not_found");
  if (!product.active) return err("product_unavailable");
  if (product.stock.available < quantity) return err("insufficient_stock");
  await db
    .insert(cartItems)
    .values({ cartId, productId, quantity })
    .onConflictDoUpdate({ target: [cartItems.cartId, cartItems.productId], set: { quantity } });
  await touch(db, cartId);
  return ok(quantity);
}

export async function addItem(
  db: Executor,
  cartId: string,
  productId: string,
  quantity = 1,
): Promise<Result<number, CartError>> {
  if (!Number.isInteger(quantity) || quantity < 1) return err("invalid_quantity");
  const existing = await currentQuantity(db, cartId, productId);
  return setItemQuantity(db, cartId, productId, Math.min(existing + quantity, MAX_LINE_QUANTITY));
}

export async function removeItem(db: Executor, cartId: string, productId: string): Promise<void> {
  await db
    .delete(cartItems)
    .where(and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId)));
  await touch(db, cartId);
}

export async function clearCart(db: Executor, cartId: string): Promise<void> {
  await db.delete(cartItems).where(eq(cartItems.cartId, cartId));
  await db.update(carts).set({ promoCodes: [] }).where(eq(carts.id, cartId));
}

export async function addPromoCode(db: Executor, cartId: string, code: string): Promise<string[]> {
  const normalized = normalizeCode(code);
  const [cart] = await db
    .select({ codes: carts.promoCodes })
    .from(carts)
    .where(eq(carts.id, cartId));
  if (!cart || !normalized) return cart?.codes ?? [];
  const codes = cart.codes.includes(normalized)
    ? cart.codes
    : [...cart.codes, normalized].slice(-MAX_PROMO_CODES);
  await db.update(carts).set({ promoCodes: codes }).where(eq(carts.id, cartId));
  return codes;
}

export async function removePromoCode(db: Executor, cartId: string, code: string): Promise<void> {
  await db
    .update(carts)
    .set({ promoCodes: sql`array_remove(${carts.promoCodes}, ${normalizeCode(code)})` })
    .where(eq(carts.id, cartId));
}

/**
 * Moves a guest cart into the signed-in user's cart, summing quantities but
 * never above what is in stock. The guest cart is deleted.
 */
export async function mergeCarts(
  db: Executor,
  fromCartId: string,
  intoCartId: string,
): Promise<void> {
  if (fromCartId === intoCartId) return;
  await db.transaction(async (tx) => {
    const from = await getCart(tx, fromCartId);
    const into = await getCart(tx, intoCartId);
    if (!from || !into) return;
    for (const item of from.items) {
      const existing = into.items.find((i) => i.product.id === item.product.id)?.quantity ?? 0;
      const target = Math.min(
        existing + item.quantity,
        MAX_LINE_QUANTITY,
        item.product.stock.available,
      );
      if (target > existing) await setItemQuantity(tx, intoCartId, item.product.id, target);
    }
    const codes = [...new Set([...into.promoCodes, ...from.promoCodes])].slice(-MAX_PROMO_CODES);
    await tx.update(carts).set({ promoCodes: codes }).where(eq(carts.id, intoCartId));
    await tx.delete(carts).where(eq(carts.id, fromCartId));
  });
}

export async function assignCartToUser(
  db: Executor,
  cartId: string,
  userId: string,
): Promise<void> {
  await db.update(carts).set({ userId }).where(eq(carts.id, cartId));
}

export interface PricedCart {
  cart: Cart;
  quote: Quote;
  /** Lines whose quantity exceeds what is currently available. */
  stockIssues: { productId: string; name: string; requested: number; available: number }[];
}

export async function priceCart(
  db: Executor,
  cart: Cart,
  options: { now?: Date; address?: Address | null; shippingMethod?: ShippingMethod } = {},
): Promise<PricedCart> {
  const now = options.now ?? new Date();
  const purchasable = cart.items.filter((i) => i.product.active);
  const promotions = await getPromotionsForCart(db, cart.promoCodes, now);
  const quote = quoteOrder({
    lines: purchasable.map((i) => toCartLine(i.product, i.quantity)),
    promotions,
    codes: cart.promoCodes,
    now,
    address: options.address ?? null,
    shippingMethod: options.shippingMethod ?? "standard",
  });
  const stockIssues = cart.items
    .filter((i) => !i.product.active || i.product.stock.available < i.quantity)
    .map((i) => ({
      productId: i.product.id,
      name: i.product.name,
      requested: i.quantity,
      available: i.product.active ? i.product.stock.available : 0,
    }));
  return { cart, quote, stockIssues };
}
