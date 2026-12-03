import type { Money } from "./money.js";
import { type Result, err, ok } from "./result.js";

export interface CardDetails {
  readonly number: string;
  readonly expMonth: number;
  readonly expYear: number;
  readonly cvc: string;
  readonly holderName: string;
}

export type CardBrand = "visa" | "mastercard" | "amex" | "unknown";

export type PaymentFailureCode =
  | "invalid_card"
  | "expired_card"
  | "card_declined"
  | "insufficient_funds"
  | "processing_error";

export interface PaymentFailure {
  readonly code: PaymentFailureCode;
  readonly message: string;
}

export interface Charge {
  readonly id: string;
  readonly amount: Money;
  readonly brand: CardBrand;
  readonly last4: string;
  readonly status: "succeeded" | "refunded" | "partially_refunded";
  readonly refunded: Money;
}

export interface ChargeRequest {
  readonly amount: Money;
  readonly card: CardDetails;
  /** Retrying with the same key must never charge twice. */
  readonly idempotencyKey: string;
  readonly description?: string;
}

/** Boundary to a payment processor; the shop only depends on this contract. */
export interface PaymentProvider {
  charge(request: ChargeRequest): Promise<Result<Charge, PaymentFailure>>;
  refund(chargeId: string, amount: Money): Promise<Result<Charge, PaymentFailure>>;
}

export function digitsOnly(cardNumber: string): string {
  return cardNumber.replace(/[\s-]/g, "");
}

export function luhnValid(cardNumber: string): boolean {
  const digits = digitsOnly(cardNumber);
  if (!/^\d{12,19}$/.test(digits)) return false;
  let total = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    total += d;
  }
  return total % 10 === 0;
}

export function cardBrand(cardNumber: string): CardBrand {
  const d = digitsOnly(cardNumber);
  if (/^4/.test(d)) return "visa";
  if (/^(5[1-5]|2[2-7])/.test(d)) return "mastercard";
  if (/^3[47]/.test(d)) return "amex";
  return "unknown";
}

export function validateCard(card: CardDetails, now: Date): PaymentFailure | null {
  if (!luhnValid(card.number)) return { code: "invalid_card", message: "Card number is invalid" };
  const cvcLength = cardBrand(card.number) === "amex" ? 4 : 3;
  if (!new RegExp(`^\\d{${cvcLength}}$`).test(card.cvc)) {
    return { code: "invalid_card", message: "Security code is invalid" };
  }
  if (!Number.isInteger(card.expMonth) || card.expMonth < 1 || card.expMonth > 12) {
    return { code: "invalid_card", message: "Expiry month is invalid" };
  }
  const year = card.expYear < 100 ? 2000 + card.expYear : card.expYear;
  // Cards are valid through the last day of their expiry month.
  const expiresAt = Date.UTC(year, card.expMonth, 1);
  if (now.getTime() >= expiresAt) return { code: "expired_card", message: "Card has expired" };
  if (!card.holderName.trim()) return { code: "invalid_card", message: "Cardholder name is required" };
  return null;
}

/** Magic numbers mirror the test cards real processors publish. */
export const TEST_CARDS = {
  success: "4242424242424242",
  declined: "4000000000000002",
  insufficientFunds: "4000000000009995",
  processingError: "4000000000000119",
} as const;

const FAILURES: Record<string, PaymentFailure> = {
  [TEST_CARDS.declined]: { code: "card_declined", message: "Your card was declined" },
  [TEST_CARDS.insufficientFunds]: {
    code: "insufficient_funds",
    message: "Your card has insufficient funds",
  },
  [TEST_CARDS.processingError]: {
    code: "processing_error",
    message: "We could not process your payment, please try again",
  },
};

/** Deterministic in-memory processor used in development, tests and e2e. */
export class FakePaymentProvider implements PaymentProvider {
  private readonly charges = new Map<string, Charge>();
  private readonly byIdempotencyKey = new Map<string, Result<Charge, PaymentFailure>>();
  private sequence = 0;

  constructor(private readonly clock: () => Date = () => new Date()) {}

  async charge(request: ChargeRequest): Promise<Result<Charge, PaymentFailure>> {
    const previous = this.byIdempotencyKey.get(request.idempotencyKey);
    if (previous) return previous;
    const result = this.process(request);
    this.byIdempotencyKey.set(request.idempotencyKey, result);
    return result;
  }

  async refund(chargeId: string, amount: Money): Promise<Result<Charge, PaymentFailure>> {
    const charge = this.charges.get(chargeId);
    if (!charge) return err({ code: "processing_error", message: "Unknown charge" });
    if (amount.currency !== charge.amount.currency || amount.amount <= 0) {
      return err({ code: "processing_error", message: "Invalid refund amount" });
    }
    const refunded = charge.refunded.amount + amount.amount;
    if (refunded > charge.amount.amount) {
      return err({ code: "processing_error", message: "Refund exceeds charge" });
    }
    const updated: Charge = {
      ...charge,
      refunded: { amount: refunded, currency: charge.amount.currency },
      status: refunded === charge.amount.amount ? "refunded" : "partially_refunded",
    };
    this.charges.set(chargeId, updated);
    return ok(updated);
  }

  getCharge(chargeId: string): Charge | undefined {
    return this.charges.get(chargeId);
  }

  get chargeCount(): number {
    return this.charges.size;
  }

  private process(request: ChargeRequest): Result<Charge, PaymentFailure> {
    if (request.amount.amount <= 0) {
      return err({ code: "processing_error", message: "Charge amount must be positive" });
    }
    const invalid = validateCard(request.card, this.clock());
    if (invalid) return err(invalid);
    const number = digitsOnly(request.card.number);
    const failure = FAILURES[number];
    if (failure) return err(failure);
    this.sequence += 1;
    const charge: Charge = {
      id: `ch_fake_${this.sequence.toString().padStart(6, "0")}`,
      amount: request.amount,
      brand: cardBrand(number),
      last4: number.slice(-4),
      status: "succeeded",
      refunded: { amount: 0, currency: request.amount.currency },
    };
    this.charges.set(charge.id, charge);
    return ok(charge);
  }
}
