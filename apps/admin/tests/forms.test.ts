import { describe, expect, it } from "vitest";
import {
  adjustmentSchema,
  describeRule,
  fieldErrors,
  formToObject,
  productFormSchema,
  promotionFormSchema,
  toProductInput,
  toPromotionInput,
} from "@/lib/forms";

const CAT = "2b1f4c1e-8f3a-4c55-9d7e-1a2b3c4d5e6f";

describe("productFormSchema", () => {
  it("parses prices to minor units and derives a slug", () => {
    const parsed = productFormSchema.parse({
      name: "Crème Brûlée Torch",
      sku: "kit-100",
      description: "",
      price: "24.5",
      categoryId: CAT,
      taxCategory: "standard",
      active: "on",
      initialStock: "12",
    });
    expect(toProductInput(parsed)).toEqual({
      name: "Crème Brûlée Torch",
      slug: "creme-brulee-torch",
      sku: "KIT-100",
      description: "",
      priceAmount: 2450,
      categoryId: CAT,
      taxCategory: "standard",
      active: true,
      featured: false,
      initialStock: 12,
    });
  });

  it("treats an empty category as none and keeps an explicit slug", () => {
    const parsed = productFormSchema.parse({
      name: "Mug",
      slug: "My-Mug",
      sku: "MUG-1",
      price: "10",
      categoryId: "",
      taxCategory: "reduced",
    });
    expect(parsed).toMatchObject({ slug: "my-mug", categoryId: null, active: false });
    expect(toProductInput(parsed)).not.toHaveProperty("initialStock");
  });

  it("reports invalid fields", () => {
    const result = productFormSchema.safeParse({
      name: "",
      sku: "bad sku!",
      price: "12.345",
      taxCategory: "luxury",
      initialStock: "-1",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(Object.keys(fieldErrors(result.error)).sort()).toEqual(
        ["initialStock", "name", "price", "sku", "taxCategory"].sort(),
      );
    }
  });

  it("rejects slugs that cannot be made valid", () => {
    const result = productFormSchema.safeParse({
      name: "!!",
      sku: "AB",
      price: "1",
      taxCategory: "standard",
    });
    expect(!result.success && fieldErrors(result.error).slug).toBeTruthy();
  });
});

describe("promotion forms", () => {
  const base = { name: "Spring", stacking: "stackable", priority: "10", active: "on" };

  it("builds a percentage rule targeting categories", () => {
    const values = promotionFormSchema.parse({
      ...base,
      code: "spring25",
      type: "percentage",
      percent: "25",
      targetKind: "categories",
      targetIds: [CAT],
      minSubtotal: "50",
      maxRedemptions: "100",
      startsAt: "2026-03-01T00:00",
      endsAt: "2026-04-01T00:00",
    });
    const input = toPromotionInput(values);
    expect(input).toEqual({
      ok: true,
      value: {
        name: "Spring",
        code: "SPRING25",
        rule: {
          type: "percentage",
          basisPoints: 2500,
          target: { kind: "categories", categoryIds: [CAT] },
        },
        stacking: "stackable",
        priority: 10,
        active: true,
        startsAt: new Date("2026-03-01T00:00:00Z"),
        endsAt: new Date("2026-04-01T00:00:00Z"),
        minSubtotalAmount: 5000,
        maxRedemptions: 100,
      },
    });
  });

  it("builds fixed, buy-x-get-y and free shipping rules", () => {
    const fixed = toPromotionInput(
      promotionFormSchema.parse({ ...base, type: "fixed", amount: "7.50" }),
    );
    expect(fixed.ok && fixed.value.rule).toEqual({
      type: "fixed",
      amount: { amount: 750, currency: "USD" },
      target: { kind: "all" },
    });
    const bogo = toPromotionInput(
      promotionFormSchema.parse({
        ...base,
        type: "buy_x_get_y",
        buyQuantity: "2",
        getQuantity: "1",
        maxApplications: "3",
      }),
    );
    expect(bogo.ok && bogo.value.rule).toEqual({
      type: "buy_x_get_y",
      buyQuantity: 2,
      getQuantity: 1,
      discountBasisPoints: 10_000,
      target: { kind: "all" },
      maxApplications: 3,
    });
    const ship = toPromotionInput(promotionFormSchema.parse({ ...base, type: "free_shipping" }));
    expect(ship.ok && ship.value).toMatchObject({
      rule: { type: "free_shipping" },
      code: null,
      minSubtotalAmount: null,
    });
  });

  it("returns type-specific errors", () => {
    expect(
      toPromotionInput(promotionFormSchema.parse({ ...base, type: "percentage", percent: "150" })),
    ).toEqual({
      ok: false,
      errors: { percent: "Cannot exceed 100%" },
    });
    expect(
      toPromotionInput(promotionFormSchema.parse({ ...base, type: "fixed", amount: "0" })),
    ).toMatchObject({
      ok: false,
      errors: { amount: expect.any(String) },
    });
    expect(
      toPromotionInput(
        promotionFormSchema.parse({
          ...base,
          type: "buy_x_get_y",
          buyQuantity: "0",
          getQuantity: "x",
        }),
      ),
    ).toMatchObject({
      ok: false,
      errors: { buyQuantity: "Buy at least 1", getQuantity: "Get at least 1" },
    });
    expect(
      toPromotionInput(
        promotionFormSchema.parse({ ...base, type: "free_shipping", minSubtotal: "abc" }),
      ),
    ).toMatchObject({ ok: false, errors: { minSubtotal: expect.any(String) } });
  });

  it("validates the date window, targets and codes", () => {
    const result = promotionFormSchema.safeParse({
      ...base,
      type: "percentage",
      percent: "10",
      code: "no spaces",
      targetKind: "products",
      targetIds: [],
      startsAt: "2026-05-01T00:00",
      endsAt: "2026-04-01T00:00",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(Object.keys(fieldErrors(result.error)).sort()).toEqual([
        "code",
        "endsAt",
        "targetIds",
      ]);
    }
  });

  it("describes rules for the list view", () => {
    expect(describeRule({ type: "percentage", basisPoints: 1500, target: { kind: "all" } })).toBe(
      "15% off everything",
    );
    expect(
      describeRule({
        type: "buy_x_get_y",
        buyQuantity: 2,
        getQuantity: 1,
        discountBasisPoints: 10_000,
        target: { kind: "categories", categoryIds: [CAT] },
      }),
    ).toBe("Buy 2, get 1 free (1 categories)");
    expect(
      describeRule({
        type: "fixed",
        amount: { amount: 500, currency: "USD" },
        target: { kind: "products", productIds: [CAT, CAT] },
      }),
    ).toBe("5.00 off 2 products");
    expect(describeRule({ type: "free_shipping" })).toBe("Free standard shipping");
  });
});

describe("helpers", () => {
  it("converts form data keeping repeated keys as arrays", () => {
    const form = new FormData();
    form.append("name", "x");
    form.append("targetIds", "a");
    form.append("targetIds", "b");
    form.append("$ACTION_ID_1", "");
    expect(formToObject(form, ["targetIds", "other"])).toEqual({
      name: "x",
      targetIds: ["a", "b"],
      other: [],
    });
  });

  it("validates stock adjustments", () => {
    expect(adjustmentSchema.parse({ productId: CAT, delta: "-3", reason: " damaged " })).toEqual({
      productId: CAT,
      delta: -3,
      reason: "damaged",
    });
    expect(adjustmentSchema.safeParse({ productId: CAT, delta: "0" }).success).toBe(false);
    expect(adjustmentSchema.safeParse({ productId: CAT, delta: "1.5" }).success).toBe(false);
  });
});
