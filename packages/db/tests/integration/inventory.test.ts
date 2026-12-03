import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  adjustInventory,
  listAdjustments,
  listInventory,
  releaseExpiredReservations,
  setOnHand,
} from "../../src/repositories/inventory.js";
import { getProductById } from "../../src/repositories/catalog.js";
import { inventory, inventoryReservations, orders } from "../../src/schema.js";
import { makeProduct } from "./factories.js";
import { useTestDb } from "./helpers.js";

const db = useTestDb();

async function insertPendingOrder(productId: string, quantity: number, expiresAt: Date) {
  const [order] = await db
    .insert(orders)
    .values({
      number: `TS-TEST-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      publicToken: Math.random().toString(36),
      email: "x@example.com",
      currency: "USD",
      subtotalAmount: 0,
      discountAmount: 0,
      shippingAmount: 0,
      shippingDiscountAmount: 0,
      taxAmount: 0,
      taxInclusive: false,
      totalAmount: 0,
      shippingMethod: "standard",
      shipName: "X",
      shipLine1: "1 St",
      shipCity: "City",
      shipPostalCode: "00000",
      shipCountry: "US",
    })
    .returning();
  await db
    .insert(inventoryReservations)
    .values({ orderId: order!.id, productId, quantity, expiresAt });
  await db.update(inventory).set({ reserved: quantity }).where(eq(inventory.productId, productId));
  return order!;
}

describe("inventory repository", () => {
  it("adjusts stock and records an audit trail", async () => {
    const p = await makeProduct(db, { initialStock: 5 });
    const result = await adjustInventory(db, { productId: p.id, delta: 7, reason: "restock" });
    expect(result).toEqual({ ok: true, value: { productId: p.id, onHand: 12, reserved: 0 } });
    const history = await listAdjustments(db, p.id);
    expect(history.map((h) => [h.delta, h.reason])).toEqual([[7, "restock"]]);
  });

  it("refuses to go below zero", async () => {
    const p = await makeProduct(db, { initialStock: 2 });
    expect(await adjustInventory(db, { productId: p.id, delta: -3, reason: "" })).toMatchObject({
      ok: false,
    });
    expect((await getProductById(db, p.id))?.stock.onHand).toBe(2);
    expect(await listAdjustments(db, p.id)).toEqual([]);
  });

  it("sets an absolute on-hand count", async () => {
    const p = await makeProduct(db, { initialStock: 2 });
    expect(
      await setOnHand(db, { productId: p.id, onHand: 40, reason: "stock take" }),
    ).toMatchObject({
      ok: true,
      value: { onHand: 40 },
    });
    const [entry] = await listAdjustments(db, p.id);
    expect(entry?.delta).toBe(38);
    expect(
      await setOnHand(db, {
        productId: "00000000-0000-0000-0000-000000000000",
        onHand: 1,
        reason: "",
      }),
    ).toEqual({ ok: false, error: "Product has no inventory record" });
  });

  it("lists inventory with least available first and can filter low stock", async () => {
    await makeProduct(db, { name: "Plenty", initialStock: 50 });
    await makeProduct(db, { name: "Few", initialStock: 2 });
    await makeProduct(db, { name: "None", initialStock: 0 });
    expect((await listInventory(db)).map((r) => r.name)).toEqual(["None", "Few", "Plenty"]);
    expect(
      (await listInventory(db, { lowStockOnly: true })).map((r) => [r.name, r.status]),
    ).toEqual([
      ["None", "out_of_stock"],
      ["Few", "low_stock"],
    ]);
  });

  it("releases expired reservations and cancels their pending orders", async () => {
    const p = await makeProduct(db, { initialStock: 10 });
    const now = new Date("2026-05-01T12:00:00Z");
    const order = await insertPendingOrder(p.id, 4, new Date("2026-05-01T11:59:00Z"));
    expect((await getProductById(db, p.id))?.stock.available).toBe(6);

    expect(await releaseExpiredReservations(db, now)).toBe(1);
    expect((await getProductById(db, p.id))?.stock).toMatchObject({ onHand: 10, reserved: 0 });
    const [after] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(after?.status).toBe("cancelled");
    expect(await releaseExpiredReservations(db, now)).toBe(0);
  });

  it("leaves unexpired reservations alone", async () => {
    const p = await makeProduct(db, { initialStock: 10 });
    await insertPendingOrder(p.id, 4, new Date("2026-05-01T12:30:00Z"));
    expect(await releaseExpiredReservations(db, new Date("2026-05-01T12:00:00Z"))).toBe(0);
    expect((await getProductById(db, p.id))?.stock.reserved).toBe(4);
  });

  it("enforces non-negative stock at the database level", async () => {
    const p = await makeProduct(db, { initialStock: 1 });
    await expect(
      db.update(inventory).set({ onHand: -1 }).where(eq(inventory.productId, p.id)),
    ).rejects.toThrow();
  });
});
