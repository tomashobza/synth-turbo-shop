import { MAX_LINE_QUANTITY, SHIPPING_METHODS, supportedCountries } from "@turbo-shop/core";
import { z } from "zod";

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export type FieldErrors = Partial<Record<string, string>>;

export type FormState =
  | { status: "idle" }
  | {
      status: "error";
      message?: string;
      fieldErrors?: FieldErrors;
      values?: Record<string, string>;
    }
  | { status: "success"; message: string };

export const idleState: FormState = { status: "idle" };

/** Flattens zod issues to the first message per field, which is what forms display. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}

/** Echoes non-secret inputs back so a failed submit does not wipe the form. */
export function formValues(form: FormData, omit: readonly string[] = []): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string" && !omit.includes(key) && !key.startsWith("$"))
      values[key] = value;
  }
  return values;
}

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(100),
    email,
    password: z.string().min(8, "Password must be at least 8 characters").max(200),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});

export const quantitySchema = z.coerce
  .number()
  .int("Quantity must be a whole number")
  .min(0)
  .max(MAX_LINE_QUANTITY, `You can buy at most ${MAX_LINE_QUANTITY}`);

export const cartItemSchema = z.object({
  productId: z.string().refine(isUuid, "Unknown product"),
  quantity: quantitySchema,
});

export const promoCodeSchema = z
  .string()
  .trim()
  .min(1, "Enter a code")
  .max(32, "Code is too long")
  .regex(/^[A-Za-z0-9_-]+$/, "Codes contain only letters and numbers");

const countries = supportedCountries() as [string, ...string[]];

export const checkoutSchema = z
  .object({
    email,
    name: z.string().trim().min(1, "Name is required").max(120),
    line1: z.string().trim().min(1, "Address is required").max(200),
    line2: z.string().trim().max(200).optional().default(""),
    city: z.string().trim().min(1, "City is required").max(100),
    region: z.string().trim().toUpperCase().max(50).optional().default(""),
    postalCode: z.string().trim().min(3, "Postal code is required").max(12),
    country: z.enum(countries, { message: "We do not ship there yet" }),
    shippingMethod: z.enum(SHIPPING_METHODS),
    cardName: z.string().trim().min(1, "Name on card is required"),
    cardNumber: z
      .string()
      .transform((v) => v.replace(/[\s-]/g, ""))
      .pipe(z.string().regex(/^\d{12,19}$/, "Enter a valid card number")),
    cardExpiry: z
      .string()
      .trim()
      .regex(/^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/, "Use MM/YY"),
    cardCvc: z
      .string()
      .trim()
      .regex(/^\d{3,4}$/, "Enter the 3 or 4 digit code"),
  })
  .refine((v) => v.country !== "US" || /^[A-Z]{2}$/.test(v.region), {
    path: ["region"],
    message: "Enter a two-letter state code",
  });

export type CheckoutForm = z.infer<typeof checkoutSchema>;

export function parseExpiry(value: string): { month: number; year: number } {
  const [mm, yy] = value.split("/").map((p) => Number(p.trim()));
  return { month: mm ?? 0, year: 2000 + (yy ?? 0) };
}

/** Only same-site relative paths are allowed as post-login redirects. */
export function safeNextPath(value: unknown, fallback = "/account"): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return fallback;
  }
  return value;
}
