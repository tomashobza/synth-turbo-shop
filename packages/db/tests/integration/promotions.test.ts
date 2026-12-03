import { InvalidPromotionError } from "@turbo-shop/core";
import { describe, expect, it } from "vitest";
import {
  DuplicatePromotionCodeError,
  createPromotion,
  deletePromotion,
  getPromotion,
  getPromotionsForCart,
  incrementRedemptions,
  listPromotions,
  setPromotionActive,
  updatePromotion,
} from "../../src/repositories/promotions.js";
import { useTestDb } from "./helpers.js";

const db = useTestDb();
const pct = { type: "percentage" as const, basisPoints: 1000, target: { kind: "all" as const } };
const NOW = new Date("2026-06-01T00:00:00Z");

describe("promotions repository", () => {
  it("stores the rule as json and normalizes codes", async () => {
    const p = await createPromotion(db, {
      name: "Ten",
      code: " ten ",
      rule: pct,
      minSubtotalAmount: 5000,
    });
    expect(p).toMatchObject({
      code: "TEN",
      rule: pct,
      minSubtotal: { amount: 5000 },
      redemptionCount: 0,
    });
    expect(await getPromotion(db, p.id)).toMatchObject({ id: p.id, stacking: "stackable" });
  });

  it("validates rules and date windows", async () => {
    await expect(
      createPromotion(db, { name: "Bad", rule: { ...pct, basisPoints: 0 } }),
    ).rejects.toBeInstanceOf(InvalidPromotionError);
    await expect(
      createPromotion(db, {
        name: "Backwards",
        rule: pct,
        startsAt: NOW,
        endsAt: new Date("2026-01-01"),
      }),
    ).rejects.toThrow(/end after/);
  });

  it("rejects duplicate codes", async () => {
    await createPromotion(db, { name: "A", code: "SAME", rule: pct });
    await expect(
      createPromotion(db, { name: "B", code: "same", rule: pct }),
    ).rejects.toBeInstanceOf(DuplicatePromotionCodeError);
  });

  it("loads automatic promotions plus entered codes for a cart", async () => {
    await createPromotion(db, { name: "Auto", rule: pct });
    await createPromotion(db, { name: "Auto off", rule: pct, active: false });
    await createPromotion(db, { name: "Auto ended", rule: pct, endsAt: new Date("2026-05-01") });
    await createPromotion(db, { name: "Coded", code: "CODE", rule: pct });
    await createPromotion(db, { name: "Other", code: "OTHER", rule: pct });
    expect((await getPromotionsForCart(db, [], NOW)).map((p) => p.name)).toEqual(["Auto"]);
    expect((await getPromotionsForCart(db, ["code"], NOW)).map((p) => p.name).sort()).toEqual([
      "Auto",
      "Coded",
    ]);
  });

  it("updates, toggles, counts redemptions, lists and deletes", async () => {
    const p = await createPromotion(db, { name: "Old", rule: pct, priority: 5 });
    const q = await createPromotion(db, { name: "Other", rule: pct, priority: 1, active: false });
    await updatePromotion(db, p.id, { name: "New", rule: { type: "free_shipping" }, priority: 5 });
    await setPromotionActive(db, q.id, true);
    await incrementRedemptions(db, [p.id, p.id]);
    await incrementRedemptions(db, [p.id]);
    expect((await listPromotions(db)).map((x) => [x.name, x.active])).toEqual([
      ["Other", true],
      ["New", true],
    ]);
    expect((await getPromotion(db, p.id))?.redemptionCount).toBe(2);
    expect(await deletePromotion(db, p.id)).toBe(true);
    expect(await getPromotion(db, p.id)).toBeNull();
    expect(await updatePromotion(db, p.id, { name: "Ghost", rule: pct })).toBeNull();
  });
});
