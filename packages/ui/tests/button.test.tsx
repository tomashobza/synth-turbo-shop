import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button, LinkButton } from "../src/button.js";

describe("Button", () => {
  it("renders a non-submitting button by default", () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("ts-btn", "ts-btn--primary", "ts-btn--md");
  });

  it("can be a submit button with a variant", () => {
    render(
      <Button type="submit" variant="danger" size="sm" fullWidth>
        Delete
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button).toHaveAttribute("type", "submit");
    expect(button).toHaveClass("ts-btn--danger", "ts-btn--sm", "ts-btn--full");
  });

  it("calls onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("is disabled and busy while loading", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Paying
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Paying" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("renders link buttons as anchors", () => {
    render(
      <LinkButton href="/cart" variant="secondary">
        View cart
      </LinkButton>,
    );
    const link = screen.getByRole("link", { name: "View cart" });
    expect(link).toHaveAttribute("href", "/cart");
    expect(link).toHaveClass("ts-btn--secondary");
  });
});
