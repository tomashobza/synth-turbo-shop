import { describe, expect, it } from "vitest";
import { catalogHref, parseCatalogParams } from "@/lib/catalog-params";
import { pluralize, rejectionMessage } from "@/lib/format";

describe("parseCatalogParams", () => {
  it("applies defaults", () => {
    expect(parseCatalogParams({})).toEqual({ q: "", sort: undefined, page: 1, inStock: false });
  });

  it("parses valid values and ignores junk", () => {
    expect(
      parseCatalogParams({ q: "  linen ", sort: "price_asc", page: "3", inStock: "1" }),
    ).toEqual({
      q: "linen",
      sort: "price_asc",
      page: 3,
      inStock: true,
    });
    expect(parseCatalogParams({ sort: "evil", page: "-2" })).toMatchObject({
      sort: undefined,
      page: 1,
    });
    expect(parseCatalogParams({ page: "abc" }).page).toBe(1);
    expect(parseCatalogParams({ page: "99999" }).page).toBe(1000);
    expect(parseCatalogParams({ q: ["a", "b"] }).q).toBe("a");
    expect(parseCatalogParams({ q: "x".repeat(500) }).q).toHaveLength(100);
  });
});

describe("catalogHref", () => {
  it("omits defaults", () => {
    expect(catalogHref("/products", {})).toBe("/products");
    expect(catalogHref("/products", { page: 1, q: "" })).toBe("/products");
  });

  it("encodes parameters", () => {
    expect(
      catalogHref("/categories/socks", { q: "wool & silk", sort: "name", page: 2, inStock: true }),
    ).toBe("/categories/socks?q=wool+%26+silk&sort=name&inStock=1&page=2");
  });
});

describe("format helpers", () => {
  it("explains rejected promo codes", () => {
    expect(rejectionMessage("OLD", "expired")).toBe("OLD has expired");
    expect(rejectionMessage(null, "not_applicable")).toMatch(/^This promotion does not apply/);
  });

  it("pluralizes", () => {
    expect(pluralize(1, "item")).toBe("1 item");
    expect(pluralize(3, "item")).toBe("3 items");
    expect(pluralize(0, "box", "boxes")).toBe("0 boxes");
  });
});
