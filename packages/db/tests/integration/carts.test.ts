import { describe, expect, it } from "vitest";
import {
  MAX_PROMO_CODES,
  addItem,
  addPromoCode,
  assignCartToUser,
  clearCart,
  createCart,
  findCartForUser,
  getCart,
  mergeCarts,
  priceCart,
  removeItem,
  removePromoCode,
  setItemQuantity,
} from "../../src/repositories/carts.js";
import { updateProduct } from "../../src/repositories/catalog.js";
import { createPromotion } from "../../src/repositories/promotions.js";
import { createUser } from "../../src/repositories/users.js";
import { makeProduct } from "./factories.js";
import { useTestDb } from "./helpers.js";

const db = useTestDb();

describe("carts", () => {
  it("adds items, accumulating quantity for repeat adds", async () => {
    const cartId = await createCart(db);
    const p = await makeProduct(db, { initialStock: 10 });
    expect(await addItem(db, cartId, p.id, 2)).toEqual({ ok: true, value: 2 });
    expect(await addItem(db, cartId, p.id, 3)).toEqual({ ok: true, value: 5 });
    const cart = await getCart(db, cartId);
    expect(cart?.items.map((i) => [i.product.id, i.quantity])).toEqual([[p.id, 5]]);
  });

  it("refuses more than available stock, inactive or missing products", async () => {
    const cartId = await createCart(db);
    const p = await makeProduct(db, { initialStock: 2 });
    const hidden = await makeProduct(db, { active: false });
    expect(await addItem(db, cartId, p.id, 3)).toEqual({ ok: false, error: "insufficient_stock" });
    expect(await addItem(db, cartId, hidden.id)).toEqual({
      ok: false,
      error: "product_unavailable",
    });
    expect(await addItem(db, cartId, "00000000-0000-0000-0000-000000000000")).toEqual({
      ok: false,
      error: "product_not_found",
    });
    expect(await addItem(db, cartId, p.id, 0)).toEqual({ ok: false, error: "invalid_quantity" });
    expect(await setItemQuantity(db, cartId, p.id, 100)).toEqual({
      ok: false,
      error: "invalid_quantity",
    });
  });

  it("sets quantity, removes at zero and clears", async () => {
    const cartId = await createCart(db);
    const a = await makeProduct(db);
    const b = await makeProduct(db);
    await addItem(db, cartId, a.id);
    await addItem(db, cartId, b.id);
    await setItemQuantity(db, cartId, a.id, 4);
    await setItemQuantity(db, cartId, b.id, 0);
    expect((await getCart(db, cartId))?.items.map((i) => i.quantity)).toEqual([4]);
    await removeItem(db, cartId, a.id);
    expect((await getCart(db, cartId))?.items).toEqual([]);
    await addItem(db, cartId, a.id);
    await addPromoCode(db, cartId, "x");
    await clearCart(db, cartId);
    expect(await getCart(db, cartId)).toMatchObject({ items: [], promoCodes: [] });
  });

  it("keeps a small, normalized, de-duplicated set of promo codes", async () => {
    const cartId = await createCart(db);
    await addPromoCode(db, cartId, " welcome10 ");
    await addPromoCode(db, cartId, "WELCOME10");
    expect((await getCart(db, cartId))?.promoCodes).toEqual(["WELCOME10"]);
    for (const c of ["a", "b", "c"]) await addPromoCode(db, cartId, c);
    expect((await getCart(db, cartId))?.promoCodes).toHaveLength(MAX_PROMO_CODES);
    await removePromoCode(db, cartId, "c");
    expect((await getCart(db, cartId))?.promoCodes).toEqual(["A", "B"]);
  });

  it("merges a guest cart into the user's cart without exceeding stock", async () => {
    const user = await createUser(db, {
      email: "m@example.com",
      password: "password-m",
      name: "M",
    });
    const userCart = await createCart(db, user.id);
    const guestCart = await createCart(db);
    const a = await makeProduct(db, { initialStock: 5 });
    const b = await makeProduct(db, { initialStock: 5 });
    await addItem(db, userCart, a.id, 3);
    await addItem(db, guestCart, a.id, 4);
    await addItem(db, guestCart, b.id, 1);
    await addPromoCode(db, guestCart, "GUEST");
    await mergeCarts(db, guestCart, userCart);
    const merged = await getCart(db, userCart);
    expect(Object.fromEntries(merged!.items.map((i) => [i.product.id, i.quantity]))).toEqual({
      [a.id]: 5,
      [b.id]: 1,
    });
    expect(merged?.promoCodes).toEqual(["GUEST"]);
    expect(await getCart(db, guestCart)).toBeNull();
    expect(await findCartForUser(db, user.id)).toBe(userCart);
  });

  it("assigns a guest cart to a user", async () => {
    const user = await createUser(db, {
      email: "n@example.com",
      password: "password-n",
      name: "N",
    });
    const cartId = await createCart(db);
    await assignCartToUser(db, cartId, user.id);
    expect(await findCartForUser(db, user.id)).toBe(cartId);
  });

  it("prices a cart with automatic and coded promotions and flags stock issues", async () => {
    const cartId = await createCart(db);
    const a = await makeProduct(db, { priceAmount: 2000, initialStock: 5 });
    const b = await makeProduct(db, { priceAmount: 3000, initialStock: 5 });
    await createPromotion(db, {
      name: "Auto 10",
      rule: { type: "percentage", basisPoints: 1000, target: { kind: "all" } },
    });
    await createPromotion(db, {
      name: "Five off",
      code: "FIVE",
      rule: { type: "fixed", amount: { amount: 500, currency: "USD" }, target: { kind: "all" } },
      priority: 200,
    });
    await addItem(db, cartId, a.id, 2);
    await addItem(db, cartId, b.id, 1);
    await addPromoCode(db, cartId, "five");
    await addPromoCode(db, cartId, "nope");
    await updateProduct(db, b.id, { active: false });

    const priced = await priceCart(db, (await getCart(db, cartId))!, {
      address: { country: "US", region: "CA" },
    });
    expect(priced.quote.subtotal.amount).toBe(4000);
    expect(priced.quote.discount.amount).toBe(400 + 500);
    expect(priced.quote.rejectedPromotions).toEqual([
      { promotionId: null, code: "NOPE", reason: "unknown_code" },
    ]);
    expect(priced.stockIssues).toEqual([
      { productId: b.id, name: b.name, requested: 1, available: 0 },
    ]);
  });
});
