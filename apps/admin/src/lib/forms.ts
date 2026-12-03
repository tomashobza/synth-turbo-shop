import {
  ORDER_STATUSES,
  type PromotionRule,
  type PromotionTarget,
  isValidSku,
  isValidSlug,
  money,
  parseMoney,
  slugify,
} from "@turbo-shop/core";
import type { ProductInput, PromotionInput } from "@turbo-shop/db";
import { z } from "zod";

export type FormState =
  | { status: "idle" }
  | { status: "error"; message?: string; fieldErrors?: Partial<Record<string, string>> }
  | { status: "success"; message: string };

export const idleState: FormState = { status: "idle" };

export function fieldErrors(error: z.ZodError): Partial<Record<string, string>> {
  const out: Partial<Record<string, string>> = {};
  for (const issue of error.issues) out[issue.path.join(".") || "form"] ??= issue.message;
  return out;
}

const moneyString = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .transform((value, ctx) => {
      try {
        const m = parseMoney(value);
        if (m.amount < 0) throw new RangeError();
        return m.amount;
      } catch {
        ctx.addIssue({ code: "custom", message: `${label} must be a positive amount like 19.99` });
        return z.NEVER;
      }
    });

const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("")])
  .optional()
  .transform((v) => v === "on" || v === "true");

const optionalUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^[0-9a-f-]{36}$/i.test(v), "Choose a category");

export const productFormSchema = z
  .object({
    name: z.string().trim().min(2, "Name is required").max(120),
    slug: z.string().trim().toLowerCase().optional().default(""),
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .refine(isValidSku, "SKU must be 2-32 letters, digits or dashes"),
    description: z.string().trim().max(2000).default(""),
    price: moneyString("Price"),
    categoryId: optionalUuid,
    taxCategory: z.enum(["standard", "reduced", "exempt"]),
    active: checkbox,
    featured: checkbox,
    initialStock: z.coerce
      .number()
      .int("Stock must be a whole number")
      .min(0)
      .max(100_000)
      .optional(),
  })
  .transform((v) => ({ ...v, slug: v.slug || slugify(v.name) }))
  .refine((v) => isValidSlug(v.slug), {
    path: ["slug"],
    message: "Slug may contain a-z, 0-9 and dashes",
  });

export function toProductInput(
  v: z.infer<typeof productFormSchema>,
): ProductInput & { initialStock?: number } {
  return {
    name: v.name,
    slug: v.slug,
    sku: v.sku,
    description: v.description,
    priceAmount: v.price,
    categoryId: v.categoryId,
    taxCategory: v.taxCategory,
    active: v.active,
    featured: v.featured,
    ...(v.initialStock !== undefined ? { initialStock: v.initialStock } : {}),
  };
}

export const adjustmentSchema = z.object({
  productId: z.uuid(),
  delta: z.coerce
    .number()
    .int("Adjustment must be a whole number")
    .refine((n) => n !== 0, "Adjustment cannot be zero"),
  reason: z.string().trim().max(200).default(""),
});

export const orderTransitionSchema = z.object({
  orderId: z.uuid(),
  to: z.enum(ORDER_STATUSES),
});

const percent = z.coerce
  .number({ message: "Enter a percentage" })
  .gt(0, "Must be more than 0%")
  .lte(100, "Cannot exceed 100%")
  .transform((p) => Math.round(p * 100));

const optionalDate = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(v) ? v : `${v}Z`);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: "custom", message: "Invalid date" });
      return z.NEVER;
    }
    return d;
  });

const optionalPositiveInt = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) {
      ctx.addIssue({ code: "custom", message: "Must be a whole number of at least 1" });
      return z.NEVER;
    }
    return n;
  });

export const PROMOTION_TYPES = ["percentage", "fixed", "buy_x_get_y", "free_shipping"] as const;

