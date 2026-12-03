import {
  type Address,
  type CardDetails,
  InvalidCartError,
  type PaymentProvider,
  type Result,
  type ShippingMethod,
  type Shortage,
  UnsupportedDestinationError,
  commitReservation,
  err,
  ok,
  orderNumber,
  planReservation,
  releaseReservation,
  reservationExpiry,
} from "@turbo-shop/core";
import { and, eq } from "drizzle-orm";
import { generateToken } from "../auth/tokens.js";
import type { Database } from "../client.js";
import { getCart, priceCart, clearCart } from "../repositories/carts.js";
import { lockStockLevels, writeStockLevels } from "../repositories/inventory.js";
import { type Order, getOrderById } from "../repositories/orders.js";
import { incrementRedemptions } from "../repositories/promotions.js";
import { inventoryReservations, orderItems, orderPromotions, orders } from "../schema.js";

export interface ShippingAddress extends Address {
  name: string;
  line1: string;
  line2?: string | null;
  city: string;
  postalCode: string;
}

export interface CheckoutInput {
  cartId: string;
  userId: string | null;
  email: string;
  address: ShippingAddress;
  shippingMethod: ShippingMethod;
  card: CardDetails;
}

export type CheckoutError =
  | { type: "cart_not_found" }
  | { type: "empty_cart" }
  | { type: "invalid_cart"; message: string }
  | { type: "unsupported_destination"; message: string }
  | { type: "out_of_stock"; shortages: (Shortage & { name: string })[] }
  | { type: "payment_failed"; code: string; message: string; orderId: string };

export interface CheckoutDeps {
  payments: PaymentProvider;
  now?: () => Date;
  random?: () => number;
}

type Reserved = { orderId: string; total: Order["total"] };

async function reserveOrder(
  db: Database,
  input: CheckoutInput,
  now: Date,
  random: () => number,
): Promise<Result<Reserved, CheckoutError>> {
  return db.transaction(async (tx) => {
    const cart = await getCart(tx, input.cartId);
    if (!cart) return err({ type: "cart_not_found" as const });
    if (cart.items.length === 0) return err({ type: "empty_cart" as const });

    // Lock before pricing so stock checks and reservation see the same numbers.
    const levels = await lockStockLevels(
      tx,
      cart.items.map((i) => i.product.id),
    );
    let priced;
    try {
      priced = await priceCart(tx, cart, {
        now,
        address: input.address,
        shippingMethod: input.shippingMethod,
      });
    } catch (error) {
      if (error instanceof UnsupportedDestinationError) {
        return err({ type: "unsupported_destination" as const, message: error.message });
      }
      if (error instanceof InvalidCartError) {
        return err({ type: "invalid_cart" as const, message: error.message });
      }
      throw error;
    }
    const inactive = cart.items.filter((i) => !i.product.active);
    const plan = planReservation(
      cart.items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
      levels,
    );
    if (!plan.ok || inactive.length > 0) {
      const names = new Map(cart.items.map((i) => [i.product.id, i.product.name]));
      const shortages = [
        ...(plan.ok ? [] : plan.error),
        ...inactive.map((i) => ({ productId: i.product.id, requested: i.quantity, available: 0 })),
      ].map((s) => ({ ...s, name: names.get(s.productId) ?? "Unknown product" }));
      return err({ type: "out_of_stock" as const, shortages });
    }
    await writeStockLevels(tx, plan.value);

    const { quote } = priced;
    const [order] = await tx
      .insert(orders)
      .values({
        number: orderNumber(now, random),
        publicToken: generateToken(24),
        userId: input.userId,
        email: input.email.trim().toLowerCase(),
        status: "pending_payment",
        currency: quote.currency,
        subtotalAmount: quote.subtotal.amount,
        discountAmount: quote.discount.amount,
        shippingAmount: quote.shipping.amount,
        shippingDiscountAmount: quote.shippingDiscount.amount,
        taxAmount: quote.tax.amount,
        taxInclusive: quote.taxInclusive,
        totalAmount: quote.total.amount,
        shippingMethod: input.shippingMethod,
        shipName: input.address.name.trim(),
        shipLine1: input.address.line1.trim(),
        shipLine2: input.address.line2?.trim() || null,
        shipCity: input.address.city.trim(),
        shipRegion: input.address.region?.trim().toUpperCase() || null,
        shipPostalCode: input.address.postalCode.trim(),
        shipCountry: input.address.country.trim().toUpperCase(),
      })
      .returning({ id: orders.id });
    const orderId = order!.id;
    await tx.insert(orderItems).values(
      quote.lines.map((l) => ({
        orderId,
        productId: l.productId,
        sku: l.sku,
        name: l.name,
        quantity: l.quantity,
        unitPriceAmount: l.unitPrice.amount,
        discountAmount: l.discount.amount,
        taxAmount: l.tax.amount,
        totalAmount: l.total.amount,
      })),
    );
    if (quote.appliedPromotions.length > 0) {
      await tx.insert(orderPromotions).values(
        quote.appliedPromotions.map((p) => ({
          orderId,
          promotionId: p.promotionId,
          name: p.name,
          code: p.code,
          amount: p.amount.amount,
          freeShipping: p.freeShipping,
        })),
      );
    }
    await tx.insert(inventoryReservations).values(
      cart.items.map((i) => ({
        orderId,
        productId: i.product.id,
        quantity: i.quantity,
        expiresAt: reservationExpiry(now),
      })),
    );
    return ok({ orderId, total: quote.total });
  });
}

