import { getOrderByNumber } from "@turbo-shop/db";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderDetails } from "@/components/order-details";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

type Props = { params: Promise<{ number: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Order ${(await params).number}` };
}

export default async function AccountOrderPage({ params }: Props) {
  const { number } = await params;
  const user = await requireUser(`/account/orders/${number}`);
  const order = await getOrderByNumber(db(), number);
  // Same 404 for missing and foreign orders so numbers cannot be probed.
  if (!order || order.userId !== user.id) notFound();
  return (
    <>
      <p>
        <Link href="/account">← Back to account</Link>
      </p>
      <h1>Order {order.number}</h1>
      <OrderDetails order={order} />
    </>
  );
}
