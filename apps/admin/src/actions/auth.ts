"use server";

import { authenticate } from "@turbo-shop/db";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/forms";
import { endAdminSession, startAdminSession } from "@/lib/session";

export async function adminLoginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  const user = email && password ? await authenticate(db(), email, password) : null;
  // One message for both cases so the form does not reveal which accounts are admins.
  if (!user || user.role !== "admin")
    return { status: "error", message: "Invalid admin credentials" };
  await startAdminSession(user.id);
  redirect("/");
}

export async function adminLogoutAction(): Promise<void> {
  await endAdminSession();
  redirect("/login");
}
