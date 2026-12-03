import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CheckboxField, SelectField, TextAreaField, TextField } from "../src/field.js";

describe("TextField", () => {
  it("associates label, hint and error with the input", () => {
    render(
      <TextField label="Email" name="email" hint="We never share it" error="Email is required" />,
    );
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("name", "email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("We never share it Email is required");
  });

  it("is not marked invalid without an error", () => {
    render(<TextField label="Name" />);
    const input = screen.getByLabelText("Name");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("uses a provided id", () => {
    render(<TextField label="City" id="city" />);
    expect(screen.getByLabelText("City")).toHaveAttribute("id", "city");
  });

  it("accepts typing", async () => {
    render(<TextField label="Search" />);
    await userEvent.type(screen.getByLabelText("Search"), "linen");
    expect(screen.getByLabelText("Search")).toHaveValue("linen");
  });
});

describe("SelectField", () => {
  it("renders options and a placeholder", async () => {
    render(
      <SelectField
        label="Country"
        name="country"
        placeholder="Choose…"
        options={[
          { value: "US", label: "United States" },
          { value: "DE", label: "Germany" },
        ]}
      />,
    );
    const select = screen.getByLabelText("Country");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Choose…",
      "United States",
      "Germany",
    ]);
    await userEvent.selectOptions(select, "DE");
    expect(select).toHaveValue("DE");
  });
});

describe("TextAreaField and CheckboxField", () => {
  it("renders a labelled textarea with an error", () => {
    render(<TextAreaField label="Description" error="Too short" />);
    expect(screen.getByLabelText("Description").tagName).toBe("TEXTAREA");
    expect(screen.getByText("Too short")).toBeInTheDocument();
  });

  it("toggles a labelled checkbox", async () => {
    render(<CheckboxField label="Active" name="active" />);
    const box = screen.getByLabelText("Active");
    expect(box).not.toBeChecked();
    await userEvent.click(screen.getByText("Active"));
    expect(box).toBeChecked();
  });
});
