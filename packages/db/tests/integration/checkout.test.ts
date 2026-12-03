import { FakePaymentProvider, TEST_CARDS } from "@turbo-shop/core";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { addItem, addPromoCode, createCart, getCart } from "../../src/repositories/carts.js";
import { getProductById, updateProduct } from "../../src/repositories/catalog.js";
import { getOrderByPublicToken, listOrdersForUser } from "../../src/repositories/orders.js";
import { createPromotion, getPromotion } from "../../src/repositories/promotions.js";
import { createUser } from "../../src/repositories/users.js";
import { inventoryReservations } from "../../src/schema.js";
import { type CheckoutInput, placeOrder } from "../../src/services/checkout.js";
import { caAddress, makeProduct, validCard } from "./factories.js";
import { useTestDb } from "./helpers.js";

const db = useTestDb();
const NOW = new Date("2026-06-01T10:00:00Z");

function input(cartId: string, overrides: Partial<CheckoutInput> = {}): CheckoutInput {
  return {
    cartId,
    userId: null,
    email: "Buyer@Example.com",
    address: caAddress,
    shippingMethod: "standard",
    card: validCard,
    ...overrides,
  };
}

const deps = (payments = new FakePaymentProvider(() => NOW)) => ({ payments, now: () => NOW });

describe("placeOrder", () => {
  it("charges the card, records the order and deducts stock", async () => {
    const payments = new FakePaymentProvider(() => NOW);
    const product = await makeProduct(db, { priceAmount: 4000, initialStock: 5 });
    const cartId = await createCart(db);
    await addItem(db, cartId, product.id, 2);

    const result = await placeOrder(db, input(cartId), deps(payments));
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    const order = result.value;

    // 80.00 ships free over 75.00; 7.25% CA tax = 5.80
    expect(order).toMatchObject({
      status: "paid",
      email: "buyer@example.com",
      subtotal: { amount: 8000 },
      shippingDiscount: { amount: 599 },
      tax: { amount: 580 },
      total: { amount: 8580 },
      payment: { brand: "visa", last4: "4242" },
      address: { region: "CA", country: "US" },
    });
    expect(order.number).toMatch(/^TS-20260601-/);
    expect(order.items).toMatchObject([{ sku: product.sku, quantity: 2, total: { amount: 8000 } }]);
    expect(payments.getCharge(order.payment.chargeId!)?.amount.amount).toBe(8580);
    expect((await getProductById(db, product.id))?.stock).toMatchObject({ onHand: 3, reserved: 0 });
    expect((await getCart(db, cartId))?.items).toEqual([]);
    const reservations = await db
      .select()
      .from(inventoryReservations)
      .where(eq(inventoryReservations.orderId, order.id));
    expect(reservations.map((r) => r.status)).toEqual(["committed"]);
    expect(await getOrderByPublicToken(db, order.publicToken)).toMatchObject({ id: order.id });
  });

  it("records applied promotions and counts redemptions", async () => {
    const product = await makeProduct(db, { priceAmount: 2000 });
    const promo = await createPromotion(db, {
      name: "Welcome",
      code: "WELCOME",
      rule: { type: "percentage", basisPoints: 1000, target: { kind: "all" } },
    });
    const cartId = await createCart(db);
    await addItem(db, cartId, product.id, 1);
    await addPromoCode(db, cartId, "welcome");
    const result = await placeOrder(db, input(cartId), deps());
    expect(result.ok && result.value.promotions).toEqual([
      {
        name: "Welcome",
        code: "WELCOME",
        amount: { amount: 200, currency: "USD" },
        freeShipping: false,
      },
    ]);
    expect((await getPromotion(db, promo.id))?.redemptionCount).toBe(1);
  });

  it("links orders to the signed-in user", async () => {
    const user = await createUser(db, {
      email: "u@example.com",
      password: "password-u",
      name: "U",
    });
    const product = await makeProduct(db);
    const cartId = await createCart(db, user.id);
    await addItem(db, cartId, product.id);
    await placeOrder(db, input(cartId, { userId: user.id }), deps());
    expect((await listOrdersForUser(db, user.id)).map((o) => o.itemCount)).toEqual([1]);
  });

  it("releases stock and keeps the cart when the card is declined", async () => {
    const payments = new FakePaymentProvider(() => NOW);
    const product = await makeProduct(db, { initialStock: 3 });
    const cartId = await createCart(db);
    await addItem(db, cartId, product.id, 3);
    const result = await placeOrder(
      db,
      input(cartId, { card: { ...validCard, number: TEST_CARDS.declined } }),
      deps(payments),
    );
    expect(result).toMatchObject({
      ok: false,
      error: { type: "payment_failed", code: "card_declined" },
    });
    expect((await getProductById(db, product.id))?.stock).toMatchObject({ onHand: 3, reserved: 0 });
    expect((await getCart(db, cartId))?.items).toHaveLength(1);
    expect(payments.chargeCount).toBe(0);
  });

  it("fails with every shortage when stock ran out after adding to cart", async () => {
    const a = await makeProduct(db, { name: "Scarce", initialStock: 2 });
    const b = await makeProduct(db, { name: "Retired", initialStock: 5 });
    const cartId = await createCart(db);
    await addItem(db, cartId, a.id, 2);
    await addItem(db, cartId, b.id, 1);
    const other = await createCart(db);
    await addItem(db, other, a.id, 1);
    expect((await placeOrder(db, input(other), deps())).ok).toBe(true);
    await updateProduct(db, b.id, { active: false });

    const result = await placeOrder(db, input(cartId), deps());
    expect(result).toEqual({
      ok: false,
      error: {
        type: "out_of_stock",
        shortages: [
          { productId: a.id, name: "Scarce", requested: 2, available: 1 },
          { productId: b.id, name: "Retired", requested: 1, available: 0 },
        ],
      },
    });
  });

  it("rejects empty carts, unknown carts and unsupported destinations", async () => {
    const cartId = await createCart(db);
    expect(await placeOrder(db, input(cartId), deps())).toEqual({
      ok: false,
      error: { type: "empty_cart" },
    });
    expect(await placeOrder(db, input("00000000-0000-0000-0000-000000000000"), deps())).toEqual({
      ok: false,
      error: { type: "cart_not_found" },
    });
    const p = await makeProduct(db);
    await addItem(db, cartId, p.id);
    const result = await placeOrder(
      db,
      input(cartId, { address: { ...caAddress, country: "JP" } }),
      deps(),
    );
    expect(result).toMatchObject({ ok: false, error: { type: "unsupported_destination" } });
    expect((await getProductById(db, p.id))?.stock.reserved).toBe(0);
  });

  it("never oversells under concurrent checkouts", async () => {
    const product = await makeProduct(db, { initialStock: 3 });
    const carts = await Promise.all(Array.from({ length: 6 }, () => createCart(db)));
    for (const c of carts) await addItem(db, c, product.id, 1);
    const payments = new FakePaymentProvider(() => NOW);
    const results = await Promise.all(carts.map((c) => placeOrder(db, input(c), deps(payments))));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(results.filter((r) => !r.ok).map((r) => !r.ok && r.error.type)).toEqual([
      "out_of_stock",
      "out_of_stock",
      "out_of_stock",
    ]);
    expect((await getProductById(db, product.id))?.stock).toMatchObject({ onHand: 0, reserved: 0 });
  });

  it("does not charge zero-total orders", async () => {
    const payments = new FakePaymentProvider(() => NOW);
    const p = await makeProduct(db, { priceAmount: 0 });
    await createPromotion(db, { name: "Ship", code: "S", rule: { type: "free_shipping" } });
    const cartId = await createCart(db);
    await addItem(db, cartId, p.id);
    await addPromoCode(db, cartId, "S");
    const result = await placeOrder(db, input(cartId), deps(payments));
    expect(result.ok && result.value).toMatchObject({ status: "paid", total: { amount: 0 } });
    expect(payments.chargeCount).toBe(0);
  });
});
