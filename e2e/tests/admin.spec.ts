import { expect, test } from "@playwright/test";
import { ADMIN_URL, WEB_URL } from "../env.js";
import { addProductToCart, adminLogin, placeGuestOrder } from "./helpers.js";

test.describe("admin", () => {
  test("rejects non-admin credentials", async ({ page }) => {
    await page.goto(ADMIN_URL);
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email").fill("demo@turbo-shop.test");
    await page.getByLabel("Password").fill("demo-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Invalid admin credentials" }),
    ).toBeVisible();
  });

  test("creates a product that appears in the storefront", async ({ page }) => {
    await adminLogin(page);
    await page
      .getByRole("navigation", { name: "Admin" })
      .getByRole("link", { name: "Products" })
      .click();
    await page.getByRole("link", { name: "New product" }).click();

    await page.getByRole("button", { name: "Create product" }).click();
    await expect(page.getByText("Name is required")).toBeVisible();

    await page.getByLabel("Name").fill("E2E Trail Mug");
    await page.getByLabel("SKU").fill("e2e-001");
    await page.getByLabel("Description").fill("Enamel mug made for end-to-end tests.");
    await page.getByLabel("Price (USD)").fill("19.50");
    await page.getByLabel("Category", { exact: true }).selectOption({ label: "Kitchen" });
    await page.getByLabel("Initial stock").fill("7");
    await page.getByLabel("Featured on the home page").check();
    await page.getByRole("button", { name: "Create product" }).click();

    await expect(page.getByRole("heading", { name: "E2E Trail Mug" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Product saved." })).toBeVisible();
    await expect(page.getByText("7 on hand · 0 reserved · 7 available")).toBeVisible();

    await page.getByLabel("Change for E2E Trail Mug").fill("-2");
    await page.getByLabel("Reason for E2E Trail Mug").fill("damaged in transit");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByText("On hand is now 5")).toBeVisible();

    await page.goto(`${ADMIN_URL}/products?q=e2e`);
    await expect(page.getByRole("link", { name: "E2E Trail Mug" })).toBeVisible();

    await page.goto(`${WEB_URL}/products/e2e-trail-mug`);
    await expect(page.getByRole("heading", { name: "E2E Trail Mug" })).toBeVisible();
    await expect(page.getByText("$19.50").first()).toBeVisible();
    await expect(page.getByText("Only 5 left")).toBeVisible();

    await page.goto(`${ADMIN_URL}/products/new`);
    await page.getByLabel("Name").fill("Duplicate");
    await page.getByLabel("SKU").fill("E2E-001");
    await page.getByLabel("Price (USD)").fill("1");
    await page.getByRole("button", { name: "Create product" }).click();
    await expect(page.getByText("A product with this sku already exists")).toBeVisible();
  });

  test("creates a promotion code that shoppers can redeem", async ({ page }) => {
    await adminLogin(page);
    await page.goto(`${ADMIN_URL}/promotions/new`);
    await page.getByLabel("Name").fill("E2E five off");
    await page.getByLabel("Code").fill("e2e5");
    await page.getByLabel("Type").selectOption("fixed");
    await page.getByLabel("Amount off (USD)").fill("5");
    await page.getByRole("button", { name: "Create promotion" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Promotion saved." })).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "E2E5" })).toContainText(
      "5.00 off everything",
    );

    await addProductToCart(page, "camp-enamel-plate-set");
    await page.goto(`${WEB_URL}/cart`);
    await page.getByLabel("Promo code").fill("E2E5");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByRole("list", { name: "Applied promotions" })).toContainText(
      "E2E five off (E2E5)",
    );
    await expect(page.getByTestId("order-summary")).toContainText("Discounts−$5.00");
  });

  test("ships an order placed in the storefront", async ({ page }) => {
    const number = await placeGuestOrder(page, "insulated-water-bottle", "ship-me@example.com");
    await adminLogin(page);
    await page.goto(`${ADMIN_URL}/orders?q=${number}`);
    await page.getByRole("link", { name: number }).click();
    await expect(page.getByRole("heading", { name: `Order ${number}` })).toBeVisible();
    await page.getByRole("button", { name: "Mark shipped" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Order marked shipped" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Mark delivered" })).toBeVisible();
  });
});
