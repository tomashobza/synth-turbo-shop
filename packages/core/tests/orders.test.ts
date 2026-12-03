import { describe, expect, it } from "vitest";
import {
  InvalidTransitionError,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  allowedTransitions,
  assertTransition,
  canTransition,
  isOrderStatus,
  isTerminal,
  restocksOnTransition,
} from "../src/orders.js";

describe("order status machine", () => {
  it("allows the happy path", () => {
    expect(canTransition("pending_payment", "paid")).toBe(true);
    expect(canTransition("paid", "fulfilled")).toBe(true);
    expect(canTransition("fulfilled", "delivered")).toBe(true);
  });

  it("blocks going backwards or out of terminal states", () => {
    expect(canTransition("fulfilled", "paid")).toBe(false);
    expect(canTransition("cancelled", "paid")).toBe(false);
    expect(canTransition("fulfilled", "cancelled")).toBe(false);
    expect(() => assertTransition("delivered", "paid")).toThrow(InvalidTransitionError);
    expect(() => assertTransition("paid", "cancelled")).not.toThrow();
  });

  it("marks terminal statuses", () => {
    expect(isTerminal("cancelled")).toBe(true);
    expect(isTerminal("refunded")).toBe(true);
    expect(isTerminal("payment_failed")).toBe(true);
    expect(isTerminal("paid")).toBe(false);
    expect(allowedTransitions("paid")).toEqual(["fulfilled", "cancelled", "refunded"]);
  });

  it("only restocks paid orders that never shipped", () => {
    expect(restocksOnTransition("paid", "cancelled")).toBe(true);
    expect(restocksOnTransition("paid", "refunded")).toBe(true);
    expect(restocksOnTransition("fulfilled", "refunded")).toBe(false);
    expect(restocksOnTransition("pending_payment", "cancelled")).toBe(false);
  });

  it("labels every status", () => {
    for (const s of ORDER_STATUSES) expect(ORDER_STATUS_LABELS[s]).toBeTruthy();
    expect(isOrderStatus("paid")).toBe(true);
    expect(isOrderStatus("lost")).toBe(false);
  });
});
