"use client";

import { Alert, Button, QuantityInput } from "@turbo-shop/ui";
import { useActionState } from "react";
import { addToCartAction } from "@/actions/cart";
import { idleState } from "@/lib/validation";

export function AddToCartForm({
  productId,
  maxQuantity,
}: {
  productId: string;
  maxQuantity: number;
}) {
  const [state, action, pending] = useActionState(addToCartAction, idleState);
  if (maxQuantity < 1) {
    return (
      <Button disabled fullWidth>
        Out of stock
      </Button>
    );
  }
  return (
    <form action={action} className="add-to-cart">
      <input type="hidden" name="productId" value={productId} />
      <QuantityInput name="quantity" label="Quantity" max={Math.min(maxQuantity, 99)} />
      <Button type="submit" loading={pending} size="lg">
        Add to cart
      </Button>
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
      {state.status === "error" ? <Alert tone="danger">{state.message}</Alert> : null}
    </form>
  );
}
