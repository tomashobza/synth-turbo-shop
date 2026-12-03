import {
  type Promotion,
  type PromotionRule,
  type StackingMode,
  money,
  normalizeCode,
  validatePromotionRule,
} from "@turbo-shop/core";
import { and, asc, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import type { Executor } from "../client.js";
import { type PromotionRow, promotions } from "../schema.js";

export function toPromotion(row: PromotionRow): Promotion & { createdAt: Date } {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    rule: row.rule,
    stacking: row.stacking,
    priority: row.priority,
    active: row.active,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    minSubtotal: row.minSubtotalAmount != null ? money(row.minSubtotalAmount) : null,
    maxRedemptions: row.maxRedemptions,
    redemptionCount: row.redemptionCount,
    createdAt: row.createdAt,
  };
}

export interface PromotionInput {
  name: string;
  code?: string | null;
  rule: PromotionRule;
  stacking?: StackingMode;
  priority?: number;
  active?: boolean;
  startsAt?: Date | null;
  endsAt?: Date | null;
  minSubtotalAmount?: number | null;
  maxRedemptions?: number | null;
}

export class DuplicatePromotionCodeError extends Error {
  constructor(code: string) {
    super(`Promotion code ${code} is already in use`);
    this.name = "DuplicatePromotionCodeError";
  }
}

function toValues(input: PromotionInput) {
  validatePromotionRule(input.rule);
  if (input.startsAt && input.endsAt && input.endsAt <= input.startsAt) {
    throw new RangeError("Promotion must end after it starts");
  }
  const code = input.code ? normalizeCode(input.code) : null;
  return { ...input, code };
}

async function guardUnique<T>(code: string | null, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause ?? error;
    if ((cause as { code?: string }).code === "23505" && code)
      throw new DuplicatePromotionCodeError(code);
    throw error;
  }
}

export async function createPromotion(db: Executor, input: PromotionInput) {
  const values = toValues(input);
  const [row] = await guardUnique(values.code, () =>
    db.insert(promotions).values(values).returning(),
  );
  return toPromotion(row!);
}

export async function updatePromotion(db: Executor, id: string, input: PromotionInput) {
  const values = toValues(input);
  const [row] = await guardUnique(values.code, () =>
    db.update(promotions).set(values).where(eq(promotions.id, id)).returning(),
  );
  return row ? toPromotion(row) : null;
}

export async function setPromotionActive(db: Executor, id: string, active: boolean): Promise<void> {
  await db.update(promotions).set({ active }).where(eq(promotions.id, id));
}

export async function deletePromotion(db: Executor, id: string): Promise<boolean> {
  const rows = await db
    .delete(promotions)
    .where(eq(promotions.id, id))
    .returning({ id: promotions.id });
  return rows.length > 0;
}

export async function getPromotion(db: Executor, id: string) {
  const [row] = await db.select().from(promotions).where(eq(promotions.id, id));
  return row ? toPromotion(row) : null;
}

export async function listPromotions(db: Executor) {
  const rows = await db
    .select()
    .from(promotions)
    .orderBy(desc(promotions.active), asc(promotions.priority), asc(promotions.name));
  return rows.map(toPromotion);
}

/**
 * Promotions the engine should consider for a cart: every automatic one plus
 * any whose code was entered. Window and limit checks happen in the engine so
 * it can report why a code was rejected.
 */
export async function getPromotionsForCart(db: Executor, codes: readonly string[], now: Date) {
  const normalized = [...new Set(codes.map(normalizeCode).filter(Boolean))];
  const rows = await db
    .select()
    .from(promotions)
    .where(
      or(
        and(
          isNull(promotions.code),
          eq(promotions.active, true),
          or(isNull(promotions.endsAt), gt(promotions.endsAt, now)),
        ),
        normalized.length ? inArray(promotions.code, normalized) : sql`false`,
      ),
    );
  return rows.map(toPromotion);
}

export async function incrementRedemptions(db: Executor, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await db
    .update(promotions)
    .set({ redemptionCount: sql`${promotions.redemptionCount} + 1` })
    .where(inArray(promotions.id, [...ids]));
}

export type StoredPromotion = ReturnType<typeof toPromotion>;
