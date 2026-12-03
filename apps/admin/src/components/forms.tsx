"use client";

import type { Category, Product, StoredPromotion } from "@turbo-shop/db";
import {
  Alert,
  Button,
  CheckboxField,
  SelectField,
  TextAreaField,
  TextField,
} from "@turbo-shop/ui";
import { useActionState, useState } from "react";
import { adminLoginAction } from "@/actions/auth";
import { adjustStockAction } from "@/actions/inventory";
import { transitionOrderAction } from "@/actions/orders";
import { createCategoryAction, saveProductAction } from "@/actions/products";
import { savePromotionAction } from "@/actions/promotions";
import { type FormState, idleState } from "@/lib/forms";

function errorsOf(state: FormState) {
  return state.status === "error" ? (state.fieldErrors ?? {}) : {};
}

function StateAlert({ state }: { state: FormState }) {
  if (state.status === "error" && state.message)
    return <Alert tone="danger">{state.message}</Alert>;
  if (state.status === "success") return <Alert tone="success">{state.message}</Alert>;
  return null;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(adminLoginAction, idleState);
  return (
    <form action={action}>
      <StateAlert state={state} />
      <TextField label="Email" name="email" type="email" autoComplete="username" required />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <Button type="submit" fullWidth loading={pending}>
        Sign in
      </Button>
    </form>
  );
}

const TAX_OPTIONS = [
  { value: "standard", label: "Standard" },
  { value: "reduced", label: "Reduced (books, food)" },
  { value: "exempt", label: "Exempt" },
];

export function ProductForm({
  product,
  categories,
}: {
  product?: Product;
  categories: Category[];
}) {
  const [state, action, pending] = useActionState(saveProductAction, idleState);
  const e = errorsOf(state);
  return (
    <form action={action} noValidate className="admin-form">
      <StateAlert state={state} />
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      <TextField label="Name" name="name" defaultValue={product?.name} error={e.name} />
      <div className="form-row">
        <TextField label="SKU" name="sku" defaultValue={product?.sku} error={e.sku} />
        <TextField
          label="Slug"
          name="slug"
          defaultValue={product?.slug}
          hint="Leave blank to generate from the name"
          error={e.slug}
        />
      </div>
      <TextAreaField
        label="Description"
        name="description"
        defaultValue={product?.description}
        error={e.description}
      />
      <div className="form-row">
        <TextField
          label="Price (USD)"
          name="price"
          inputMode="decimal"
          defaultValue={product ? (product.price.amount / 100).toFixed(2) : ""}
          error={e.price}
        />
        <SelectField
          label="Category"
          name="categoryId"
          placeholder="No category"
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
          defaultValue={product?.categoryId ?? ""}
          error={e.categoryId}
        />
        <SelectField
          label="Tax category"
          name="taxCategory"
          options={TAX_OPTIONS}
          defaultValue={product?.taxCategory ?? "standard"}
        />
      </div>
      {product ? null : (
        <TextField
          label="Initial stock"
          name="initialStock"
          type="number"
          min={0}
          defaultValue="0"
          error={e.initialStock}
        />
      )}
      <CheckboxField
        label="Active (visible in the store)"
        name="active"
        defaultChecked={product?.active ?? true}
      />
      <CheckboxField
        label="Featured on the home page"
        name="featured"
        defaultChecked={product?.featured ?? false}
      />
      <Button type="submit" loading={pending}>
        {product ? "Save changes" : "Create product"}
      </Button>
    </form>
  );
}

export function StockAdjustForm({ productId, label }: { productId: string; label: string }) {
  const [state, action, pending] = useActionState(adjustStockAction, idleState);
  return (
    <form action={action} className="inline-form" aria-label={`Adjust stock for ${label}`}>
      <input type="hidden" name="productId" value={productId} />
      <input
        className="ts-input qty"
        type="number"
        name="delta"
        aria-label={`Change for ${label}`}
        placeholder="±"
        required
      />
      <input
        className="ts-input"
        name="reason"
        aria-label={`Reason for ${label}`}
        placeholder="Reason"
      />
      <Button type="submit" size="sm" variant="secondary" loading={pending}>
        Apply
      </Button>
      {state.status === "error" ? <span className="error small">{state.message}</span> : null}
      {state.status === "success" ? <span className="ok small">{state.message}</span> : null}
    </form>
  );
}

export function TransitionButtons({
  orderId,
  options,
}: {
  orderId: string;
  options: { to: string; label: string }[];
}) {
  const [state, action, pending] = useActionState(transitionOrderAction, idleState);
  return (
    <div>
      <StateAlert state={state} />
      <div className="button-row">
        {options.map((o) => (
          <form key={o.to} action={action}>
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="to" value={o.to} />
            <Button
              type="submit"
              variant={o.to === "cancelled" || o.to === "refunded" ? "danger" : "primary"}
              disabled={pending}
            >
              {o.label}
            </Button>
          </form>
        ))}
      </div>
    </div>
  );
}

export function CategoryForm() {
  const [state, action, pending] = useActionState(createCategoryAction, idleState);
  const e = errorsOf(state);
  return (
    <form action={action} className="admin-form">
      <StateAlert state={state} />
      <TextField label="Name" name="name" error={e.name} />
      <TextField label="Description" name="description" />
      <Button type="submit" loading={pending}>
        Add category
      </Button>
    </form>
  );
}

// Promotion windows are edited in UTC so server and browser time zones never disagree.
function toUtcInput(date: Date | null | undefined): string {
  return date ? date.toISOString().slice(0, 16) : "";
}

