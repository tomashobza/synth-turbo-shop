import { Card } from "@turbo-shop/ui";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth-forms";
import { getCurrentUser } from "@/lib/session";
import { safeNextPath } from "@/lib/validation";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeNextPath((await searchParams).next);
  if (await getCurrentUser()) redirect(next);
  return (
    <Card className="auth-card">
      <h1>Create an account</h1>
      <RegisterForm next={next} />
    </Card>
  );
}
