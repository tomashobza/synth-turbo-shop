import { EmptyState, LinkButton } from "@turbo-shop/ui";

export default function NotFound() {
  return (
    <EmptyState
      title="Page not found"
      description="The page you were looking for does not exist or has moved."
      action={<LinkButton href="/products">Browse products</LinkButton>}
    />
  );
}
