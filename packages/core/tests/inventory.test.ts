import { describe, expect, it } from "vitest";
import {
  InventoryError,
  adjustStock,
  available,
  commitReservation,
  consolidate,
  isReservationExpired,
  planReservation,
  releaseReservation,
  reservationExpiry,
  stockStatus,
} from "../src/inventory.js";

const level = (productId: string, onHand: number, reserved = 0) => ({
  productId,
  onHand,
  reserved,
});

describe("inventory", () => {
  it("computes availability and never goes negative", () => {
    expect(available(level("a", 10, 3))).toBe(7);
    expect(available(level("a", 2, 5))).toBe(0);
  });

  it("classifies stock status", () => {
    expect(stockStatus(level("a", 0))).toBe("out_of_stock");
    expect(stockStatus(level("a", 5))).toBe("low_stock");
    expect(stockStatus(level("a", 6))).toBe("in_stock");
    expect(stockStatus(level("a", 10, 8), 1)).toBe("in_stock");
    expect(stockStatus(level("a", 10, 9), 1)).toBe("low_stock");
  });

  it("consolidates duplicate requests and rejects bad quantities", () => {
    expect(
      consolidate([
        { productId: "a", quantity: 1 },
        { productId: "b", quantity: 2 },
        { productId: "a", quantity: 3 },
      ]),
    ).toEqual([
      { productId: "a", quantity: 4 },
      { productId: "b", quantity: 2 },
    ]);
    expect(() => consolidate([{ productId: "a", quantity: 0 }])).toThrow(InventoryError);
  });

  it("plans a reservation when stock is sufficient", () => {
    const r = planReservation(
      [
        { productId: "a", quantity: 2 },
        { productId: "b", quantity: 1 },
      ],
      [level("a", 5, 1), level("b", 1)],
    );
    expect(r).toEqual({ ok: true, value: [level("a", 5, 3), level("b", 1, 1)] });
  });

  it("fails the whole plan and lists every shortage", () => {
    const r = planReservation(
      [
        { productId: "a", quantity: 2 },
        { productId: "b", quantity: 1 },
        { productId: "c", quantity: 1 },
        { productId: "a", quantity: 3 },
      ],
      [level("a", 4, 0), level("b", 3)],
    );
    expect(r).toEqual({
      ok: false,
      error: [
        { productId: "a", requested: 5, available: 4 },
        { productId: "c", requested: 1, available: 0 },
      ],
    });
  });

  it("releases and commits reservations", () => {
    expect(releaseReservation(level("a", 5, 3), 2)).toEqual(level("a", 5, 1));
    expect(commitReservation(level("a", 5, 3), 3)).toEqual(level("a", 2, 0));
    expect(() => releaseReservation(level("a", 5, 1), 2)).toThrow(InventoryError);
    expect(() => commitReservation(level("a", 5, 1), 2)).toThrow(InventoryError);
  });

  it("adjusts stock but protects reserved units", () => {
    expect(adjustStock(level("a", 5, 2), 10)).toEqual({ ok: true, value: level("a", 15, 2) });
    expect(adjustStock(level("a", 5, 2), -3)).toEqual({ ok: true, value: level("a", 2, 2) });
    expect(adjustStock(level("a", 5, 2), -4)).toMatchObject({ ok: false });
    expect(adjustStock(level("a", 5, 0), -6)).toEqual({
      ok: false,
      error: "Stock cannot go negative",
    });
    expect(adjustStock(level("a", 5, 0), 0.5)).toMatchObject({ ok: false });
  });

  it("computes reservation expiry", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const expires = reservationExpiry(now);
    expect(expires.toISOString()).toBe("2026-01-01T00:15:00.000Z");
    expect(isReservationExpired(expires, new Date("2026-01-01T00:14:59Z"))).toBe(false);
    expect(isReservationExpired(expires, expires)).toBe(true);
    expect(reservationExpiry(now, 1).getTime() - now.getTime()).toBe(60_000);
  });
});