export function PromotionForm({
  promotion,
  categories,
  products,
}: {
  promotion?: StoredPromotion;
  categories: Category[];
  products: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(savePromotionAction, idleState);
  const e = errorsOf(state);
  const rule = promotion?.rule;
  const [type, setType] = useState<string>(rule?.type ?? "percentage");
  const initialTarget = rule && "target" in rule ? rule.target : { kind: "all" as const };
  const [targetKind, setTargetKind] = useState<string>(initialTarget.kind);
  const selected = new Set(
    initialTarget.kind === "categories"
      ? initialTarget.categoryIds
      : initialTarget.kind === "products"
        ? initialTarget.productIds
        : [],
  );
  const choices = targetKind === "categories" ? categories : products;

  return (
    <form action={action} noValidate className="admin-form">
      <StateAlert state={state} />
      {promotion ? <input type="hidden" name="id" value={promotion.id} /> : null}
      <div className="form-row">
        <TextField label="Name" name="name" defaultValue={promotion?.name} error={e.name} />
        <TextField
          label="Code"
          name="code"
          defaultValue={promotion?.code ?? ""}
          hint="Leave blank to apply automatically"
          error={e.code}
        />
      </div>
      <SelectField
        label="Type"
        name="type"
        value={type}
        onChange={(ev) => setType(ev.currentTarget.value)}
        options={[
          { value: "percentage", label: "Percentage off" },
          { value: "fixed", label: "Fixed amount off" },
          { value: "buy_x_get_y", label: "Buy X get Y" },
          { value: "free_shipping", label: "Free shipping" },
        ]}
      />
      {type === "percentage" || type === "buy_x_get_y" ? (
        <TextField
          label={type === "buy_x_get_y" ? "Discount on rewarded items (%)" : "Percent off"}
          name="percent"
          inputMode="decimal"
          defaultValue={
            rule?.type === "percentage"
              ? String(rule.basisPoints / 100)
              : rule?.type === "buy_x_get_y"
                ? String(rule.discountBasisPoints / 100)
                : type === "buy_x_get_y"
                  ? "100"
                  : ""
          }
          error={e.percent}
        />
      ) : null}
      {type === "fixed" ? (
        <TextField
          label="Amount off (USD)"
          name="amount"
          inputMode="decimal"
          defaultValue={rule?.type === "fixed" ? (rule.amount.amount / 100).toFixed(2) : ""}
          error={e.amount}
        />
      ) : null}
      {type === "buy_x_get_y" ? (
        <div className="form-row">
          <TextField
            label="Buy quantity"
            name="buyQuantity"
            type="number"
            min={1}
            defaultValue={rule?.type === "buy_x_get_y" ? rule.buyQuantity : 2}
            error={e.buyQuantity}
          />
          <TextField
            label="Get quantity"
            name="getQuantity"
            type="number"
            min={1}
            defaultValue={rule?.type === "buy_x_get_y" ? rule.getQuantity : 1}
            error={e.getQuantity}
          />
          <TextField
            label="Max times per order"
            name="maxApplications"
            type="number"
            min={1}
            defaultValue={rule?.type === "buy_x_get_y" ? (rule.maxApplications ?? "") : ""}
            error={e.maxApplications}
          />
        </div>
      ) : null}
      {type !== "free_shipping" ? (
        <fieldset>
          <legend>Applies to</legend>
          <SelectField
            label="Target"
            name="targetKind"
            value={targetKind}
            onChange={(ev) => setTargetKind(ev.currentTarget.value)}
            options={[
              { value: "all", label: "Entire order" },
              { value: "categories", label: "Specific categories" },
              { value: "products", label: "Specific products" },
            ]}
          />
          {targetKind !== "all" ? (
            <div className="checkbox-list" role="group" aria-label="Targets">
              {choices.map((c) => (
                <CheckboxField
                  key={c.id}
                  label={c.name}
                  name="targetIds"
                  value={c.id}
                  defaultChecked={selected.has(c.id)}
                />
              ))}
              {e.targetIds ? <p className="error small">{e.targetIds}</p> : null}
            </div>
          ) : null}
        </fieldset>
      ) : null}
      <div className="form-row">
        <SelectField
          label="Stacking"
          name="stacking"
          defaultValue={promotion?.stacking ?? "stackable"}
          options={[
            { value: "stackable", label: "Stackable" },
            { value: "exclusive", label: "Exclusive (never combined)" },
          ]}
        />
        <TextField
          label="Priority"
          name="priority"
          type="number"
          min={0}
          defaultValue={promotion?.priority ?? 100}
          hint="Lower runs first"
          error={e.priority}
        />
      </div>
      <div className="form-row">
        <TextField
          label="Starts (UTC)"
          name="startsAt"
          type="datetime-local"
          defaultValue={toUtcInput(promotion?.startsAt)}
          error={e.startsAt}
        />
        <TextField
          label="Ends (UTC)"
          name="endsAt"
          type="datetime-local"
          defaultValue={toUtcInput(promotion?.endsAt)}
          error={e.endsAt}
        />
      </div>
      <div className="form-row">
        <TextField
          label="Minimum subtotal (USD)"
          name="minSubtotal"
          inputMode="decimal"
          defaultValue={
            promotion?.minSubtotal ? (promotion.minSubtotal.amount / 100).toFixed(2) : ""
          }
          error={e.minSubtotal}
        />
        <TextField
          label="Max redemptions"
          name="maxRedemptions"
          type="number"
          min={1}
          defaultValue={promotion?.maxRedemptions ?? ""}
          error={e.maxRedemptions}
        />
      </div>
      <CheckboxField label="Active" name="active" defaultChecked={promotion?.active ?? true} />
      <Button type="submit" loading={pending}>
        {promotion ? "Save promotion" : "Create promotion"}
      </Button>
    </form>
  );
}
