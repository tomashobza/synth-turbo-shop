import "@turbo-shop/ui/styles.css";
import "./admin.css";
import { Button } from "@turbo-shop/ui";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { adminLogoutAction } from "@/actions/auth";
import { getAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Turbo Shop Admin" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/products", label: "Products" },
  { href: "/categories", label: "Categories" },
  { href: "/inventory", label: "Inventory" },
  { href: "/orders", label: "Orders" },
  { href: "/promotions", label: "Promotions" },
];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await getAdmin();
  return (
    <html lang="en">
      <body>
        {admin ? (
          <div className="admin-shell">
            <aside className="admin-nav">
              <strong className="admin-logo">Turbo Shop Admin</strong>
              <nav aria-label="Admin">
                {NAV.map((n) => (
                  <Link key={n.href} href={n.href}>
                    {n.label}
                  </Link>
                ))}
              </nav>
              <div className="admin-user">
                <span className="small">{admin.email}</span>
                <form action={adminLogoutAction}>
                  <Button type="submit" variant="ghost" size="sm">
                    Sign out
                  </Button>
                </form>
              </div>
            </aside>
            <main className="admin-main">{children}</main>
          </div>
        ) : (
          <main className="admin-login">{children}</main>
        )}
      </body>
    </html>
  );
}
