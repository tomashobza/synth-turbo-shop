import { type Result, type StockLevel, adjustStock, err, ok, stockStatus } from "@turbo-shop/core";
import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import type { Executor } from "../client.js";
import {
  inventory,
  inventoryAdjustments,
  inventoryReservations,
  orders,
  products,
} from "../schema.js";

export interface InventoryRow {
  productId: string;
  sku: string;
  name: string;
  active: boolean;
  onHand: number;
  reserved: number;
  available: number;
  status: ReturnType<typeof stockStatus>;
}

export async function listInventory(
  db: Executor,
  options: { lowStockOnly?: boolean } = {},
): Promise<InventoryRow[]> {
  const rows = await db
    .select({
      productId: products.id,
      sku: products.sku,
      name: products.name,
      active: products.active,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
    })
    .from(products)
    .innerJoin(inventory, eq(inventory.productId, products.id))
    .orderBy(asc(sql`${inventory.onHand} - ${inventory.reserved}`), asc(products.name));
  const mapped = rows.map((r) => ({
    ...r,
    available: Math.max(0, r.onHand - r.reserved),
    status: stockStatus(r),
  }));
  return options.lowStockOnly ? mapped.filter((r) => r.status !== "in_stock") : mapped;
}

/** Locks rows FOR UPDATE in id order so concurrent checkouts cannot deadlock. */
export async function lockStockLevels(
  db: Executor,
  productIds: readonly string[],
): Promise<StockLevel[]> {
  if (productIds.length === 0) return [];
  return db
    .select({
      productId: inventory.productId,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
    })
    .from(inventory)
    .where(inArray(inventory.productId, [...productIds]))
    .orderBy(asc(inventory.productId))
    .for("update");
}

export async function writeStockLevels(db: Executor, levels: readonly StockLevel[]): Promise<void> {
  for (const level of levels) {
    await db
      .update(inventory)
      .set({ onHand: level.onHand, reserved: level.reserved })
      .where(eq(inventory.productId, level.productId));
  }
}

export async function adjustInventory(
  db: Executor,
  input: { productId: string; delta: number; reason: string },
): Promise<Result<StockLevel, string>> {
  return db.transaction(async (tx) => {
    const [level] = await lockStockLevels(tx, [input.productId]);
    if (!level) return err("Product has no inventory record");
    const next = adjustStock(level, input.delta);
    if (!next.ok) return next;
    await writeStockLevels(tx, [next.value]);
    await tx.insert(inventoryAdjustments).values({
      productId: input.productId,
      delta: input.delta,
      reason: input.reason.trim() || "manual adjustment",
    });
    return ok(next.value);
  });
}

export async function setOnHand(
  db: Executor,
  input: { productId: string; onHand: number; reason: string },
): Promise<Result<StockLevel, string>> {
  const [level] = await db
    .select({ onHand: inventory.onHand })
    .from(inventory)
    .where(eq(inventory.productId, input.productId));
  if (!level) return err("Product has no inventory record");
  return adjustInventory(db, {
    productId: input.productId,
    delta: input.onHand - level.onHand,
    reason: input.reason,
  });
}

export async function listAdjustments(db: Executor, productId: string, limit = 20) {
  return db
    .select()
    .from(inventoryAdjustments)
    .where(eq(inventoryAdjustments.productId, productId))
    .orderBy(desc(inventoryAdjustments.createdAt))
    .limit(limit);
}

/**
 * Frees stock held by checkouts that never completed payment. Returns how many
 * reservations were released.
 */
export async function releaseExpiredReservations(db: Executor, now: Date): Promise<number> {
  return db.transaction(async (tx) => {
    const expired = await tx
      .select()
      .from(inventoryReservations)
      .where(
        and(eq(inventoryReservations.status, "active"), lte(inventoryReservations.expiresAt, now)),
      )
      .for("update", { skipLocked: true });
    if (expired.length === 0) return 0;
    const totals = new Map<string, number>();
    for (const r of expired) totals.set(r.productId, (totals.get(r.productId) ?? 0) + r.quantity);
    const levels = await lockStockLevels(tx, [...totals.keys()]);
    await writeStockLevels(
      tx,
      levels.map((l) => ({
        ...l,
        reserved: Math.max(0, l.reserved - (totals.get(l.productId) ?? 0)),
      })),
    );
    await tx
      .update(inventoryReservations)
      .set({ status: "released" })
      .where(
        inArray(
          inventoryReservations.id,
          expired.map((r) => r.id),
        ),
      );
    // Only a crashed checkout leaves an order pending past its reservation.
    await tx
      .update(orders)
      .set({ status: "cancelled", paymentError: "Reservation expired before payment" })
      .where(
        and(
          inArray(orders.id, [...new Set(expired.map((r) => r.orderId))]),
          eq(orders.status, "pending_payment"),
        ),
      );
    return expired.length;
  });
}
