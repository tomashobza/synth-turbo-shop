"use server";

import { EmailTakenError, authenticate, createUser } from "@turbo-shop/db";
import { redirect } from "next/navigation";
import { adoptGuestCart, forgetCart } from "@/lib/cart";
import { db } from "@/lib/db";
import { endSession, startSession } from "@/lib/session";
import {
  type FormState,
  fieldErrors,
  formValues,
  loginSchema,
  registerSchema,
  safeNextPath,
} from "@/lib/validation";

const SECRET_FIELDS = ["password", "confirmPassword"];

export async function registerAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  const values = formValues(form, SECRET_FIELDS);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };
  try {
    const user = await createUser(db(), parsed.data);
    await startSession(user.id);
    await adoptGuestCart(user.id);
  } catch (error) {
    if (error instanceof EmailTakenError) {
      return { status: "error", fieldErrors: { email: error.message }, values };
    }
    throw error;
  }
  redirect(safeNextPath(form.get("next")));
}

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  const values = formValues(form, SECRET_FIELDS);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };
  const user = await authenticate(db(), parsed.data.email, parsed.data.password);
  if (!user) return { status: "error", message: "Email or password is incorrect", values };
  await startSession(user.id);
  await adoptGuestCart(user.id);
  redirect(safeNextPath(form.get("next")));
}

export async function logoutAction(): Promise<void> {
  await endSession();
  await forgetCart();
  redirect("/");
}
