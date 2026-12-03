import { type Money, ORDER_STATUS_LABELS, type OrderStatus, formatMoney } from "@turbo-shop/core";
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx.js";

export type Tone = "neutral" | "success" | "warning" | "danger" | "info";

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("ts-badge", `ts-badge--${tone}`)}>{children}</span>;
}

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx("ts-card", className)} {...rest} />;
}

export interface PriceProps {
  value: Money;
  /** Original price, shown struck through when higher than `value`. */
  compareAt?: Money | null;
  className?: string;
}

export function Price({ value, compareAt, className }: PriceProps) {
  const discounted = compareAt && compareAt.amount > value.amount;
  return (
    <span className={cx("ts-price", discounted && "ts-price--sale", className)}>
      {discounted ? (
        <>
          <span className="ts-visually-hidden">Was </span>
          <s className="ts-price__was">{formatMoney(compareAt)}</s>{" "}
          <span className="ts-visually-hidden">now </span>
        </>
      ) : null}
      <span className="ts-price__now">{formatMoney(value)}</span>
    </span>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
}) {
  // Errors interrupt screen readers; everything else is announced politely.
  const role = tone === "danger" ? "alert" : "status";
  return (
    <div className={cx("ts-alert", `ts-alert--${tone}`)} role={role}>
      {title ? <strong className="ts-alert__title">{title}</strong> : null}
      {children ? <div className="ts-alert__body">{children}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="ts-empty">
      <h2 className="ts-empty__title">{title}</h2>
      {description ? <p className="ts-empty__description">{description}</p> : null}
      {action ? <div className="ts-empty__action">{action}</div> : null}
    </div>
  );
}

export type StockState = "in_stock" | "low_stock" | "out_of_stock";

export function StockBadge({ status, available }: { status: StockState; available?: number }) {
  switch (status) {
    case "in_stock":
      return <Badge tone="success">In stock</Badge>;
    case "low_stock":
      return (
        <Badge tone="warning">{available != null ? `Only ${available} left` : "Low stock"}</Badge>
      );
    case "out_of_stock":
      return <Badge tone="danger">Out of stock</Badge>;
  }
}

const STATUS_TONES: Record<OrderStatus, Tone> = {
  pending_payment: "warning",
  payment_failed: "danger",
  paid: "info",
  fulfilled: "info",
  delivered: "success",
  cancelled: "neutral",
  refunded: "neutral",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

export interface SummaryRow {
  label: ReactNode;
  value: Money;
  /** Shown as a negative amount, e.g. discounts. */
  negative?: boolean;
  emphasis?: boolean;
}

export function MoneySummary({ rows }: { rows: readonly SummaryRow[] }) {
  return (
    <dl className="ts-summary">
      {rows.map((row, i) => (
        <div key={i} className={cx("ts-summary__row", row.emphasis && "ts-summary__row--total")}>
          <dt>{row.label}</dt>
          <dd>
            {row.negative && row.value.amount > 0 ? "−" : ""}
            {formatMoney(row.value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
