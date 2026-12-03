import { Card } from "@turbo-shop/ui";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/forms";
import { getAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getAdmin()) redirect("/");
  return (
    <Card>
      <h1>Admin sign in</h1>
      <LoginForm />
    </Card>
  );
}
