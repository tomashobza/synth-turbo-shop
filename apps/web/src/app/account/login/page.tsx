import { Card } from "@turbo-shop/ui";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth-forms";
import { getCurrentUser } from "@/lib/session";
import { safeNextPath } from "@/lib/validation";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeNextPath((await searchParams).next);
  if (await getCurrentUser()) redirect(next);
  return (
    <Card className="auth-card">
      <h1>Sign in</h1>
      <LoginForm next={next} />
    </Card>
  );
}
