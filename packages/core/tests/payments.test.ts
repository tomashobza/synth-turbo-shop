import { describe, expect, it } from "vitest";
import { money } from "../src/money.js";
import {
  type CardDetails,
  FakePaymentProvider,
  TEST_CARDS,
  cardBrand,
  luhnValid,
  validateCard,
} from "../src/payments.js";

const NOW = new Date("2026-03-15T00:00:00Z");
const card = (overrides: Partial<CardDetails> = {}): CardDetails => ({
  number: TEST_CARDS.success,
  expMonth: 12,
  expYear: 2030,
  cvc: "123",
  holderName: "Ada Lovelace",
  ...overrides,
});

describe("card validation", () => {
  it("checks the Luhn checksum", () => {
    expect(luhnValid("4242 4242 4242 4242")).toBe(true);
    expect(luhnValid("4242-4242-4242-4241")).toBe(false);
    expect(luhnValid("1234")).toBe(false);
    expect(luhnValid("4242abcd42424242")).toBe(false);
  });

  it("detects brands", () => {
    expect(cardBrand("4242424242424242")).toBe("visa");
    expect(cardBrand("5555555555554444")).toBe("mastercard");
    expect(cardBrand("2223003122003222")).toBe("mastercard");
    expect(cardBrand("378282246310005")).toBe("amex");
    expect(cardBrand("6011111111111117")).toBe("unknown");
  });

  it("validates cvc length by brand", () => {
    expect(validateCard(card({ cvc: "12" }), NOW)?.message).toMatch(/Security code/);
    expect(validateCard(card({ number: "378282246310005", cvc: "123" }), NOW)).not.toBeNull();
    expect(validateCard(card({ number: "378282246310005", cvc: "1234" }), NOW)).toBeNull();
  });

  it("treats cards as valid through the end of the expiry month", () => {
    expect(validateCard(card({ expMonth: 3, expYear: 2026 }), NOW)).toBeNull();
    expect(validateCard(card({ expMonth: 2, expYear: 2026 }), NOW)?.code).toBe("expired_card");
    expect(validateCard(card({ expMonth: 3, expYear: 26 }), NOW)).toBeNull();
  });

  it("rejects bad months and missing names", () => {
    expect(validateCard(card({ expMonth: 13 }), NOW)?.message).toMatch(/month/);
    expect(validateCard(card({ holderName: "  " }), NOW)?.message).toMatch(/name/);
  });
});

describe("FakePaymentProvider", () => {
  it("charges the success card", async () => {
    const provider = new FakePaymentProvider(() => NOW);
    const r = await provider.charge({ amount: money(4599), card: card(), idempotencyKey: "k1" });
    expect(r).toEqual({
      ok: true,
      value: {
        id: "ch_fake_000001",
        amount: money(4599),
        brand: "visa",
        last4: "4242",
        status: "succeeded",
        refunded: money(0),
      },
    });
    expect(provider.chargeCount).toBe(1);
  });

  it.each([
    [TEST_CARDS.declined, "card_declined"],
    [TEST_CARDS.insufficientFunds, "insufficient_funds"],
    [TEST_CARDS.processingError, "processing_error"],
    ["4242424242424241", "invalid_card"],
  ])("fails card %s with %s", async (number, code) => {
    const provider = new FakePaymentProvider(() => NOW);
    const r = await provider.charge({
      amount: money(100),
      card: card({ number }),
      idempotencyKey: "k",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe(code);
    expect(provider.chargeCount).toBe(0);
  });

  it("rejects non-positive amounts", async () => {
    const provider = new FakePaymentProvider(() => NOW);
    const r = await provider.charge({ amount: money(0), card: card(), idempotencyKey: "k" });
    expect(r.ok).toBe(false);
  });

  it("is idempotent per key", async () => {
    const provider = new FakePaymentProvider(() => NOW);
    const a = await provider.charge({ amount: money(100), card: card(), idempotencyKey: "same" });
    const b = await provider.charge({ amount: money(100), card: card(), idempotencyKey: "same" });
    const c = await provider.charge({ amount: money(100), card: card(), idempotencyKey: "other" });
    expect(a).toEqual(b);
    expect(provider.chargeCount).toBe(2);
    expect(c.ok && c.value.id).toBe("ch_fake_000002");
  });

  it("refunds partially and fully, never beyond the charge", async () => {
    const provider = new FakePaymentProvider(() => NOW);
    const charged = await provider.charge({
      amount: money(1000),
      card: card(),
      idempotencyKey: "r",
    });
    if (!charged.ok) throw new Error("expected charge");
    const id = charged.value.id;
    const partial = await provider.refund(id, money(400));
    expect(partial.ok && partial.value.status).toBe("partially_refunded");
    expect((await provider.refund(id, money(700))).ok).toBe(false);
    const full = await provider.refund(id, money(600));
    expect(full.ok && full.value.status).toBe("refunded");
    expect(provider.getCharge(id)?.refunded).toEqual(money(1000));
    expect((await provider.refund("missing", money(1))).ok).toBe(false);
    expect((await provider.refund(id, money(1, "EUR"))).ok).toBe(false);
  });
});