export const promotionFormSchema = z
  .object({
    name: z.string().trim().min(2, "Name is required").max(120),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]*$/, "Codes contain only letters, digits, - and _")
      .max(32)
      .optional()
      .default(""),
    type: z.enum(PROMOTION_TYPES),
    percent: z.string().optional(),
    amount: z.string().optional(),
    buyQuantity: z.string().optional(),
    getQuantity: z.string().optional(),
    maxApplications: optionalPositiveInt,
    targetKind: z.enum(["all", "categories", "products"]).default("all"),
    targetIds: z.array(z.uuid()).default([]),
    stacking: z.enum(["stackable", "exclusive"]),
    priority: z.coerce.number().int().min(0).max(10_000).default(100),
    active: checkbox,
    startsAt: optionalDate,
    endsAt: optionalDate,
    minSubtotal: z.string().optional(),
    maxRedemptions: optionalPositiveInt,
  })
  .superRefine((v, ctx) => {
    if (v.startsAt && v.endsAt && v.endsAt <= v.startsAt) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Must be after the start date" });
    }
    if (v.type !== "free_shipping" && v.targetKind !== "all" && v.targetIds.length === 0) {
      ctx.addIssue({ code: "custom", path: ["targetIds"], message: "Pick at least one" });
    }
  });

export type PromotionFormValues = z.infer<typeof promotionFormSchema>;

/** Builds the engine rule from the flat form; returns field errors for type-specific inputs. */
export function toPromotionInput(
  v: PromotionFormValues,
): { ok: true; value: PromotionInput } | { ok: false; errors: Partial<Record<string, string>> } {
  const errors: Partial<Record<string, string>> = {};
  const target: PromotionTarget =
    v.targetKind === "categories"
      ? { kind: "categories", categoryIds: v.targetIds }
      : v.targetKind === "products"
        ? { kind: "products", productIds: v.targetIds }
        : { kind: "all" };

  let rule: PromotionRule | null = null;
  switch (v.type) {
    case "percentage": {
      const p = percent.safeParse(v.percent);
      if (!p.success) errors.percent = p.error.issues[0]?.message;
      else rule = { type: "percentage", basisPoints: p.data, target };
      break;
    }
    case "fixed": {
      const a = moneyString("Amount").safeParse(v.amount ?? "");
      if (!a.success || a.data === 0) errors.amount = "Amount must be a positive amount like 5.00";
      else rule = { type: "fixed", amount: money(a.data), target };
      break;
    }
    case "buy_x_get_y": {
      const buy = Number(v.buyQuantity);
      const get = Number(v.getQuantity);
      const p = percent.safeParse(v.percent || "100");
      if (!Number.isInteger(buy) || buy < 1) errors.buyQuantity = "Buy at least 1";
      if (!Number.isInteger(get) || get < 1) errors.getQuantity = "Get at least 1";
      if (!p.success) errors.percent = p.error.issues[0]?.message;
      if (Object.keys(errors).length === 0 && p.success) {
        rule = {
          type: "buy_x_get_y",
          buyQuantity: buy,
          getQuantity: get,
          discountBasisPoints: p.data,
          target,
          maxApplications: v.maxApplications,
        };
      }
      break;
    }
    case "free_shipping":
      rule = { type: "free_shipping" };
      break;
  }

  let minSubtotalAmount: number | null = null;
  if (v.minSubtotal) {
    const m = moneyString("Minimum").safeParse(v.minSubtotal);
    if (!m.success) errors.minSubtotal = m.error.issues[0]?.message;
    else minSubtotalAmount = m.data;
  }
  if (!rule || Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name: v.name,
      code: v.code || null,
      rule,
      stacking: v.stacking,
      priority: v.priority,
      active: v.active,
      startsAt: v.startsAt,
      endsAt: v.endsAt,
      minSubtotalAmount,
      maxRedemptions: v.maxRedemptions,
    },
  };
}

/** Reads a FormData into a plain object, keeping repeated keys as arrays. */
export function formToObject(
  form: FormData,
  arrayKeys: readonly string[] = [],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$")) continue;
    out[key] = arrayKeys.includes(key) ? form.getAll(key) : form.get(key);
  }
  for (const key of arrayKeys) out[key] ??= [];
  return out;
}

export function describeRule(rule: PromotionRule): string {
  const scope = (t: PromotionTarget) =>
    t.kind === "all"
      ? "everything"
      : t.kind === "categories"
        ? `${t.categoryIds.length} categories`
        : `${t.productIds.length} products`;
  switch (rule.type) {
    case "percentage":
      return `${rule.basisPoints / 100}% off ${scope(rule.target)}`;
    case "fixed":
      return `${(rule.amount.amount / 100).toFixed(2)} off ${scope(rule.target)}`;
    case "buy_x_get_y":
      return `Buy ${rule.buyQuantity}, get ${rule.getQuantity} ${rule.discountBasisPoints === 10_000 ? "free" : `${rule.discountBasisPoints / 100}% off`} (${scope(rule.target)})`;
    case "free_shipping":
      return "Free standard shipping";
  }
}
