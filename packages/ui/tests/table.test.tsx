import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataTable } from "../src/table.js";

const columns = [
  { key: "name", header: "Name", cell: (r: { id: string; name: string; qty: number }) => r.name },
  { key: "qty", header: "Qty", cell: (r: { qty: number }) => r.qty, align: "right" as const },
];

describe("DataTable", () => {
  it("renders headers and rows", () => {
    render(
      <DataTable
        caption="Stock"
        columns={columns}
        rows={[
          { id: "a", name: "Mug", qty: 3 },
          { id: "b", name: "Shirt", qty: 10 },
        ]}
        rowKey={(r) => r.id}
      />,
    );
    const table = screen.getByRole("table", { name: "Stock" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((h) => h.textContent),
    ).toEqual(["Name", "Qty"]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.textContent)).toEqual(["Mug3", "Shirt10"]);
  });

  it("shows an empty message", () => {
    render(<DataTable columns={columns} rows={[]} rowKey={(r) => r.id} empty="No products yet" />);
    expect(screen.getByRole("cell", { name: "No products yet" })).toHaveAttribute("colspan", "2");
  });
});
