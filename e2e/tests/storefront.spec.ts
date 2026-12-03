import { expect, test } from "@playwright/test";
import { WEB_URL } from "../env.js";
import { DECLINED_CARD, addProductToCart, fillCheckout } from "./helpers.js";

test.describe("storefront", () => {
  test("guest browses, adds to cart and checks out", async ({ page }) => {
    await page.goto(WEB_URL);
    await expect(
      page.getByRole("heading", { name: "Considered goods for everyday life" }),
    ).toBeVisible();

    await page
      .getByRole("navigation", { name: "Categories" })
      .getByRole("link", { name: "Kitchen" })
      .click();
    await expect(page.getByRole("heading", { name: "Kitchen", level: 1 })).toBeVisible();
    await page.getByRole("link", { name: "Stoneware Mug" }).click();
    await expect(page.getByRole("heading", { name: "Stoneware Mug" })).toBeVisible();
    await page.getByRole("button", { name: "Increase quantity" }).click();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Added to cart (2 in cart)" }),
    ).toBeVisible();
    await expect(page.getByTestId("cart-link")).toContainText("2");

    await page.getByRole("searchbox", { name: "Search" }).first().fill("linen shirt");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("result-count")).toContainText("matching “linen shirt”");
    await page.getByRole("link", { name: "Linen Button-Down Shirt" }).click();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByTestId("cart-link")).toContainText("3");

    await page.getByTestId("cart-link").click();
    await expect(page.getByTestId("cart-line")).toHaveCount(2);
    await page.getByLabel("Promo code").fill("welcome10");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByRole("list", { name: "Applied promotions" })).toContainText(
      "Welcome 10% off (WELCOME10)",
    );
    // 2 x 24.00 + 68.00 = 116.00, minus 10%; standard shipping is free over 75.00
    await expect(page.getByTestId("order-summary")).toContainText("Estimated total$104.40");

    await page.getByRole("link", { name: "Checkout" }).click();
    await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
    await fillCheckout(page, { email: "guest@example.com" });
    await page.getByRole("button", { name: "Place order" }).click();

    await expect(page.getByRole("heading", { name: "Thank you for your order!" })).toBeVisible();
    await expect(page).toHaveURL(/\/orders\/[\w-]+$/);
    await expect(page.getByTestId("order-number")).toHaveText(/^TS-\d{8}-[A-Z2-9]{6}$/);
    // CA sales tax 7.25% on the discounted lines: 3.13 + 4.44
    await expect(page.getByTestId("order-summary")).toContainText("Tax$7.57");
    await expect(page.getByTestId("order-summary")).toContainText("Total$111.97");
    await expect(page.getByTestId("cart-link")).toContainText("0");
  });

  test("a declined card keeps the cart and the entered details", async ({ page }) => {
    await addProductToCart(page, "wool-beanie");
    await page.goto(`${WEB_URL}/checkout`);
    await fillCheckout(page, { email: "declined@example.com", card: DECLINED_CARD });
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Your card was declined" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/checkout$/);
    await expect(page.getByLabel("Email")).toHaveValue("declined@example.com");
    await expect(page.getByLabel("Card number")).toHaveValue("");
    await page.goto(`${WEB_URL}/cart`);
    await expect(page.getByTestId("cart-line")).toHaveCount(1);
  });

  test("checkout validates the form before charging", async ({ page }) => {
    await addProductToCart(page, "brass-bottle-opener");
    await page.goto(`${WEB_URL}/checkout`);
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Please fix the highlighted fields." }),
    ).toBeVisible();
    await expect(page.getByText("Enter a valid email address")).toBeVisible();
    await expect(page.getByText("Enter a valid card number")).toBeVisible();
  });

  test("a new customer registers, orders and finds it in their account", async ({ page }) => {
    const email = `shopper-${Date.now()}@example.com`;
    await addProductToCart(page, "hiking-crew-socks", 3);

    await page.goto(`${WEB_URL}/account/register?next=/checkout`);
    await page.getByLabel("Name").fill("Katherine Johnson");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("orbital-mechanics");
    await page.getByLabel("Confirm password").fill("orbital-mechanics");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue(email);
    await fillCheckout(page);
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.getByRole("heading", { name: "Thank you for your order!" })).toBeVisible();
    // Automatic buy-2-get-1 on socks: one of three pairs is free.
    await expect(page.getByTestId("order-summary")).toContainText("Discounts−$18.00");
    const number = await page.getByTestId("order-number").textContent();

    await page.goto(`${WEB_URL}/account`);
    await expect(page.getByRole("heading", { name: "Hello, Katherine Johnson" })).toBeVisible();
    await page.getByRole("link", { name: number ?? "" }).click();
    await expect(page.getByRole("heading", { name: `Order ${number}` })).toBeVisible();
  });

  test("signing in keeps the guest cart", async ({ page }) => {
    await addProductToCart(page, "beeswax-taper-candles");
    await page.goto(`${WEB_URL}/account/login`);
    await page.getByLabel("Email").fill("demo@turbo-shop.test");
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Email or password is incorrect" }),
    ).toBeVisible();
    await page.getByLabel("Password").fill("demo-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Hello, Demo Customer" })).toBeVisible();
    await page.goto(`${WEB_URL}/cart`);
    await expect(page.getByTestId("cart-line")).toContainText("Beeswax Taper Candles");
  });

  test("out of stock products cannot be added", async ({ page }) => {
    await page.goto(`${WEB_URL}/products/woodworking-basics`);
    await expect(page.getByText("Out of stock").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Out of stock" })).toBeDisabled();
  });
});
