import { type CartLine, cartSubtotal, lineSubtotal } from "./cart.js";
import { type Money, allocate, money, min, percentage, subtract, sum, zero } from "./money.js";

export type PromotionTarget =
  | { readonly kind: "all" }
  | { readonly kind: "products"; readonly productIds: readonly string[] }
  | { readonly kind: "categories"; readonly categoryIds: readonly string[] };

export type PromotionRule =
  | { readonly type: "percentage"; readonly basisPoints: number; readonly target: PromotionTarget }
  | { readonly type: "fixed"; readonly amount: Money; readonly target: PromotionTarget }
  | {
      readonly type: "buy_x_get_y";
      readonly buyQuantity: number;
      readonly getQuantity: number;
      /** Discount on each rewarded unit; 10000 means the unit is free. */
      readonly discountBasisPoints: number;
      readonly target: PromotionTarget;
      readonly maxApplications?: number | null;
    }
  | { readonly type: "free_shipping" };

/**
 * `exclusive` promotions never combine with anything; the engine picks whichever
 * is worth more to the customer: the best exclusive alone or all stackables together.
 */
export type StackingMode = "stackable" | "exclusive";

export interface Promotion {
  readonly id: string;
  readonly name: string;
  readonly code?: string | null;
  readonly rule: PromotionRule;
  readonly stacking: StackingMode;
  /** Lower runs first; matters because stacked discounts compound on what is left. */
  readonly priority: number;
  readonly active: boolean;
  readonly startsAt?: Date | null;
  readonly endsAt?: Date | null;
  readonly minSubtotal?: Money | null;
  readonly maxRedemptions?: number | null;
  readonly redemptionCount?: number;
}

export type RejectionReason =
  | "unknown_code"
  | "inactive"
  | "not_started"
  | "expired"
  | "redemption_limit_reached"
  | "min_subtotal_not_met"
  | "not_applicable"
  | "not_combinable";

export interface AppliedPromotion {
  readonly promotionId: string;
  readonly name: string;
  readonly code: string | null;
  readonly amount: Money;
  readonly freeShipping: boolean;
}

export interface RejectedPromotion {
  readonly promotionId: string | null;
  readonly code: string | null;
  readonly reason: RejectionReason;
}

export interface PromotionResult {
  /** Discount per cart line, index-aligned with the input lines. */
  readonly lineDiscounts: readonly Money[];
  readonly applied: readonly AppliedPromotion[];
  readonly rejected: readonly RejectedPromotion[];
  readonly freeShipping: boolean;
  readonly totalDiscount: Money;
}

export interface PromotionContext {
  readonly now: Date;
  readonly codes?: readonly string[];
}

export class InvalidPromotionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidPromotionError";
  }
}

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

export function validatePromotionRule(rule: PromotionRule): void {
  switch (rule.type) {
    case "percentage":
      if (
        !Number.isInteger(rule.basisPoints) ||
        rule.basisPoints <= 0 ||
        rule.basisPoints > 10_000
      ) {
        throw new InvalidPromotionError("Percentage must be between 0.01% and 100%");
      }
      break;
    case "fixed":
      if (rule.amount.amount <= 0) throw new InvalidPromotionError("Fixed amount must be positive");
      break;
    case "buy_x_get_y":
      if (!Number.isInteger(rule.buyQuantity) || rule.buyQuantity < 1) {
        throw new InvalidPromotionError("Buy quantity must be at least 1");
      }
      if (!Number.isInteger(rule.getQuantity) || rule.getQuantity < 1) {
        throw new InvalidPromotionError("Get quantity must be at least 1");
      }
      if (rule.discountBasisPoints <= 0 || rule.discountBasisPoints > 10_000) {
        throw new InvalidPromotionError("Reward discount must be between 0.01% and 100%");
      }
      if (rule.maxApplications != null && rule.maxApplications < 1) {
        throw new InvalidPromotionError("Max applications must be at least 1");
      }
      break;
    case "free_shipping":
      break;
  }
  if ("target" in rule) {
    if (rule.target.kind === "products" && rule.target.productIds.length === 0) {
      throw new InvalidPromotionError("Product target needs at least one product");
    }
    if (rule.target.kind === "categories" && rule.target.categoryIds.length === 0) {
      throw new InvalidPromotionError("Category target needs at least one category");
    }
  }
}

