"use client";

import { Alert, Button } from "@turbo-shop/ui";
import { useActionState } from "react";
import { applyPromoCodeAction } from "@/actions/cart";
import { idleState } from "@/lib/validation";

export function PromoCodeForm() {
  const [state, action, pending] = useActionState(applyPromoCodeAction, idleState);
  return (
    <form action={action} className="promo-form">
      <label htmlFor="promo-code" className="ts-field__label">
        Promo code
      </label>
      <div className="inline-form">
        <input
          id="promo-code"
          name="code"
          className="ts-input"
          autoComplete="off"
          placeholder="e.g. WELCOME10"
        />
        <Button type="submit" variant="secondary" loading={pending}>
          Apply
        </Button>
      </div>
      {state.status === "error" ? <Alert tone="danger">{state.message}</Alert> : null}
    </form>
  );
}
