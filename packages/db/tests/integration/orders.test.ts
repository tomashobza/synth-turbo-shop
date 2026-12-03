import { FakePaymentProvider } from "@turbo-shop/core";
import { describe, expect, it } from "vitest";
import { addItem, createCart } from "../../src/repositories/carts.js";
import { getProductById } from "../../src/repositories/catalog.js";
import {
  getOrderByNumber,
  listOrders,
  orderStats,
  transitionOrder,
} from "../../src/repositories/orders.js";
import { placeOrder } from "../../src/services/checkout.js";
import { caAddress, makeProduct, validCard } from "./factories.js";
import { useTestDb } from "./helpers.js";

const db = useTestDb();
const payments = new FakePaymentProvider();

async function order(email: string, productId: string, quantity = 1) {
  const cartId = await createCart(db);
  await addItem(db, cartId, productId, quantity);
  const result = await placeOrder(
    db,
    { cartId, userId: null, email, address: caAddress, shippingMethod: "express", card: validCard },
    { payments },
  );
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

describe("orders", () => {
  it("lists, filters and searches orders newest first", async () => {
    const p = await makeProduct(db, { initialStock: 50 });
    const a = await order("alice@example.com", p.id);
    const b = await order("bob@example.com", p.id, 2);
    const all = await listOrders(db);
    expect(all.items.map((o) => o.number)).toEqual([b.number, a.number]);
    expect(all.items[0]?.itemCount).toBe(2);
    expect((await listOrders(db, { q: "ALICE" })).items.map((o) => o.id)).toEqual([a.id]);
    expect((await listOrders(db, { q: a.number.slice(-6) })).total).toBe(1);
    expect((await listOrders(db, { status: "fulfilled" })).total).toBe(0);
    expect((await listOrders(db, { pageSize: 1, page: 2 })).items.map((o) => o.id)).toEqual([a.id]);
    expect(await getOrderByNumber(db, a.number.toLowerCase())).toMatchObject({ id: a.id });
  });

  it("follows the status machine and restocks cancelled paid orders", async () => {
    const p = await makeProduct(db, { initialStock: 5 });
    const o = await order("c@example.com", p.id, 2);
    expect((await getProductById(db, p.id))?.stock.onHand).toBe(3);

    const bad = await transitionOrder(db, o.id, "delivered");
    expect(bad).toEqual({ ok: false, error: { invalid: { from: "paid", to: "delivered" } } });

    const cancelled = await transitionOrder(db, o.id, "cancelled");
    expect(cancelled.ok && cancelled.value.status).toBe("cancelled");
    expect((await getProductById(db, p.id))?.stock.onHand).toBe(5);
    expect((await transitionOrder(db, o.id, "paid")).ok).toBe(false);
  });

  it("does not restock shipped orders that are refunded", async () => {
    const p = await makeProduct(db, { initialStock: 5 });
    const o = await order("d@example.com", p.id, 1);
    expect((await transitionOrder(db, o.id, "fulfilled")).ok).toBe(true);
    expect((await transitionOrder(db, o.id, "refunded")).ok).toBe(true);
    expect((await getProductById(db, p.id))?.stock.onHand).toBe(4);
    expect(await transitionOrder(db, "00000000-0000-0000-0000-000000000000", "paid")).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("reports stats by status and revenue", async () => {
    const p = await makeProduct(db, { priceAmount: 1000, initialStock: 10 });
    const a = await order("e@example.com", p.id);
    await order("f@example.com", p.id);
    await transitionOrder(db, a.id, "cancelled");
    const stats = await orderStats(db, new Date(0));
    expect(stats.byStatus).toEqual({ paid: 1, cancelled: 1 });
    expect(stats.paidOrdersSince).toBe(1);
    // 10.00 + 14.99 express + 0.73 tax
    expect(stats.revenueSince.amount).toBe(1000 + 1499 + 73);
  });
});
