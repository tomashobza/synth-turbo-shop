import {
  type Currency,
  type Money,
  type OrderStatus,
  type Result,
  canTransition,
  err,
  isOrderStatus,
  money,
  ok,
  restocksOnTransition,
} from "@turbo-shop/core";
import { type SQL, and, count, desc, eq, ilike, inArray, or, sql, sum } from "drizzle-orm";
import type { Executor } from "../client.js";
import { type OrderRow, orderItems, orderPromotions, orders } from "../schema.js";
import { lockStockLevels, writeStockLevels } from "./inventory.js";

export interface OrderItem {
  id: string;
  productId: string | null;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: Money;
  discount: Money;
  tax: Money;
  total: Money;
}

export interface Order {
  id: string;
  number: string;
  publicToken: string;
  userId: string | null;
  email: string;
  status: OrderStatus;
  currency: Currency;
  subtotal: Money;
  discount: Money;
  shipping: Money;
  shippingDiscount: Money;
  tax: Money;
  taxInclusive: boolean;
  total: Money;
  shippingMethod: string;
  address: {
    name: string;
    line1: string;
    line2: string | null;
    city: string;
    region: string | null;
    postalCode: string;
    country: string;
  };
  payment: {
    chargeId: string | null;
    brand: string | null;
    last4: string | null;
    error: string | null;
  };
  items: OrderItem[];
  promotions: { name: string; code: string | null; amount: Money; freeShipping: boolean }[];
  createdAt: Date;
  updatedAt: Date;
}

export type OrderSummary = Pick<
  Order,
  "id" | "number" | "email" | "status" | "total" | "createdAt"
> & {
  itemCount: number;
};

function statusOf(value: string): OrderStatus {
  if (!isOrderStatus(value)) throw new Error(`Unknown order status in database: ${value}`);
  return value;
}

function hydrate(
  row: OrderRow,
  items: (typeof orderItems.$inferSelect)[],
  promos: (typeof orderPromotions.$inferSelect)[],
): Order {
  const currency = row.currency as Currency;
  const m = (amount: number) => money(amount, currency);
  return {
    id: row.id,
    number: row.number,
    publicToken: row.publicToken,
    userId: row.userId,
    email: row.email,
    status: statusOf(row.status),
    currency,
    subtotal: m(row.subtotalAmount),
    discount: m(row.discountAmount),
    shipping: m(row.shippingAmount),
    shippingDiscount: m(row.shippingDiscountAmount),
    tax: m(row.taxAmount),
    taxInclusive: row.taxInclusive,
    total: m(row.totalAmount),
    shippingMethod: row.shippingMethod,
    address: {
      name: row.shipName,
      line1: row.shipLine1,
      line2: row.shipLine2,
      city: row.shipCity,
      region: row.shipRegion,
      postalCode: row.shipPostalCode,
      country: row.shipCountry,
    },
    payment: {
      chargeId: row.paymentChargeId,
      brand: row.paymentBrand,
      last4: row.paymentLast4,
      error: row.paymentError,
    },
    items: items.map((i) => ({
      id: i.id,
      productId: i.productId,
      sku: i.sku,
      name: i.name,
      quantity: i.quantity,
      unitPrice: m(i.unitPriceAmount),
      discount: m(i.discountAmount),
      tax: m(i.taxAmount),
      total: m(i.totalAmount),
    })),
    promotions: promos.map((p) => ({
      name: p.name,
      code: p.code,
      amount: m(p.amount),
      freeShipping: p.freeShipping,
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function loadOrder(db: Executor, where: SQL): Promise<Order | null> {
  const [row] = await db.select().from(orders).where(where).limit(1);
  if (!row) return null;
  const [items, promos] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, row.id)).orderBy(orderItems.name),
    db.select().from(orderPromotions).where(eq(orderPromotions.orderId, row.id)),
  ]);
  return hydrate(row, items, promos);
}

export const getOrderById = (db: Executor, id: string) => loadOrder(db, eq(orders.id, id));
export const getOrderByNumber = (db: Executor, number: string) =>
  loadOrder(db, eq(orders.number, number.trim().toUpperCase()));
export const getOrderByPublicToken = (db: Executor, token: string) =>
  loadOrder(db, eq(orders.publicToken, token));

const summaryColumns = {
  id: orders.id,
  number: orders.number,
  email: orders.email,
  status: orders.status,
  totalAmount: orders.totalAmount,
  currency: orders.currency,
  createdAt: orders.createdAt,
  // Raw names: drizzle drops table qualifiers inside correlated subqueries.
  itemCount: sql<number>`(select coalesce(sum(oi.quantity), 0)::int from order_items oi where oi.order_id = "orders"."id")`,
};

type SummaryRow = {
  id: string;
  number: string;
  email: string;
  status: string;
  totalAmount: number;
  currency: string;
  createdAt: Date;
  itemCount: number;
};

function toSummary(r: SummaryRow): OrderSummary {
  return {
    id: r.id,
    number: r.number,
    email: r.email,
    status: statusOf(r.status),
    total: money(r.totalAmount, r.currency as Currency),
    createdAt: r.createdAt,
    itemCount: Number(r.itemCount),
  };
}

export async function listOrdersForUser(db: Executor, userId: string): Promise<OrderSummary[]> {
  const rows = await db
    .select(summaryColumns)
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt));
  return rows.map(toSummary);
}

