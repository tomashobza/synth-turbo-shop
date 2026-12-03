import { formatMoney } from "@turbo-shop/core";
import { listPromotions } from "@turbo-shop/db";
import { Alert, Badge, Button, DataTable, LinkButton } from "@turbo-shop/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { deletePromotionAction, togglePromotionAction } from "@/actions/promotions";
import { db } from "@/lib/db";
import { describeRule } from "@/lib/forms";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Promotions" };

export default async function PromotionsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  await requireAdmin();
  const promotions = await listPromotions(db());
  return (
    <>
      <div className="page-head">
        <h1>Promotions</h1>
        <LinkButton href="/promotions/new">New promotion</LinkButton>
      </div>
      {(await searchParams).saved ? <Alert tone="success">Promotion saved.</Alert> : null}
      <DataTable
        rows={promotions}
        rowKey={(p) => p.id}
        empty="No promotions yet"
        columns={[
          {
            key: "n",
            header: "Name",
            cell: (p) => <Link href={`/promotions/${p.id}`}>{p.name}</Link>,
          },
          {
            key: "c",
            header: "Code",
            cell: (p) => p.code ?? <span className="muted">automatic</span>,
          },
          { key: "r", header: "Rule", cell: (p) => describeRule(p.rule) },
          {
            key: "st",
            header: "Stacking",
            cell: (p) =>
              p.stacking === "exclusive" ? <Badge tone="warning">Exclusive</Badge> : "Stackable",
          },
          {
            key: "m",
            header: "Min",
            align: "right",
            cell: (p) => (p.minSubtotal ? formatMoney(p.minSubtotal) : "—"),
          },
          {
            key: "u",
            header: "Used",
            align: "right",
            cell: (p) => `${p.redemptionCount}${p.maxRedemptions ? ` / ${p.maxRedemptions}` : ""}`,
          },
          {
            key: "a",
            header: "Active",
            cell: (p) => (
              <form action={togglePromotionAction}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="active" value={String(!p.active)} />
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  aria-label={`${p.active ? "Deactivate" : "Activate"} ${p.name}`}
                >
                  {p.active ? "Active" : "Inactive"}
                </Button>
              </form>
            ),
          },
          {
            key: "d",
            header: "",
            cell: (p) => (
              <form action={deletePromotionAction}>
                <input type="hidden" name="id" value={p.id} />
                <Button type="submit" size="sm" variant="ghost" aria-label={`Delete ${p.name}`}>
                  Delete
                </Button>
              </form>
            ),
          },
        ]}
      />
    </>
  );
}
