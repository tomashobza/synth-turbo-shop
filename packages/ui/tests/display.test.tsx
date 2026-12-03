import { money } from "@turbo-shop/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  MoneySummary,
  OrderStatusBadge,
  Price,
  StockBadge,
} from "../src/display.js";

describe("Price", () => {
  it("formats minor units", () => {
    render(<Price value={money(4599)} />);
    expect(screen.getByText("$45.99")).toBeInTheDocument();
  });

  it("shows a struck-through original price only when it is higher", () => {
    const { container, rerender } = render(<Price value={money(3000)} compareAt={money(4000)} />);
    expect(container.querySelector("s")).toHaveTextContent("$40.00");
    expect(container).toHaveTextContent("Was $40.00 now $30.00");
    rerender(<Price value={money(3000)} compareAt={money(3000)} />);
    expect(container.querySelector("s")).toBeNull();
  });
});

describe("Alert", () => {
  it("uses role=alert for errors and role=status otherwise", () => {
    const { rerender } = render(<Alert tone="danger" title="Payment failed" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Payment failed");
    rerender(<Alert tone="success">Saved</Alert>);
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });
});

describe("badges", () => {
  it("renders stock states", () => {
    const { rerender } = render(<StockBadge status="in_stock" />);
    expect(screen.getByText("In stock")).toHaveClass("ts-badge--success");
    rerender(<StockBadge status="low_stock" available={3} />);
    expect(screen.getByText("Only 3 left")).toHaveClass("ts-badge--warning");
    rerender(<StockBadge status="low_stock" />);
    expect(screen.getByText("Low stock")).toBeInTheDocument();
    rerender(<StockBadge status="out_of_stock" />);
    expect(screen.getByText("Out of stock")).toHaveClass("ts-badge--danger");
  });

  it("labels order statuses", () => {
    render(<OrderStatusBadge status="fulfilled" />);
    expect(screen.getByText("Shipped")).toHaveClass("ts-badge--info");
  });

  it("renders generic badges and cards", () => {
    render(
      <Card data-testid="card">
        <Badge>New</Badge>
      </Card>,
    );
    expect(screen.getByTestId("card")).toHaveClass("ts-card");
    expect(screen.getByText("New")).toHaveClass("ts-badge--neutral");
  });
});

describe("EmptyState", () => {
  it("renders title, description and action", () => {
    render(
      <EmptyState
        title="Your cart is empty"
        description="Find something"
        action={<a href="/">Shop</a>}
      />,
    );
    expect(screen.getByRole("heading", { name: "Your cart is empty" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Shop" })).toHaveAttribute("href", "/");
  });
});

describe("MoneySummary", () => {
  it("renders rows with negative discounts and an emphasised total", () => {
    const { container } = render(
      <MoneySummary
        rows={[
          { label: "Subtotal", value: money(5000) },
          { label: "Discount", value: money(500), negative: true },
          { label: "Shipping", value: money(0), negative: true },
          { label: "Total", value: money(4500), emphasis: true },
        ]}
      />,
    );
    const rows = [...container.querySelectorAll(".ts-summary__row")].map((r) => r.textContent);
    expect(rows).toEqual(["Subtotal$50.00", "Discount−$5.00", "Shipping$0.00", "Total$45.00"]);
    expect(container.querySelector(".ts-summary__row--total")).toHaveTextContent("Total");
  });
});