export interface OrderListQuery {
  status?: OrderStatus;
  q?: string;
  page?: number;
  pageSize?: number;
}

export async function listOrders(db: Executor, query: OrderListQuery = {}) {
  const pageSize = Math.min(Math.max(query.pageSize ?? 20, 1), 100);
  const page = Math.max(query.page ?? 1, 1);
  const filters: SQL[] = [];
  if (query.status) filters.push(eq(orders.status, query.status));
  const q = query.q?.trim();
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    filters.push(or(ilike(orders.number, like), ilike(orders.email, like))!);
  }
  const where = filters.length ? and(...filters) : undefined;
  const [rows, [total]] = await Promise.all([
    db
      .select(summaryColumns)
      .from(orders)
      .where(where)
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ value: count() }).from(orders).where(where),
  ]);
  const totalCount = total?.value ?? 0;
  return {
    items: rows.map(toSummary),
    total: totalCount,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

export type TransitionError = "not_found" | { invalid: { from: OrderStatus; to: OrderStatus } };

/** Moves an order along the status machine, returning stock to inventory when it was never shipped. */
export async function transitionOrder(
  db: Executor,
  orderId: string,
  to: OrderStatus,
): Promise<Result<Order, TransitionError>> {
  const result = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!row) return err("not_found" as const);
    const from = statusOf(row.status);
    if (!canTransition(from, to)) return err({ invalid: { from, to } });
    if (restocksOnTransition(from, to)) {
      const items = await tx
        .select({ productId: orderItems.productId, quantity: orderItems.quantity })
        .from(orderItems)
        .where(eq(orderItems.orderId, orderId));
      const qty = new Map<string, number>();
      for (const i of items)
        if (i.productId) qty.set(i.productId, (qty.get(i.productId) ?? 0) + i.quantity);
      const levels = await lockStockLevels(tx, [...qty.keys()]);
      await writeStockLevels(
        tx,
        levels.map((l) => ({ ...l, onHand: l.onHand + (qty.get(l.productId) ?? 0) })),
      );
    }
    await tx.update(orders).set({ status: to }).where(eq(orders.id, orderId));
    return ok(undefined);
  });
  if (!result.ok) return result;
  return ok((await getOrderById(db, orderId))!);
}

const REVENUE_STATUSES: OrderStatus[] = ["paid", "fulfilled", "delivered"];

export async function orderStats(db: Executor, since: Date) {
  const byStatus = await db
    .select({ status: orders.status, value: count() })
    .from(orders)
    .groupBy(orders.status);
  const [revenue] = await db
    .select({ total: sum(orders.totalAmount), count: count() })
    .from(orders)
    .where(and(inArray(orders.status, REVENUE_STATUSES), sql`${orders.createdAt} >= ${since}`));
  return {
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.value])) as Partial<
      Record<OrderStatus, number>
    >,
    revenueSince: money(Number(revenue?.total ?? 0)),
    paidOrdersSince: revenue?.count ?? 0,
  };
}
