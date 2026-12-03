import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pagination, paginationRange } from "../src/pagination.js";

describe("paginationRange", () => {
  it.each([
    [1, 1, [1]],
    [1, 0, [1]],
    [1, 5, [1, 2, "ellipsis", 5]],
    [3, 5, [1, 2, 3, 4, 5]],
    [5, 10, [1, "ellipsis", 4, 5, 6, "ellipsis", 10]],
    [10, 10, [1, "ellipsis", 9, 10]],
    [4, 7, [1, 2, 3, 4, 5, 6, 7]],
    [99, 5, [1, "ellipsis", 4, 5]],
  ])("page %i of %i", (page, total, expected) => {
    expect(paginationRange(page, total)).toEqual(expected);
  });
});

describe("Pagination", () => {
  const href = (p: number) => `/products?page=${p}`;

  it("renders nothing for a single page", () => {
    const { container } = render(<Pagination page={1} pageCount={1} hrefForPage={href} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("links pages and marks the current one", () => {
    render(<Pagination page={2} pageCount={3} hrefForPage={href} />);
    expect(screen.getByRole("link", { name: "2" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      "/products?page=1",
    );
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute("href", "/products?page=3");
  });

  it("disables previous on the first page and next on the last", () => {
    const { rerender } = render(<Pagination page={1} pageCount={3} hrefForPage={href} />);
    expect(screen.queryByRole("link", { name: "Previous" })).toBeNull();
    expect(screen.getByText("Previous")).toHaveAttribute("aria-disabled", "true");
    rerender(<Pagination page={3} pageCount={3} hrefForPage={href} />);
    expect(screen.queryByRole("link", { name: "Next" })).toBeNull();
  });
});