async function settleReservations(
  db: Database,
  orderId: string,
  outcome: "committed" | "released",
) {
  await db.transaction(async (tx) => {
    const reservations = await tx
      .select()
      .from(inventoryReservations)
      .where(
        and(eq(inventoryReservations.orderId, orderId), eq(inventoryReservations.status, "active")),
      )
      .for("update");
    const levels = await lockStockLevels(
      tx,
      reservations.map((r) => r.productId),
    );
    const byProduct = new Map(levels.map((l) => [l.productId, l]));
    for (const r of reservations) {
      const level = byProduct.get(r.productId);
      if (!level) continue;
      byProduct.set(
        r.productId,
        outcome === "committed"
          ? commitReservation(level, r.quantity)
          : releaseReservation(level, r.quantity),
      );
    }
    await writeStockLevels(tx, [...byProduct.values()]);
    await tx
      .update(inventoryReservations)
      .set({ status: outcome })
      .where(
        and(eq(inventoryReservations.orderId, orderId), eq(inventoryReservations.status, "active")),
      );
  });
}

/**
 * Places an order in three steps: reserve stock and record a pending order,
 * charge the card outside any transaction, then commit or release the stock.
 * Holding a DB transaction open across the payment call would lock inventory
 * rows for the duration of a network round-trip.
 */
export async function placeOrder(
  db: Database,
  input: CheckoutInput,
  deps: CheckoutDeps,
): Promise<Result<Order, CheckoutError>> {
  const now = deps.now?.() ?? new Date();
  const reserved = await reserveOrder(db, input, now, deps.random ?? Math.random);
  if (!reserved.ok) return reserved;
  const { orderId, total } = reserved.value;

  const charge =
    total.amount > 0
      ? await deps.payments.charge({
          amount: total,
          card: input.card,
          idempotencyKey: orderId,
          description: `Order ${orderId}`,
        })
      : null;

  if (charge && !charge.ok) {
    await settleReservations(db, orderId, "released");
    await db
      .update(orders)
      .set({ status: "payment_failed", paymentError: charge.error.message })
      .where(eq(orders.id, orderId));
    return err({
      type: "payment_failed",
      code: charge.error.code,
      message: charge.error.message,
      orderId,
    });
  }

  await settleReservations(db, orderId, "committed");
  await db.transaction(async (tx) => {
    await tx
      .update(orders)
      .set({
        status: "paid",
        paymentChargeId: charge?.value.id ?? null,
        paymentBrand: charge?.value.brand ?? null,
        paymentLast4: charge?.value.last4 ?? null,
      })
      .where(eq(orders.id, orderId));
    const applied = await tx
      .select({ promotionId: orderPromotions.promotionId })
      .from(orderPromotions)
      .where(eq(orderPromotions.orderId, orderId));
    await incrementRedemptions(
      tx,
      applied.flatMap((p) => (p.promotionId ? [p.promotionId] : [])),
    );
    await clearCart(tx, input.cartId);
  });
  return ok((await getOrderById(db, orderId))!);
}
