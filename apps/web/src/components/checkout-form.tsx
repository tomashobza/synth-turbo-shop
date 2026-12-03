"use client";

import { Alert, Button, SelectField, TextField } from "@turbo-shop/ui";
import { useActionState } from "react";
import { placeOrderAction } from "@/actions/checkout";
import { type FormState, idleState } from "@/lib/validation";

export interface ShippingOption {
  method: string;
  label: string;
  price: string;
  days: string;
}

function valuesOf(state: FormState) {
  return state.status === "error" ? (state.values ?? {}) : {};
}

export function CheckoutForm({
  defaultEmail,
  defaultName,
  countries,
  shippingOptions,
}: {
  defaultEmail: string;
  defaultName: string;
  countries: { value: string; label: string }[];
  shippingOptions: ShippingOption[];
}) {
  const [state, action, pending] = useActionState(placeOrderAction, idleState);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const values = valuesOf(state);
  // Remounting on each failed submit resets uncontrolled inputs to the echoed values.
  const key = state.status === "error" ? JSON.stringify(values) : "initial";

  return (
    <form action={action} noValidate key={key}>
      {state.status === "error" && state.message ? (
        <Alert tone="danger">{state.message}</Alert>
      ) : null}
      <fieldset>
        <legend>Contact</legend>
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={values.email ?? defaultEmail}
          error={errors.email}
        />
      </fieldset>
      <fieldset>
        <legend>Shipping address</legend>
        <div className="form-grid">
          <div className="span-2">
            <TextField
              label="Full name"
              name="name"
              autoComplete="name"
              defaultValue={values.name ?? defaultName}
              error={errors.name}
            />
          </div>
          <div className="span-2">
            <TextField
              label="Address"
              name="line1"
              autoComplete="address-line1"
              defaultValue={values.line1}
              error={errors.line1}
            />
          </div>
          <div className="span-2">
            <TextField
              label="Apartment, suite (optional)"
              name="line2"
              autoComplete="address-line2"
              defaultValue={values.line2}
            />
          </div>
          <TextField
            label="City"
            name="city"
            autoComplete="address-level2"
            defaultValue={values.city}
            error={errors.city}
          />
          <TextField
            label="State / region"
            name="region"
            autoComplete="address-level1"
            hint="Two-letter code for US states"
            defaultValue={values.region}
            error={errors.region}
          />
          <TextField
            label="Postal code"
            name="postalCode"
            autoComplete="postal-code"
            defaultValue={values.postalCode}
            error={errors.postalCode}
          />
          <SelectField
            label="Country"
            name="country"
            options={countries}
            defaultValue={values.country ?? "US"}
            error={errors.country}
          />
        </div>
      </fieldset>
      <fieldset>
        <legend>Shipping method</legend>
        {shippingOptions.map((o, i) => (
          <div className="radio-row" key={o.method}>
            <input
              type="radio"
              id={`ship-${o.method}`}
              name="shippingMethod"
              value={o.method}
              defaultChecked={values.shippingMethod ? values.shippingMethod === o.method : i === 0}
            />
            <label htmlFor={`ship-${o.method}`}>
              {o.label} · {o.price} <span className="muted small">({o.days})</span>
            </label>
          </div>
        ))}
      </fieldset>
      <fieldset>
        <legend>Payment</legend>
        <p className="muted small">Test card: 4242 4242 4242 4242, any future expiry, any CVC.</p>
        <div className="form-grid">
          <div className="span-2">
            <TextField
              label="Name on card"
              name="cardName"
              autoComplete="cc-name"
              defaultValue={values.cardName}
              error={errors.cardName}
            />
          </div>
          <div className="span-2">
            <TextField
              label="Card number"
              name="cardNumber"
              inputMode="numeric"
              autoComplete="cc-number"
              error={errors.cardNumber}
            />
          </div>
          <TextField
            label="Expiry (MM/YY)"
            name="cardExpiry"
            autoComplete="cc-exp"
            placeholder="MM/YY"
            error={errors.cardExpiry}
          />
          <TextField
            label="CVC"
            name="cardCvc"
            inputMode="numeric"
            autoComplete="cc-csc"
            error={errors.cardCvc}
          />
        </div>
      </fieldset>
      <Button type="submit" size="lg" fullWidth loading={pending}>
        Place order
      </Button>
    </form>
  );
}
