import "server-only";
import {
  type Cart,
  assignCartToUser,
  createCart,
  findCartForUser,
  getCart,
  mergeCarts,
} from "@turbo-shop/db";
import { cookies } from "next/headers";
import { CART_COOKIE, cookieOptions } from "./cookies";
import { db } from "./db";
import { isUuid } from "./validation";
import { getCurrentUser } from "./session";

/** The visitor's cart, or null if they have not added anything yet. */
export async function getCurrentCart(): Promise<Cart | null> {
  const user = await getCurrentUser();
  const cartId = (await cookies()).get(CART_COOKIE)?.value;
  if (cartId && isUuid(cartId)) {
    const cart = await getCart(db(), cartId);
    // A cart owned by someone else (shared browser) must never be shown.
    if (cart && (!cart.userId || cart.userId === user?.id)) return cart;
  }
  if (user) {
    const owned = await findCartForUser(db(), user.id);
    if (owned) return getCart(db(), owned);
  }
  return null;
}

/** Only callable from server actions, since it may set a cookie. */
export async function ensureCartId(): Promise<string> {
  const existing = await getCurrentCart();
  if (existing) return existing.id;
  const user = await getCurrentUser();
  const id = await createCart(db(), user?.id ?? null);
  (await cookies()).set(CART_COOKIE, id, cookieOptions());
  return id;
}

/** Called right after sign-in: folds the guest cart into the account cart. */
export async function adoptGuestCart(userId: string): Promise<void> {
  const jar = await cookies();
  const guestId = jar.get(CART_COOKIE)?.value;
  const guest = guestId && isUuid(guestId) ? await getCart(db(), guestId) : null;
  const owned = await findCartForUser(db(), userId);
  if (guest && !guest.userId) {
    if (owned) {
      await mergeCarts(db(), guest.id, owned);
      jar.set(CART_COOKIE, owned, cookieOptions());
    } else {
      await assignCartToUser(db(), guest.id, userId);
    }
  } else if (owned) {
    jar.set(CART_COOKIE, owned, cookieOptions());
  }
}

export async function forgetCart(): Promise<void> {
  (await cookies()).delete(CART_COOKIE);
}
