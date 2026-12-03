import type { Money } from "@turbo-shop/core";
import { formatMoney } from "@turbo-shop/core";
import type { RejectionReason } from "@turbo-shop/core";

export const formatPrice = (m: Money) => formatMoney(m);

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

export const COUNTRY_NAMES: Record<string, string> = {
  US: "United States",
  DE: "Germany",
  GB: "United Kingdom",
};

const REJECTION_MESSAGES: Record<RejectionReason, string> = {
  unknown_code: "is not a valid code",
  inactive: "is no longer active",
  not_started: "is not active yet",
  expired: "has expired",
  redemption_limit_reached: "has been fully redeemed",
  min_subtotal_not_met: "requires a higher order total",
  not_applicable: "does not apply to the items in your cart",
  not_combinable: "cannot be combined with a better offer you already have",
};

export function rejectionMessage(code: string | null, reason: RejectionReason): string {
  return `${code ?? "This promotion"} ${REJECTION_MESSAGES[reason]}`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