export function lineMatchesTarget(line: CartLine, target: PromotionTarget): boolean {
  switch (target.kind) {
    case "all":
      return true;
    case "products":
      return target.productIds.includes(line.productId);
    case "categories":
      return line.categoryIds.some((c) => target.categoryIds.includes(c));
  }
}

function eligibility(promo: Promotion, subtotal: Money, now: Date): RejectionReason | null {
  if (!promo.active) return "inactive";
  if (promo.startsAt && now < promo.startsAt) return "not_started";
  if (promo.endsAt && now >= promo.endsAt) return "expired";
  if (promo.maxRedemptions != null && (promo.redemptionCount ?? 0) >= promo.maxRedemptions) {
    return "redemption_limit_reached";
  }
  if (promo.minSubtotal && subtotal.amount < promo.minSubtotal.amount) {
    return "min_subtotal_not_met";
  }
  return null;
}

/** Computes one promotion's discount per line against what is still payable on each line. */
export function computeRuleDiscounts(
  rule: PromotionRule,
  lines: readonly CartLine[],
  remaining: readonly Money[],
): Money[] {
  const currency = lines[0]?.unitPrice.currency ?? "USD";
  const none = lines.map(() => zero(currency));
  switch (rule.type) {
    case "free_shipping":
      return none;
    case "percentage":
      return lines.map((line, i) =>
        lineMatchesTarget(line, rule.target)
          ? percentage(remaining[i]!, rule.basisPoints)
          : none[i]!,
      );
    case "fixed": {
      const matched = lines.map((line) => lineMatchesTarget(line, rule.target));
      const matchedRemaining = remaining.filter((_, i) => matched[i]);
      if (matchedRemaining.length === 0) return none;
      const pool = sum(matchedRemaining);
      if (pool.amount <= 0) return none;
      const parts = allocate(
        min(rule.amount, pool),
        matchedRemaining.map((m) => m.amount),
      );
      let next = 0;
      return lines.map((_, i) => (matched[i] ? parts[next++]! : none[i]!));
    }
    case "buy_x_get_y": {
      const units: { line: number; price: number }[] = [];
      lines.forEach((line, i) => {
        if (!lineMatchesTarget(line, rule.target)) return;
        for (let q = 0; q < line.quantity; q++)
          units.push({ line: i, price: line.unitPrice.amount });
      });
      // Customers get the cheapest units in each group, the usual retail convention.
      units.sort((a, b) => b.price - a.price || a.line - b.line);
      const groupSize = rule.buyQuantity + rule.getQuantity;
      let groups = Math.floor(units.length / groupSize);
      if (rule.maxApplications != null) groups = Math.min(groups, rule.maxApplications);
      const discounts = lines.map(() => 0);
      const rewardUnits: typeof units = [];
      for (let g = 0; g < groups; g++) {
        const chunk = units.slice(g * groupSize, (g + 1) * groupSize);
        rewardUnits.push(...chunk.slice(rule.buyQuantity));
      }
      for (const unit of rewardUnits) {
        const off = percentage(money(unit.price, currency), rule.discountBasisPoints).amount;
        discounts[unit.line] = (discounts[unit.line] ?? 0) + off;
      }
      return discounts.map((d, i) => min(money(d, currency), remaining[i]!));
    }
  }
}

interface Evaluation {
  readonly applied: AppliedPromotion[];
  readonly lineDiscounts: Money[];
  readonly total: Money;
  readonly freeShipping: boolean;
}

