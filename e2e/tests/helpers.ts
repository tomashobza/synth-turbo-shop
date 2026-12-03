import { type Page, expect } from "@playwright/test";
import { ADMIN_URL, WEB_URL } from "../env.js";

export const SUCCESS_CARD = "4242 4242 4242 4242";
export const DECLINED_CARD = "4000 0000 0000 0002";

export async function addProductToCart(page: Page, slug: string, quantity = 1) {
  await page.goto(`${WEB_URL}/products/${slug}`);
  for (let i = 1; i < quantity; i++)
    await page.getByRole("button", { name: "Increase quantity" }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added to cart" })).toBeVisible();
}

export async function fillCheckout(
  page: Page,
  options: { email?: string; card?: string; region?: string; country?: string } = {},
) {
  if (options.email !== undefined) await page.getByLabel("Email").fill(options.email);
  await page.getByLabel("Full name").fill("Grace Hopper");
  await page.getByLabel("Address", { exact: true }).fill("1 Market St");
  await page.getByLabel("City").fill("San Francisco");
  await page.getByLabel("State / region").fill(options.region ?? "CA");
  await page.getByLabel("Postal code").fill("94105");
  await page.getByLabel("Country").selectOption(options.country ?? "US");
  await page.getByLabel("Name on card").fill("Grace Hopper");
  await page.getByLabel("Card number").fill(options.card ?? SUCCESS_CARD);
  await page.getByLabel("Expiry (MM/YY)").fill("12/30");
  await page.getByLabel("CVC").fill("123");
}

/** Places a guest order through the storefront and returns its order number. */
export async function placeGuestOrder(page: Page, slug: string, email: string): Promise<string> {
  await addProductToCart(page, slug);
  await page.goto(`${WEB_URL}/checkout`);
  await fillCheckout(page, { email });
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByRole("heading", { name: "Thank you for your order!" })).toBeVisible();
  return (await page.getByTestId("order-number").textContent()) ?? "";
}

export async function adminLogin(page: Page) {
  await page.goto(`${ADMIN_URL}/login`);
  await page.getByLabel("Email").fill("admin@turbo-shop.test");
  await page.getByLabel("Password").fill("admin-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}
