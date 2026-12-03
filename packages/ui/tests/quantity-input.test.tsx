import { fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { QuantityInput } from "../src/quantity-input.js";

describe("QuantityInput", () => {
  it("increments and decrements within bounds", async () => {
    const onChange = vi.fn();
    render(
      <QuantityInput
        name="quantity"
        label="Quantity"
        defaultValue={2}
        max={3}
        onChange={onChange}
      />,
    );
    const input = screen.getByRole("spinbutton", { name: "Quantity" });
    await userEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    expect(input).toHaveValue(3);
    expect(screen.getByRole("button", { name: "Increase quantity" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Decrease quantity" }));
    await userEvent.click(screen.getByRole("button", { name: "Decrease quantity" }));
    expect(input).toHaveValue(1);
    expect(screen.getByRole("button", { name: "Decrease quantity" })).toBeDisabled();
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([3, 2, 1]);
  });

  it("clamps typed values and the default", () => {
    render(<QuantityInput name="q" label="Qty" defaultValue={50} max={10} />);
    const input = screen.getByRole("spinbutton", { name: "Qty" });
    expect(input).toHaveValue(10);
    fireEvent.change(input, { target: { value: "0" } });
    expect(input).toHaveValue(1);
    fireEvent.change(input, { target: { value: "4" } });
    expect(input).toHaveValue(4);
  });

  it("submits its value under the given name", () => {
    render(
      <form data-testid="f">
        <QuantityInput name="quantity" label="Quantity" defaultValue={3} />
      </form>,
    );
    const data = new FormData(screen.getByTestId("f") as HTMLFormElement);
    expect(data.get("quantity")).toBe("3");
  });
});