function evaluate(lines: readonly CartLine[], promos: readonly Promotion[]): Evaluation {
  const currency = lines[0]?.unitPrice.currency ?? "USD";
  let remaining = lines.map(lineSubtotal);
  const lineDiscounts = lines.map(() => zero(currency));
  const applied: AppliedPromotion[] = [];
  let freeShipping = false;
  for (const promo of promos) {
    const discounts = computeRuleDiscounts(promo.rule, lines, remaining);
    const amount = sum(discounts, currency);
    const isFreeShipping = promo.rule.type === "free_shipping";
    if (amount.amount === 0 && !isFreeShipping) continue;
    remaining = remaining.map((r, i) => subtract(r, discounts[i]!));
    discounts.forEach((d, i) => {
      lineDiscounts[i] = money(lineDiscounts[i]!.amount + d.amount, currency);
    });
    freeShipping ||= isFreeShipping;
    applied.push({
      promotionId: promo.id,
      name: promo.name,
      code: promo.code ? normalizeCode(promo.code) : null,
      amount,
      freeShipping: isFreeShipping,
    });
  }
  return { applied, lineDiscounts, total: sum(lineDiscounts, currency), freeShipping };
}

function byPriority(a: Promotion, b: Promotion): number {
  return a.priority - b.priority || a.id.localeCompare(b.id);
}

function isBetter(a: Evaluation, b: Evaluation): boolean {
  if (a.total.amount !== b.total.amount) return a.total.amount > b.total.amount;
  if (a.freeShipping !== b.freeShipping) return a.freeShipping;
  return false;
}

/**
 * Applies automatic promotions plus any promotions unlocked by `codes`.
 * Discounts never exceed a line's subtotal, and results are deterministic for a given input.
 */
export function applyPromotions(
  lines: readonly CartLine[],
  promotions: readonly Promotion[],
  context: PromotionContext,
): PromotionResult {
  const currency = lines[0]?.unitPrice.currency ?? "USD";
  const codes = new Set((context.codes ?? []).map(normalizeCode).filter(Boolean));
  const subtotal = cartSubtotal(lines, currency);
  const rejected: RejectedPromotion[] = [];
  const candidates: Promotion[] = [];

  const knownCodes = new Set<string>();
  for (const promo of promotions) {
    const code = promo.code ? normalizeCode(promo.code) : null;
    if (code) {
      knownCodes.add(code);
      if (!codes.has(code)) continue;
    }
    const reason = eligibility(promo, subtotal, context.now);
    if (reason) {
      // Silently skipping automatic promotions keeps noise out of the cart UI.
      if (code) rejected.push({ promotionId: promo.id, code, reason });
      continue;
    }
    candidates.push(promo);
  }
  for (const code of codes) {
    if (!knownCodes.has(code)) rejected.push({ promotionId: null, code, reason: "unknown_code" });
  }

  const stackable = candidates.filter((p) => p.stacking === "stackable").sort(byPriority);
  const exclusive = candidates.filter((p) => p.stacking === "exclusive").sort(byPriority);

  let best = evaluate(lines, stackable);
  for (const promo of exclusive) {
    const candidate = evaluate(lines, [promo]);
    if (candidate.applied.length > 0 && isBetter(candidate, best)) {
      best = candidate;
    }
  }

  const appliedIds = new Set(best.applied.map((a) => a.promotionId));
  for (const promo of candidates) {
    if (appliedIds.has(promo.id)) continue;
    const reason: RejectionReason =
      evaluate(lines, [promo]).applied.length === 0 ? "not_applicable" : "not_combinable";
    if (promo.code)
      rejected.push({ promotionId: promo.id, code: normalizeCode(promo.code), reason });
  }

  return {
    lineDiscounts: best.lineDiscounts,
    applied: best.applied,
    rejected,
    freeShipping: best.freeShipping,
    totalDiscount: best.total,
  };
}
