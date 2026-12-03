import { type Result, err, ok } from "./result.js";

export interface StockLevel {
  readonly productId: string;
  readonly onHand: number;
  readonly reserved: number;
}

export interface ReservationRequest {
  readonly productId: string;
  readonly quantity: number;
}

export interface Shortage {
  readonly productId: string;
  readonly requested: number;
  readonly available: number;
}

export const RESERVATION_TTL_MINUTES = 15;
export const LOW_STOCK_THRESHOLD = 5;

export class InventoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InventoryError";
  }
}

export function available(level: StockLevel): number {
  return Math.max(0, level.onHand - level.reserved);
}

export function stockStatus(
  level: StockLevel,
  threshold = LOW_STOCK_THRESHOLD,
): "in_stock" | "low_stock" | "out_of_stock" {
  const n = available(level);
  if (n === 0) return "out_of_stock";
  return n <= threshold ? "low_stock" : "in_stock";
}

/** Merges repeated product ids so a cart can never reserve the same stock twice. */
export function consolidate(requests: readonly ReservationRequest[]): ReservationRequest[] {
  const totals = new Map<string, number>();
  for (const r of requests) {
    if (!Number.isInteger(r.quantity) || r.quantity < 1) {
      throw new InventoryError(`Invalid quantity ${r.quantity} for ${r.productId}`);
    }
    totals.set(r.productId, (totals.get(r.productId) ?? 0) + r.quantity);
  }
  return [...totals].map(([productId, quantity]) => ({ productId, quantity }));
}

/**
 * Checks every request against current levels and returns the levels after
 * reserving. All-or-nothing: one shortage fails the whole plan.
 */
export function planReservation(
  requests: readonly ReservationRequest[],
  levels: readonly StockLevel[],
): Result<StockLevel[], Shortage[]> {
  const byId = new Map(levels.map((l) => [l.productId, l]));
  const shortages: Shortage[] = [];
  const next: StockLevel[] = [];
  for (const req of consolidate(requests)) {
    const level = byId.get(req.productId);
    const free = level ? available(level) : 0;
    if (!level || free < req.quantity) {
      shortages.push({ productId: req.productId, requested: req.quantity, available: free });
      continue;
    }
    next.push({ ...level, reserved: level.reserved + req.quantity });
  }
  return shortages.length > 0 ? err(shortages) : ok(next);
}

export function releaseReservation(level: StockLevel, quantity: number): StockLevel {
  if (quantity > level.reserved) {
    throw new InventoryError(`Cannot release ${quantity}; only ${level.reserved} reserved`);
  }
  return { ...level, reserved: level.reserved - quantity };
}

/** Converts a reservation into a sale: the units leave the warehouse. */
export function commitReservation(level: StockLevel, quantity: number): StockLevel {
  if (quantity > level.reserved || quantity > level.onHand) {
    throw new InventoryError(`Cannot commit ${quantity} units of ${level.productId}`);
  }
  return { ...level, onHand: level.onHand - quantity, reserved: level.reserved - quantity };
}

/** Manual stock adjustments may not drop on-hand below what is already promised. */
export function adjustStock(level: StockLevel, delta: number): Result<StockLevel, string> {
  if (!Number.isInteger(delta)) return err("Adjustment must be a whole number");
  const onHand = level.onHand + delta;
  if (onHand < 0) return err("Stock cannot go negative");
  if (onHand < level.reserved) {
    return err(`${level.reserved} units are reserved by pending orders`);
  }
  return ok({ ...level, onHand });
}

export function reservationExpiry(now: Date, ttlMinutes = RESERVATION_TTL_MINUTES): Date {
  return new Date(now.getTime() + ttlMinutes * 60_000);
}

export function isReservationExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() >= expiresAt.getTime();
}
