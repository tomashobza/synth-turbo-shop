import "server-only";
import { type User, createSession, deleteSession, getSessionUser } from "@turbo-shop/db";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";

// Distinct from the storefront cookie so a shopper session never grants admin access.
const COOKIE = "ts_admin_session";

export const getAdmin = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const user = await getSessionUser(db(), token);
  return user?.role === "admin" ? user : null;
});

/** Every admin page and action calls this; there is no public admin surface. */
export async function requireAdmin(): Promise<User> {
  const admin = await getAdmin();
  if (!admin) redirect("/login");
  return admin;
}

export async function startAdminSession(userId: string): Promise<void> {
  const { token, expiresAt } = await createSession(db(), userId);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function endAdminSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await deleteSession(db(), token);
  jar.delete(COOKIE);
}
