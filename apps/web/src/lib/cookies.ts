export const SESSION_COOKIE = "ts_session";
export const CART_COOKIE = "ts_cart";

export function cookieOptions(expires?: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(expires ? { expires } : { maxAge: 60 * 60 * 24 * 30 }),
  };
}
