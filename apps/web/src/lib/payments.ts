import "server-only";
import { FakePaymentProvider, type PaymentProvider } from "@turbo-shop/core";

let provider: PaymentProvider | undefined;

/** shortcut: always the fake processor; swap in a real PaymentProvider when one is contracted. */
export function payments(): PaymentProvider {
  provider ??= new FakePaymentProvider();
  return provider;
}
