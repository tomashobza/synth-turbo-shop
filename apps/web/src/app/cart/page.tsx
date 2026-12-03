import { formatMoney } from "@turbo-shop/core";
import { priceCart } from "@turbo-shop/db";
import { Alert, Button, Card, EmptyState, LinkButton } from "@turbo-shop/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { removeCartItemAction, removePromoCodeAction, updateCartItemAction } from "@/actions/cart";
import { OrderSummary } from "@/components/order-summary";
import { PromoCodeForm } from "@/components/promo-code-form";
import { getCurrentCart } from "@/lib/cart";
import { db } from "@/lib/db";
import { rejectionMessage } from "@/lib/format";

export const metadata: Metadata = { title: "Cart" };

export default async function CartPage() {
  const cart = await getCurrentCart();
  if (!cart || cart.items.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        description="Browse the catalog and add something you like."
        action={<LinkButton href="/products">Continue shopping</LinkButton>}
      />
    );
  }
  const { quote, stockIssues } = await priceCart(db(), cart);
  const lineFor = new Map(quote.lines.map((l) => [l.productId, l]));
  return (
    <>
      <h1>Your cart</h1>
      <div className="two-col">
        <section aria-label="Cart items">
          {stockIssues.map((issue) => (
            <Alert key={issue.productId} tone="warning">
              {issue.available === 0
                ? `${issue.name} is no longer available. Please remove it to check out.`
                : `Only ${issue.available} of ${issue.name} left. Please lower the quantity.`}
            </Alert>
          ))}
          {cart.items.map((item) => {
            const line = lineFor.get(item.product.id);
            return (
              <div key={item.product.id} className="cart-line" data-testid="cart-line">
                <div>
                  <Link href={`/products/${item.product.slug}`} className="cart-line__name">
                    {item.product.name}
                  </Link>
                  <div className="muted small">{formatMoney(item.product.price)} each</div>
                  {line && line.discount.amount > 0 ? (
                    <div className="small">You save {formatMoney(line.discount)}</div>
                  ) : null}
                </div>
                <form action={updateCartItemAction} className="inline-form">
                  <input type="hidden" name="productId" value={item.product.id} />
                  <label className="ts-visually-hidden" htmlFor={`qty-${item.product.id}`}>
                    Quantity for {item.product.name}
                  </label>
                  <input
                    id={`qty-${item.product.id}`}
                    className="ts-input"
                    type="number"
                    name="quantity"
                    min={0}
                    max={99}
                    defaultValue={item.quantity}
                  />
                  <Button type="submit" variant="secondary" size="sm">
                    Update
                  </Button>
                </form>
                <strong>{line ? formatMoney(line.total) : "—"}</strong>
                <form action={removeCartItemAction}>
                  <input type="hidden" name="productId" value={item.product.id} />
                  <Button
                    type="submit"
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove ${item.product.name}`}
                  >
                    Remove
                  </Button>
                </form>
              </div>
            );
          })}
        </section>
        <Card>
          <h2>Summary</h2>
          {quote.appliedPromotions.length > 0 ? (
            <ul className="promo-list" aria-label="Applied promotions">
              {quote.appliedPromotions.map((p) => (
                <li key={p.promotionId}>
                  <span>
                    {p.name}
                    {p.code ? ` (${p.code})` : ""}
                  </span>
                  {p.code ? (
                    <form action={removePromoCodeAction}>
                      <input type="hidden" name="code" value={p.code} />
                      <Button
                        type="submit"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove code ${p.code}`}
                      >
                        ×
                      </Button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {quote.rejectedPromotions.map((r) => (
            <Alert key={r.code ?? r.promotionId} tone="warning">
              <span>{rejectionMessage(r.code, r.reason)}</span>{" "}
              {r.code ? (
                <form action={removePromoCodeAction} style={{ display: "inline" }}>
                  <input type="hidden" name="code" value={r.code} />
                  <Button type="submit" variant="ghost" size="sm">
                    Remove
                  </Button>
                </form>
              ) : null}
            </Alert>
          ))}
          <PromoCodeForm />
          <OrderSummary quote={quote} taxPending />
          {stockIssues.length === 0 ? (
            <LinkButton href="/checkout" size="lg" className="ts-btn--full">
              Checkout
            </LinkButton>
          ) : (
            <Button disabled fullWidth size="lg">
              Checkout
            </Button>
          )}
        </Card>
      </div>
    </>
  );
}
