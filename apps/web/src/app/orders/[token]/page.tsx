import { getOrderByPublicToken } from "@turbo-shop/db";
import { Alert } from "@turbo-shop/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderDetails } from "@/components/order-details";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Order confirmation", robots: { index: false } };

export default async function OrderConfirmationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const order = await getOrderByPublicToken(db(), (await params).token);
  if (!order) notFound();
  return (
    <>
      <h1>Thank you for your order!</h1>
      <Alert tone="success" title="Order confirmed">
        Receipt for {order.email}. Bookmark this page to check on your order.
      </Alert>
      <OrderDetails order={order} />
      <p>
        <Link href="/products">Continue shopping</Link>
      </p>
    </>
  );
}
