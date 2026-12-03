import "@turbo-shop/ui/styles.css";
import "./globals.css";
import { cartItemCount } from "@turbo-shop/core";
import { listCategories } from "@turbo-shop/db";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getCurrentCart } from "@/lib/cart";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: { default: "Turbo Shop", template: "%s · Turbo Shop" },
  description: "Considered goods for everyday life.",
};

// Every page reads cookies or live stock, so nothing is prerendered at build time.
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [user, cart, categories] = await Promise.all([
    getCurrentUser(),
    getCurrentCart(),
    listCategories(db()),
  ]);
  const count = cart ? cartItemCount(cart.items) : 0;
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <div className="container site-header__inner">
            <Link href="/" className="logo">
              Turbo Shop
            </Link>
            <form action="/products" method="get" role="search" className="header-search">
              <label htmlFor="header-q" className="ts-visually-hidden">
                Search
              </label>
              <input
                id="header-q"
                name="q"
                type="search"
                className="ts-input"
                placeholder="Search"
              />
            </form>
            <nav aria-label="Account" className="site-header__actions">
              {user ? (
                <Link href="/account">{user.name.split(" ")[0]}</Link>
              ) : (
                <Link href="/account/login">Sign in</Link>
              )}
              <Link href="/cart" data-testid="cart-link">
                Cart{" "}
                <span className="cart-count" aria-label={`${count} items in cart`}>
                  {count}
                </span>
              </Link>
            </nav>
          </div>
          <nav aria-label="Categories" className="container category-nav">
            <Link href="/products">All</Link>
            {categories.map((c) => (
              <Link key={c.id} href={`/categories/${c.slug}`}>
                {c.name}
              </Link>
            ))}
          </nav>
        </header>
        <main id="main" className="container main">
          {children}
        </main>
        <footer className="site-footer">
          <div className="container">
            <p className="muted small">
              © Turbo Shop. Payments are simulated; no real cards are charged.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
